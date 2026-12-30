# Working in this repo

Kete keeps track of a Malaysian driver's cars, motorcycles and EVs: fuel, charging,
service, road tax, washes and tolls.

```
apps/mobile      Expo app (expo-router, NativeWind)
apps/web         kete.my: a small build of static pages, and the Worker that serves them
apps/app-studio  the store screenshots and listing text, made and uploaded from a Mac
apps/cloudflare  workers/ (api, jobs, ota) and d1/ (app, common, ota)
packages/shared  every calculation, and the shape of every synced row
packages/data    rates, vehicles, highways: built from research/ by `pnpm data:build`
design/          the design board. docs/ the store listing guide
```

**[README.md](README.md) is the documentation.** Read the section you touch, and
update it in the same change. Do not add other documentation files.

**`pnpm check` before you say you are done.** It runs typecheck, every test suite,
Biome, the repo rules in `scripts/repo-rules.test.mjs` and the native fingerprint.

## What no check can catch

- **A number is worked out once, in `packages/shared`.** The phone and the Workers
  both import it. A screen that does its own arithmetic will disagree with the next one.
- **Money is whole sen, fuel is millilitres, electricity is watt-hours, distance is
  kilometres.** Dates are Malaysian calendar days (`packages/shared/src/time.ts`),
  whatever time zone the phone is in.
- **Saving never waits for a signal.** A screen writes through `src/data`, which
  shows the change at once and queues it. Never call the API from a screen to save.
- **Never block a driver over a missing detail.** The odometer, the place, the price
  and the time are all optional or worked out, and a guess is labelled as one.
- **The app will be in stores, so the backend can only be extended.** Add fields and
  default them. Never narrow an enum, rename a field or an error code, or require
  something an older app does not send.
- **Deploy the schema first, then the code that reads it:** D1, Workers, app. A merge
  to `main` does all three, and one that touches the app also submits it to TestFlight
  and Play's internal testers, so never merge or push to `main` unasked.
- **Never push an over-the-air update unasked**, and never dispatch `deploy.yml` with
  `ota` or `production`, `ota.yml` or `ota-promote.yml`.
- **Kete is not a government app.** No JPJ, MyJPJ or BUDI95 in the name or icon, no
  official logos, and never ask for a government login. The BUDI figure is an estimate
  wherever it is shown.
- **Use the pieces in `apps/mobile/src/ui`.** The same job looks the same on every
  screen. If a screen needs something new, add it there.
- **Copy is short and carried in English, Malay and Chinese** (`src/i18n/en`, `ms`,
  `zh`), written side by side. Chinese is Simplified, in the words Malaysians use.
  Say what it does: no slogans, cheering or jokes. Drop words before shrinking type.
- **This repository is public.** Secrets live in `.secrets/` (gitignored) or the
  console that issued them. Never commit a key, an account address, a store
  identifier, our own prices, or user and revenue numbers.

## Style

TypeScript, strict. Biome formats: no semicolons, single quotes, 100 columns.
Imports inside `packages/` and `apps/cloudflare` carry their `.ts` extension, because
Node runs those files directly in tests. No enums, namespaces or parameter properties
there, for the same reason. Comments say why, not what.
