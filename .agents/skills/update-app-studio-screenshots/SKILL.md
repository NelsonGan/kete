---
name: update-app-studio-screenshots
description: Recapture the app screens the Kete App Studio frames (iPhone, iPhone Duo, iPad and Android, in English, Malay and Chinese) from the current app with a made-up account. Use after a screen in the store screenshots changes, or when asked to refresh, update or recapture the App Studio, App Store or Play screenshots.
---

# Recapture the store screens

Eight screens a language in `apps/app-studio/public/assets/screenshots-<set>/<lang>/`
(the Duo's set is `screenshots-iphone-duo`):
`1-dash`, `2-cover`, `3-fuel`, `4-ev`, `5-moto`, `6-care`, `7-month`, `8-logbook`. The sizes are in
`apps/app-studio/scripts/captures.mjs`.

| Set | Device to lease | Notes |
| --- | --- | --- |
| `iphone` | iPhone 18 Pro Max | Starts bare: install the development build first |
| `duo` | iPhone Duo | Captured unfolded, on its side |
| `ipad` | iPad Pro 13-inch (M5) | Upright |
| `android` | Pixel 10 | Play only |

One device at a time: close each before the next.

1. **The account.** It needs Kete Pro for a third vehicle, so its address has to be in
   `PRO_ACCOUNTS`, and in `REVIEW_ACCOUNTS` so that a fixed code signs it in. The reviewers'
   Pro account is one: its address and code are in `.secrets/`. A new account is filled with
   `KETE_EMAIL=... KETE_CODE=... node scripts/capture/seed.mjs`. Dates move, so check that
   the last fill still looks recent and the road tax is still ahead.
2. **The device.** Open it, run this checkout's JavaScript on it against the live API (Metro
   with no `EXPO_PUBLIC_API_URL`) and sign in. Pin the status bar at 9:41. A development
   build older than a native module shows an error on the screens that use it: build this
   checkout's with `simlock-build`.
3. **Capture**, from `apps/app-studio`, one language at a time:

   ```sh
   scripts/capture/shoot.sh <iphone|duo|ipad|android> <agent-device> <en|ms|zh> [device id]
   ```

   That takes every screen but the home. For `1-dash`, turn the driver's BUDI95 off with
   `KETE_EMAIL=... KETE_CODE=... node scripts/capture/budi.mjs off`, open the app again, and
   run the same command with `ONLY=home` in front. Then turn it back `on`.

4. **Look at every picture** for the wrong language, vehicle or screen, a toast, an open
   sheet, or the development tools:
   `ffmpeg -pattern_type glob -i 'zh/*.png' -vf 'scale=300:-1,tile=8x1' -frames:v 1 sheet.png`.
5. **Record them.** `oxipng -o 4 --nc --strip safe` each file, commit nothing yet, then
   `node scripts/record-captures.mjs screenshots-<set>` and
   `pnpm --filter @kete/app-studio check:screenshots`.
6. Look at the scenes in the studio, then replace the whole set in one commit: every version
   of a picture stays in the repository for good. Uploading is a separate step the user asks
   for.
