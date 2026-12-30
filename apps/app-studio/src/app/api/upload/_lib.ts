/**
 * Server-side bits the upload routes share. Node.js runtime only.
 *
 * The work itself lives in `src/data/storeUpload.mjs`, which the CLI scripts
 * import too. What is here is the part that is specific to being a request:
 * where captured PNGs are staged, and the Play edit that has to outlive the
 * request that opened it.
 */
import type { NextRequest } from 'next/server';
import path from 'path';

export {
  run, runJson, briefError,
  iosReady, androidReady,
  stageLocale, sortedPngs,
  iosVersion, iosLocalizationId,
  uploadIOSLocale, uploadIOSDescription,
  androidEditCreate, androidEditCommit, androidEditDelete,
  uploadAndroidLocale, uploadAndroidDescriptions,
  androidListingLocales, androidIconPath, uploadAndroidIcon,
  androidTracks, uploadAndroidReleaseNotes,
} from '@/data/storeUpload.mjs';

export {
  IOS_LOCALE_MAP, ANDROID_LOCALE_MAP,
  IOS_DEVICE_TYPE, ANDROID_IMAGE_TYPES,
  ANDROID_MAX_SCREENSHOTS,
} from '@/data/storeLocales.mjs';

/**
 * Captured PNGs land here before a CLI sees them. Project-local rather than a
 * temp dir so that when an upload goes wrong you can look at exactly what was
 * sent. Gitignored.
 */
export const STAGING_ROOT = path.join(process.cwd(), '.upload-staging');

export function stagingDir(...parts: string[]): string {
  return path.join(STAGING_ROOT, ...parts);
}

/**
 * A Play edit outlives the request that opened it: the modal opens one, sends
 * a request per locale, then commits. Kept on globalThis so a dev hot-reload
 * does not orphan an edit mid-run.
 */
export interface AndroidSession {
  editId: string;
  device: string;
}

declare global { var __androidSessions: Map<string, AndroidSession> | undefined; }

export const androidSessions: Map<string, AndroidSession> =
  globalThis.__androidSessions ?? new Map();

if (!globalThis.__androidSessions) {
  globalThis.__androidSessions = androidSessions;
}

/**
 * Play keeps one edit for an app, and opening another kills the first, so whatever opens one
 * claims this before it asks. A run whose tab was closed lets go after 20 minutes in which
 * nothing was sent.
 */
declare global { var __playClaim: { usedAt: number } | undefined; }

export function claimPlay(): boolean {
  if (globalThis.__playClaim && Date.now() - globalThis.__playClaim.usedAt < 20 * 60_000) return false;
  globalThis.__playClaim = { usedAt: Date.now() };
  return true;
}
export function keepPlay() {
  if (globalThis.__playClaim) globalThis.__playClaim.usedAt = Date.now();
}
export function releasePlay() {
  globalThis.__playClaim = undefined;
}
export const BUSY = 'Another Play upload is running. Wait for it to finish.';

/**
 * A screenshot upload's JSON body, or null when it is not JSON or arrived cut
 * short (Next cuts bodies above `middlewareClientMaxBodySize`, next.config.ts).
 * Without this the route threw outside its `try` and answered a bare 500.
 */
export async function readUpload<T>(req: NextRequest): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export const UNREADABLE_UPLOAD =
  'Could not read this upload: it was not JSON, or it was cut short above the size limit in next.config.ts.';

