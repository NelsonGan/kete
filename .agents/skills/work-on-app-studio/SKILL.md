---
name: work-on-app-studio
description: Work in the Kete App Studio, apps/app-studio, the Next.js tool that makes the App Store and Google Play listing images (iPhone, iPhone Duo, iPad and Android screenshots, the App Store header and search creatives, the Play feature graphic and icon) and holds the listing text in English, Malay and Chinese, and uploads both through the asc and gplay CLIs. Use when changing store screenshots, their headlines, store descriptions, keywords or creatives, or when exporting, uploading or checking what a store listing says.
---

# The App Studio

Read README, *The App Studio*, first, and `docs/seo-aso-guide.md` before you change a
name, subtitle, keyword or description: it says why each word is there.

```sh
pnpm studio:dev                                       # http://localhost:3001
pnpm --filter @kete/app-studio test                   # copy limits, uploads, galleries
pnpm --filter @kete/app-studio check:screenshots      # every capture against its record
```

Stop the server when you are done: `kill $(lsof -tnP -iTCP:3001 -sTCP:LISTEN)`.

## Changing something

- **Copy.** Two lines a headline, split with `\n`. Say what the screen shows: no slogans,
  no price, no trial length. The BUDI figure is an estimate. English, Malay and Chinese
  change together.
- **Colours** are the app's. A test compares them with `apps/mobile/src/theme/tokens.ts`.
- **Captures** are replaced with
  [update-app-studio-screenshots](../update-app-studio-screenshots/SKILL.md).
- **A new route** keeps the guard in `src/middleware.ts` (this Mac only) and the names
  `stageLocale` accepts, since both end in a path that is deleted and rewritten.

Look at every view you changed in all three languages. `?view=ipad&lang=zh` opens one:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --hide-scrollbars --user-data-dir="$TMPDIR/chrome-studio" --window-size=1600,1000 \
  --virtual-time-budget=20000 --screenshot="$TMPDIR/studio.png" "http://localhost:3001/?view=ipad&lang=zh"
```

**An export needs a visible tab.** It waits on `requestAnimationFrame`, which a hidden tab
never fires, so it hangs there with no error.

## Uploading

An upload changes the live listing or the version waiting for review, so **only upload when
the user asks**. Do a `--dry-run` first and show them what it would send. Never submit for
review unasked. From `apps/app-studio`, with an unzipped **Export All Locales** folder:

```sh
pnpm upload:ios --dir <folder> --device phone --dry-run       # phone, duo or ipad
pnpm upload:android --dir <folder> --device android --dry-run # android or tablet
```

`asc` and `gplay` hold the credentials (`asc doctor`, `gplay doctor`). `.env.local` only
names the app: copy `.env.local.example`. Never put a key or a store identifier in the repo.
iOS needs a version that can still be edited.
