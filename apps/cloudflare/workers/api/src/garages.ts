import { GARAGE_SEATS, type GarageSummary, newId } from '@kete/shared'
import { proUsers } from './billing.ts'
import type { Env } from './env.ts'
import { HttpError } from './http.ts'
import { seal, sha256Hex, unseal } from './seal.ts'
import type { User } from './session.ts'

const INVITE_MS = 7 * 24 * 60 * 60 * 1000

export interface Membership {
  garage_id: string
  role: 'owner' | 'member'
  name: string
  owner_id: string
  rev: number
}

/** The garages a user is in, as SQL to send along with the session check. */
export const membershipSql = (user: string) => `
  SELECT m.garage_id, m.role, g.name, g.owner_id, g.rev
  FROM garage_member m JOIN garage g ON g.id = m.garage_id
  WHERE m.user_id = ${user}
  ORDER BY m.role = 'owner' DESC, m.joined_at`

/** The name to greet somebody by: their own, or the front of their address. */
export function displayName(user: User): string {
  const name = user.name.trim() || (user.email.split('@')[0] ?? '')
  // Apple's private relay addresses are random letters, which is nobody's name.
  if (!user.name.trim() && user.email.endsWith('@privaterelay.appleid.com')) return 'Me'
  return name.slice(0, 40) || 'Me'
}

/**
 * Everybody owns one garage, made the first time they arrive. Two phones
 * arriving together make one between them: `owner_id` is unique, and each
 * statement does nothing when the row before it was not the one inserted.
 */
export async function createGarage(env: Env, user: User): Promise<void> {
  const garage = newId()
  const person = newId()
  const now = Date.now()
  const name = displayName(user)
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO garage (id, owner_id, name, rev, created_at) VALUES (?1, ?2, ?3, 1, ?4)
       ON CONFLICT (owner_id) DO NOTHING`,
    ).bind(garage, user.id, name, now),
    env.DB.prepare(
      `INSERT INTO garage_member (garage_id, user_id, role, joined_at)
       SELECT id, owner_id, 'owner', ?2 FROM garage WHERE owner_id = ?1
       ON CONFLICT DO NOTHING`,
    ).bind(user.id, now),
    env.DB.prepare(
      `INSERT INTO person (id, garage_id, user_id, name, budi, sort, rev, updated_at)
       SELECT ?1, id, owner_id, ?3, 1, 0, rev, ?4 FROM garage WHERE id = ?2`,
    ).bind(person, garage, name, now),
  ])
}

export async function summaries(
  env: Env,
  memberships: readonly Membership[],
): Promise<GarageSummary[]> {
  if (memberships.length === 0) return []
  const ids = memberships.map((m) => m.garage_id)
  const marks = ids.map((_, i) => `?${i + 1}`).join(', ')
  const [members, pro] = await Promise.all([
    env.DB.prepare(
      `SELECT m.garage_id, m.user_id, m.role, u."name" AS name, u."email" AS email
       FROM garage_member m JOIN "user" u ON u."id" = m.user_id
       WHERE m.garage_id IN (${marks}) ORDER BY m.role = 'owner' DESC, m.joined_at`,
    )
      .bind(...ids)
      .all<{
        garage_id: string
        user_id: string
        role: 'owner' | 'member'
        name: string
        email: string
      }>(),
    proUsers(
      env,
      memberships.map((m) => m.owner_id),
    ),
  ])
  return memberships.map((m) => ({
    id: m.garage_id,
    name: m.name,
    owner_id: m.owner_id,
    role: m.role,
    pro: pro.has(m.owner_id),
    members: members.results
      .filter((row) => row.garage_id === m.garage_id)
      .map((row) => ({
        user_id: row.user_id,
        role: row.role,
        name: displayName({ id: row.user_id, email: row.email, name: row.name }),
      })),
  }))
}

async function requireOwner(env: Env, garageId: string, user: User): Promise<void> {
  const row = await env.DB.prepare('SELECT owner_id FROM garage WHERE id = ?1')
    .bind(garageId)
    .first<{ owner_id: string }>()
  // A garage that is not yours and one that does not exist look the same.
  if (row?.owner_id !== user.id) throw new HttpError(404, 'not_found')
}

const inviteUrl = (env: Env, code: string) => `${env.PUBLIC_URL}/join/${code}`

/** The garage's invite link: the open one if there is one, or a new one. */
export async function createInvite(
  env: Env,
  garageId: string,
  user: User,
  rotate: boolean,
): Promise<{ url: string; expires_at: number }> {
  await requireOwner(env, garageId, user)
  if (!(await proUsers(env, [user.id])).has(user.id)) throw new HttpError(402, 'pro_required')
  const now = Date.now()
  if (!rotate) {
    const open = await env.DB.prepare(
      'SELECT code_sealed, expires_at FROM garage_invite WHERE garage_id = ?1 AND expires_at > ?2',
    )
      .bind(garageId, now + 60 * 60 * 1000)
      .first<{ code_sealed: string; expires_at: number }>()
    const code = open ? await unseal(env, 'invite-code', open.code_sealed) : null
    if (open && code) return { url: inviteUrl(env, code), expires_at: open.expires_at }
  }
  const bytes = crypto.getRandomValues(new Uint8Array(15))
  const code = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  const expiresAt = now + INVITE_MS
  await env.DB.prepare(
    `INSERT INTO garage_invite (garage_id, code_hash, code_sealed, expires_at)
     VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (garage_id) DO UPDATE SET
       code_hash = excluded.code_hash, code_sealed = excluded.code_sealed,
       expires_at = excluded.expires_at`,
  )
    .bind(garageId, await sha256Hex(code), await seal(env, 'invite-code', code), expiresAt)
    .run()
  return { url: inviteUrl(env, code), expires_at: expiresAt }
}

export const isInviteCode = (code: string) => /^[A-Za-z0-9_-]{20}$/.test(code)

interface InviteRow {
  garage_id: string
  owner_id: string
  owner_name: string
  owner_email: string
  members: number
  vehicles: number
}

async function findInvite(env: Env, code: string): Promise<InviteRow> {
  if (!isInviteCode(code)) throw new HttpError(404, 'invite_not_found')
  const row = await env.DB.prepare(
    `SELECT i.garage_id, g.owner_id, u."name" AS owner_name, u."email" AS owner_email,
            (SELECT COUNT(*) FROM garage_member m WHERE m.garage_id = i.garage_id) AS members,
            (SELECT COUNT(*) FROM vehicle v WHERE v.garage_id = i.garage_id AND v.archived_at IS NULL) AS vehicles
     FROM garage_invite i
     JOIN garage g ON g.id = i.garage_id
     JOIN "user" u ON u."id" = g.owner_id
     WHERE i.code_hash = ?1 AND i.expires_at > ?2`,
  )
    .bind(await sha256Hex(code), Date.now())
    .first<InviteRow>()
  if (!row) throw new HttpError(404, 'invite_not_found')
  return row
}

/**
 * What an invite says before anybody signs in: who it is from, and which garage, so
 * the app can tell somebody they are already in it.
 */
export async function previewInvite(env: Env, code: string) {
  const row = await findInvite(env, code)
  return {
    garage_id: row.garage_id,
    owner_name: displayName({ id: row.owner_id, email: row.owner_email, name: row.owner_name }),
    vehicles: row.vehicles,
    full: row.members >= GARAGE_SEATS,
  }
}

export async function acceptInvite(
  env: Env,
  code: string,
  user: User,
): Promise<{ garage_id: string }> {
  const row = await findInvite(env, code)
  const active = (await proUsers(env, [row.owner_id])).has(row.owner_id)
  if (!active) throw new HttpError(402, 'garage_not_pro')
  const now = Date.now()
  // The seat is counted and taken in one statement, so two people joining at
  // the same moment cannot both have the last one.
  const [joined] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO garage_member (garage_id, user_id, role, joined_at)
       SELECT ?1, ?2, 'member', ?3
       WHERE (SELECT COUNT(*) FROM garage_member WHERE garage_id = ?1) < ?4
       ON CONFLICT DO NOTHING`,
    ).bind(row.garage_id, user.id, now, GARAGE_SEATS),
    env.DB.prepare('UPDATE garage SET rev = rev + 1 WHERE id = ?1').bind(row.garage_id),
    env.DB.prepare(
      // The quota they set up in their own garage is the one they bring.
      `INSERT INTO person (id, garage_id, user_id, name, budi, quota_ml, sort, rev, updated_at)
       SELECT ?1, ?2, ?3, ?4, COALESCE(own.budi, 1), own.quota_ml, 100,
              (SELECT rev FROM garage WHERE id = ?2), ?5
       FROM (SELECT 1) LEFT JOIN (
         SELECT p.budi, p.quota_ml FROM person p JOIN garage g ON g.id = p.garage_id
         WHERE p.user_id = ?3 AND g.owner_id = ?3 LIMIT 1
       ) own
       WHERE EXISTS (SELECT 1 FROM garage_member WHERE garage_id = ?2 AND user_id = ?3)
         AND NOT EXISTS (SELECT 1 FROM person WHERE garage_id = ?2 AND user_id = ?3)`,
    ).bind(newId(), row.garage_id, user.id, displayName(user), now),
  ])
  if (!joined?.meta.changes) {
    const member = await env.DB.prepare(
      'SELECT 1 AS yes FROM garage_member WHERE garage_id = ?1 AND user_id = ?2',
    )
      .bind(row.garage_id, user.id)
      .first()
    if (!member) throw new HttpError(409, 'garage_full')
  }
  return { garage_id: row.garage_id }
}

/** The owner removes somebody, or somebody leaves. Their history stays with the vehicles. */
export async function removeMember(
  env: Env,
  garageId: string,
  memberId: string,
  user: User,
): Promise<void> {
  const garage = await env.DB.prepare(
    `SELECT g.owner_id FROM garage g
     JOIN garage_member m ON m.garage_id = g.id AND m.user_id = ?2 WHERE g.id = ?1`,
  )
    .bind(garageId, user.id)
    .first<{ owner_id: string }>()
  if (!garage) throw new HttpError(404, 'not_found')
  if (memberId === garage.owner_id) throw new HttpError(400, 'owner_stays')
  if (memberId !== user.id && garage.owner_id !== user.id) throw new HttpError(403, 'owner_only')
  const now = Date.now()
  await env.DB.batch([
    env.DB.prepare('UPDATE garage SET rev = rev + 1 WHERE id = ?1').bind(garageId),
    env.DB.prepare('DELETE FROM garage_member WHERE garage_id = ?1 AND user_id = ?2').bind(
      garageId,
      memberId,
    ),
    env.DB.prepare(
      `UPDATE person SET user_id = NULL, updated_at = ?3,
              rev = (SELECT rev FROM garage WHERE id = ?1)
       WHERE garage_id = ?1 AND user_id = ?2`,
    ).bind(garageId, memberId, now),
    // Whoever left has seen the link, so it stops working.
    env.DB.prepare('DELETE FROM garage_invite WHERE garage_id = ?1').bind(garageId),
  ])
}
