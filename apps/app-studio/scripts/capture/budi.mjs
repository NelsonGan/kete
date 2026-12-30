/**
 * Turns the made-up driver's BUDI95 on or off. Off, the dash shows the range left in the
 * tank over the car's km/L, which is the home the first store image shows. On, the pump
 * screen shows the subsidised price.
 *
 *   KETE_EMAIL=... KETE_CODE=... node scripts/capture/budi.mjs <on|off> [api address]
 */
import { newId } from '../../../../packages/shared/src/index.ts'

const [, , state, api = 'https://api.kete.my'] = process.argv
const { KETE_EMAIL: email, KETE_CODE: otp } = process.env
if (!['on', 'off'].includes(state) || !email || !otp) throw new Error('usage: KETE_EMAIL=... KETE_CODE=... budi.mjs <on|off> [api address]')
const call = async (path, init = {}, token) => {
  const r = await fetch(api + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } })
  const j = await r.json(); if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`); return j
}
const post = (path, body, token) => call(path, { method: 'POST', body: JSON.stringify(body) }, token)
await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
const { token } = await post('/api/auth/sign-in/email-otp', { email, otp })
const person = (await call('/v1/sync', {}, token)).rows.person[0]
const put = { ...person, budi: state === 'on' }
const { results } = await post('/v1/mutate', { ops: [{ op: newId(), table: 'person', baseRev: person.rev, put, fields: ['budi'] }] }, token)
if (!results.every((r) => r.ok)) throw new Error(JSON.stringify(results))
console.log(`BUDI95 is ${state}`)
