# Kete

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/mobile/assets/brand/title-night.webp">
  <img src="apps/mobile/assets/brand/title.webp" alt="kete.my" width="320">
</picture>

Kete keeps track of a Malaysian driver's cars, motorcycles and EVs: fuel and
charging, real km/L, service, road tax and insurance, washes, tolls, work
claims, and what it all costs.

This repository holds the app (`apps/mobile`), its Cloudflare Workers
(`apps/cloudflare`), the website (`apps/web`), the tool that makes the store listings
(`apps/app-studio`), and what they share (`packages`). The code, its types and its tests are the reference for how it works. This file keeps what they cannot
hold.

Kete is independent. It is not affiliated with JPJ, the Ministry of Finance or
any government agency.

## Getting set up

You need Node 24, pnpm, and for native builds Xcode or the Android SDK with
JDK 17 (`ANDROID_HOME` and `JAVA_HOME` exported).

```sh
pnpm install
pnpm check          # types, tests, Biome, repo rules, native fingerprint
```

| Command | What it does |
| --- | --- |
| `pnpm check` | Everything CI checks except the bundle. Run it before you say you are done |
| `pnpm lint:fix` | Formats and fixes what Biome can |
| `pnpm start` | Metro for a development build |
| `pnpm api:dev` | The API Worker with a local database |
| `pnpm sim:build ios\|android [device]` | A development build, only after a native change |
| `pnpm sim:run <device> <agent-device>` | Metro, the local API and this checkout's JavaScript on a leased simulator |
| `pnpm --filter @kete/web dev` | The website, with a local API Worker behind it |
| `pnpm studio:dev` | The App Studio, on port 3001 |
| `pnpm data:build` | Rebuilds the bundled rates, highways and services from `packages/data/research` |
| `pnpm --filter @kete/mobile icons` | Rebuilds the icon set after adding a name to `scripts/gen-icons.mjs` |

`pnpm sim:run` and `pnpm api:dev` set up the local databases, and sign-in codes are
printed in the API's log, so no email is needed. `sim:run` uses its own local API.
Anything else talks to the live one, unless `EXPO_PUBLIC_API_URL` says otherwise.

## How the app works

- **The server has the truth and the phone never waits for it.** A write goes
  through `src/data`: it shows at once, is queued on the phone, and is sent when
  there is signal. `GET /v1/sync` returns what changed since the last revision.
  Each edit carries the row revision the phone saw and the fields it changed.
  D1 merges those fields in arrival order. A deleted driver or entry link becomes
  empty. A paper that belongs to a missing vehicle stays on the phone.
  One Undo cancels every pending delete of the row. On the server it can
  restore a deleted row and leaves a live one alone. If a delete is in flight, Undo
  carries its id so a late delivery cannot delete the row again. If the row
  was still there, the phone sends any edits waiting before the delete with
  just the fields the driver changed.
- **The phone sends changes in the driver's order.** When combining unsent
  edits, it takes only the fields changed in the later edit. A record moved
  to another vehicle keeps its earlier edits and any pending Undo. Before
  deleting the old vehicle, the phone waits for moves out of it to succeed,
  even across batches. If a replacement needs its slot, the phone archives
  the old vehicle first.
- **The phone saves the exact request before sending.** It retries under the
  same id if the answer is lost or membership lapses. D1 remembers a refusal
  for a full garage, a missing parent or a conflict, so a late copy cannot
  take effect. A new attempt after one of those refusals gets a new id.
  `POST /v1/mutate` answers with the revision, whether the operation changed
  anything and the merged row if it is still at that revision. The phone saves
  a new result before clearing the request. Only a pull moves the cursor.
  The phone ignores receipts covered by a pull or a newer saved row, even
  after leaving and rejoining a garage. The garage keeps operation ids,
  revisions, effects and refusal reasons until the garage is deleted.
- **A refused change stays on the phone.** The dash offers retry or discard.
  Background sync leaves a refusal alone until the record is edited, a
  missing row appears, a vehicle slot opens, the owner gets Pro or access
  returns. Try again retries the refused changes in that garage.
  When the garage is full, a driver can archive a vehicle already there or the
  owner can get Pro. If access ends, the phone stops sending that garage’s
  changes and offers to discard them together. If invited back, the phone
  retries each unanswered request under its original id before sending later
  edits. Until the first pull succeeds, the app shows a loading or retry
  screen. Automatic retries back off to once a minute.
- **A garage owns the data, not a person.** Everybody in a garage sees the same
  vehicles. A row carries its `garage_id`, and the API checks membership for each.
  The phone keeps pending changes and files by account across an expired session.
  It removes a garage’s downloaded files when sync reports that membership ended.
- **Every number is worked out in `packages/shared`** from the entries. Totals and
  averages are never stored, so correcting an entry corrects everything after it.
- **A vehicle's expiry dates are stored on it**, because a driver can type them with no
  record behind them. `settleExpiry` moves them when a renewal or a paper is saved,
  corrected or deleted. The current insurance renewal supplies the insurer and
  no-claim discount as well.
- **A guess is stored as a guess.** An odometer nobody read has
  `odo_source: 'guess'`. It places the entry on the logbook's scale and is never
  used to work out fuel use. When a driver skips the starting reading, Care
  estimates it from the first reliable reading as soon as one is logged.
  A snoozed job keeps its due date and comes back when the snooze ends.
- **A service counts from where the last one was done.** One at 22,000 km with a 10,000 km
  interval is due at 32,000 km, and is called by that number once logged. Only the check
  at 1,000 km is extra, as on the makers' schedules: 10,000 km still follows it. The maker's price beside it is for the nearest visit on
  their list.
- **A row's shape lives in `packages/shared/src/schema.ts`.** The app, the API and
  the database are tested against that one description. A new column is a
  migration in `d1/app`, a line there, and nothing else. The add vehicle form
  checks the same limits before queuing a vehicle.

Fuel use is measured from one full tank to the next. A driver who does not fill up can
say how full the tank is instead (`level_after`, a percentage), and `estimatesOf` works
from that. It needs half a tank burnt first, because a gauge is only read to about an
eighth. An estimate is kept apart from the measured tanks: it is written `~12.9`, is never
better, worse or the best, and sets the average only when there is no measured tank.
Without a tank size there is nothing to ask.

A fuel receipt can give ringgit, litres or both. Typing both keeps both, with one exception.
A pump's meter counts at the market price, and the BUDI subsidy comes off at payment. So
when both figures come to the market price, the MyKad was used and it has quota left,
`quoteForReceipt` saves what was paid instead of what the meter showed. A driver who did pay
the market price picks "No BUDI". A fill saved before this is put right when it is opened and saved.
Picking an amount with the ruler, a shortcut or a suggested correction works
out the litres again. When only one was given, the fill remembers which one Kete worked
out (`worked_out`), so changing the MyKad, the grade or the day later works it out again. Figures
that both came from the pump stay, and so do fills saved without that note.

A fill that goes past the quota is two prices. Its receipt shows each part with its own
litres and price (`fillParts`), and the two add up to what was paid.

The quota estimate uses only fills and balance checks up to that moment, across the
driver's vehicles in every garage they are in. Each garage keeps its own row for a
driver, so `eachDriver` lists them once and `wholeDriver` adds their rows together.
Advice about waiting for a new price uses the new month's allowance if the quota resets
first. The evening alert and Insights give the same reason for the saving. Bundled pump
prices fill gaps in older imports, including the start of the nationwide diesel quota on
1 July 2026.

A work trip (`kind: 'work'`) costs nothing itself, because its petrol and tolls
are entries of their own. It keeps the rate it was logged at, so a new rate does
not rewrite a claim already sent.

The EV trip total includes each charging stop at its displayed cost. A missing
battery size is shown as an estimate. The trip and the charging timer use the
same curve. At home, the bill includes energy lost in charging, and the fast
charger comparison uses what reached the battery.

The Nearby map opens on what the current vehicle runs on: chargers for an EV, petrol
for everything else, with chargers next for a plug-in hybrid (`poiKindsFor`). Choosing
another vehicle starts it again, without the old search, and so does changing this one
between electric and petrol. Otherwise it stays on what the driver picked. Tapping a
pin highlights its row and scrolls the list to it. Tapping it again opens the place.

The pump price chart covers three months, a year or everything, and a finger slid along it
reads any week. The app carries the weeks since September 2024, so it works without a signal.
The chart follows the market price. Everywhere else a driver with a BUDI quota sees the BUDI
price and anyone else the market price (`litrePrice`, with `useHasBudi` for
who is driving). The home screen and the prices screen put the market price beside it.

Switching between flat and reducing loan rates keeps the full rate for the
calculation. Only the displayed percentage is rounded. The rate ruler starts
at zero so switching rates never moves its origin.

### Setting up

Everything is set up before signing in: the vehicles, what to track, what the owner
already knows (how far they drive, the last service, when the road tax runs out), which
BUDI95 quota is theirs and the reminders. It ends on their own dash, and signing in
saves it.

- The order is in `src/features/setup/steps.ts`. **A question is only worth asking if its
  answer changes something**, and every one but the plate can be skipped.
- The setup is an ordinary garage on the phone with nobody to send to (`SetupProvider` in
  `src/data/garage.tsx`), so the same forms and cards work in it, and closing the app
  loses nothing. `src/data/setup.ts` moves it to the account after the first sync. An
  account that already has vehicles keeps its quota, and a plate it has is left alone.
- **What you track** (`src/features/tracks`) picks the cards on the dash, on this phone.
  It is in Settings afterwards.
- An invite, or "I already have an account", goes straight to signing in.

### Design

`design/index.html` is the board the app was drawn from. One idea runs through it:
a dashboard. A big number, a dial or a row of ticks, and the vehicle itself.

- Screens are built from `src/ui`. The same job looks the same everywhere: one
  thing to log is one form, with the same rows in the same order, and one button.
- The logbook's filters are pages. Fuel leads with the average, the last twelve fills and
  each fill's km/L beside its distance from that average (`packages/shared/src/fill-use.ts`).
  Within 3% of the average is grey, not green or red. A fill without a figure says why. The
  other filters lead with twelve months of spending.
- Colours are roles in `src/theme/tokens.ts`, with a day and a night value.
- The tab bar is Apple's Liquid Glass on iOS 26 and later, and a solid panel elsewhere.
- A ruler is for amounts. Give a large one a `step`.
- A day is chosen with `DatePicker`: swipe for the next month, tap its name for another month
  or year. It keeps one height, so nothing below it moves.
- Stations, chargers and map apps wear their own signs (`assets/brands`), which belong
  to their companies and only say whose place it is. A brand without one gets an icon.
- A sheet that is a route of its own (`log/odometer`) passes `inPlace` to `Sheet`. A native
  modal inside it would wait for the route to arrive before showing anything.
- Vehicles are put in order in the list the plate on the dash opens. The order is each
  vehicle's `sort`, so it is the garage's and everybody in it sees the same one. The Garage
  keeps cars above motorcycles.
- The status bar's colour is `useStatusBar`, which `Screen` calls. A `<StatusBar>` on a
  screen would also decide for the tabs mounted before it.
- A toast is drawn under a modal screen, so `add` says what went wrong in place.
- A number plate is drawn like the real one: white on black, or the electric plate's
  black frame, lime strip and German-style letters. Both alphabets are ours, drawn to
  the plate's millimetres by `scripts/fonts/plate.py`.
- Bugs and ideas go to Discord, from Help in Settings and from the website, with an email
  address for anybody without it. Both are in `packages/shared/src/contact.ts`.
- Copy says what is true and useful. No reassurance and no cheering. English uses
  both `_one` and `_other` for counts. Malay and Chinese use only `_other`.
- Text the app joins itself goes through `src/lib/phrases.ts`, because Chinese has its own
  comma, full stop and list mark. A day inside a sentence is `sayDateInline`.

### Vehicles

The catalogue (`packages/data/src/catalogue.json`) covers the cars and
motorcycles registered in Malaysia, ordered by JPJ's registration counts, so a
popular model is found first. `packages/data/scripts/catalogue.py` builds it.

A vehicle is drawn in the paint its owner picked, and can be turned around. Every
one is drawn in code from a short description, `scripts/car-models/drawn/<look>.json`:
its outline, windows, lamps, grille and wheels, in numbers. `drawn/kit.py` explains
the format for cars and `drawn/bike.py` for motorcycles, whose parts `motorcycle.py`
turns into solids. A spare wheel on the tailgate, a raised wing and wheel-arch flares
are solids too: `spare`, `wing` and `flare`. Nothing is a photograph or a generated picture. To make the small 3D models and publish them to R2:

```sh
uv run scripts/car-models/batch.py          # what changed, or name some looks
uv run scripts/car-models/thumbs.py
node scripts/publish-cars.mjs --remote
```

They go in the gitignored `.car-models/code/`. `thumbs.py` makes the small picture of
each one that lists show. Each file is published under a hash of its contents, and the
index goes last. Every KCAR file ends with two six-byte plate positions. A height of
zero leaves that end bare. A look with no description yet falls back to the nearest version of
the same model, then to a drawing of its body type. An engine in `generations.json` can
name a `look` of its own, for a car sold with two roofs, such as the MX-5.

**The studio** (`src/features/vehicle/studio`) is where an owner changes more than the
paint: a finish, wheels, rims, brakes, a roof, stripes, tint, ride height and what is
bolted on. The choices are one field, `vehicle.custom`, words from the lists in
`packages/shared/src/custom.ts`. A word this version does not know is not
drawn, and is kept until another choice takes its place. Two phones that save a look at the
same time do not mix them: the last one stays.

- **No model file knows about any of it.** `src/ui/car/custom.ts` adds to the shader, which
  works from where on the vehicle a pixel is, so it fits every drawing, and
  `src/ui/car/parts.ts` measures the mesh to place spoilers, roof boxes and baskets. A stock
  vehicle runs the plain shader, and the website is given neither file.
- **A design is numbers, not a branch.** Wheels and stripes are rows of a table fed to the
  same few lines of shader, and a car's wheels have a shader to themselves. A shader full of
  branches takes a phone seconds to put together the first time.
- Expo's GL writes a uniform that a shader has not got over its first one, where a browser
  ignores it. So look at a change on a phone, not only in Chrome. The iOS simulator draws
  without a GPU: the first frame of a customised car takes it some seconds.
- A change to how a choice is drawn needs `DRAWN` in the shared file raised, or phones keep
  the pictures they have.
- Each tile is the owner's own vehicle with that choice on, drawn when its part is opened.
- To add a choice: its word in the shared list, its drawing in `custom.ts`, its name in the
  three languages. Then look at it on a hatch, a saloon, a van, a pickup and a kapcai.

The other drawings are made by scripts too, and only need running after a change to one:
`scripts/vehicle-art/build.py` for the body types, the car from above and the one in
foam, all rendered from the same descriptions, `scripts/app-icons/build.mjs` for the
car with the P sticker on the icon, the splash, the favicons and the title (no
maker's badge or model name on it), `scripts/fonts/cut.py` for the text faces and `scripts/fonts/plate.py` for the plates.

"made by hellotinkers" on the splash is `assets/studio/splash.png` and
`splash-dark.png`, 200 x 80 points drawn at four times that. `expo-splash-screen` takes
one image only, so `plugins/withMadeBy.js` adds this one after every other mod: to the
launch storyboard on iOS, and as the branding image of Android 12's splash (older
versions show the splash without it). RiceCal and Money2Time have the same plugin, and
the same card in About (`src/features/StudioCard.tsx`), each in its own look. Kete's is the
yellow panel, with the studio's peeker as the hub of a dial.

### Widgets

Nine for the home screen on both phones, and six of them for the iOS lock screen too.
`WIDGETS` in `packages/shared/src/widget-prefs.ts` lists them. The dial and what is next
are free, and the rest come with Pro: on the home screen a locked one shows the vehicle
under a cover. The gallery and the app preview it in full.

- A widget cannot work anything out, translate or draw in 3D. So the app leaves it a
  finished week ahead (`packages/shared/src/widget.ts`), with its colours, icons and
  choices (`src/features/widgets/document.ts`) and each vehicle as pictures
  (`pictures.ts`), a few seconds after anything changes, or as the app is left.
- Settings, Widgets has a page for each one: its colour, its vehicle, what it shows, and
  for the vehicle the side it is turned to. The choices stay on this phone.
- **What a page previews is the widget.** The app compiles the same drawings as the home
  screen, `modules/kete-widgets/ios/drawing` in SwiftUI and `WidgetDrawing.kt` on a canvas,
  and shows a picture made by them. A change to one is a change to both.
- `widgets/ios` holds only what the extension needs: the gallery's names and the timelines.
  A new Swift file needs `expo prebuild --clean`.
- The pictures in Android's gallery (`res/drawable*/kete_widget_*_preview`) have no words,
  because a picture cannot be translated.

### Free and Pro

Logging by hand, reminders and every calculator are free. Pro adds unlimited photo
logging (fair use is `PRO.scansPerMonth`), more vehicles, sharing a garage, seven of the
nine widgets, customising a vehicle beyond its colour, and exports. The allowances are `FREE` and `PRO` in
`packages/shared/src/reference.ts`. The API enforces them; the app only explains them.
Widgets are drawn on the phone, so there the app decides. In the studio everything can be
tried without Pro and the colour saved. A look that is already on stays when Pro ends, and
can be taken off: the API leaves any other change to it out and makes the rest. Prices are set in the stores and
read from RevenueCat, and never written here. Joining a Pro garage shares the allowance
(`pro`). Only the owner's own entitlement (`personalPro`) raises their garage's vehicle
limit and confirms a purchase or restore.

A new account is shown Kete Pro once, over its dash, and can close it
(`src/features/setup/useFirstPaywall.ts`). An account that already has a vehicle or Pro is
not, and neither is somebody who came by an invite.

A free trial needs nothing here: set one in the stores, and the Pro screen offers it to those
the store gives it to, with a timeline of what happens on which day. The reminder two days
before the first payment (`TRIAL_NOTICE_DAYS`) is booked with the others in
`useReminderPlan`, and dropped once the trial is cancelled.

A payment can be made later: cash at a shop for Google Play, a parent's approval for
Apple. The Pro screen says so, and the phone remembers it for 14 days: RevenueCat hears of
such a purchase from its SDK, so the app loads it at launch until the store answers.
Renewals and refunds reach RevenueCat from the stores themselves:
App Store Server Notifications in App Store Connect, real-time developer notifications in
Play Console.

A photo no model answered about is not counted. One that was answered but could not
be read is free 20 times a month, and counts after that.

## The website

`apps/web` is kete.my: a home page and a contact form in each language, under `/en/`, `/ms/`
and `/zh/`, and `/` sends a visitor to theirs. The home page is the dial from the app, set up for a vehicle the visitor
picks, and a receipt of what a month costs that ends where only they know the rest.

- `scripts/build.ts` writes plain HTML into `dist/`, with no framework. `wrangler`
  runs it before a deploy.
- **It takes the look and the sums from the app and copies neither**: the colours
  (`theme/tokens.ts`), the icons, the app icon and title, the 3D
  renderer, and every figure from `packages/shared`.
- **Any model in the catalogue can be picked**, by brand or by name with the app's own
  search, then its year and engine where there is more than one. Years show only for a
  model whose shape changed. The build works out every figure into one file
  (`src/list.ts`), which is fetched when the picker is opened. The drawing is the one
  `drawnLook` in `packages/shared` picks, as in the app, and wears the plate that is
  typed. Where there is none, a picture of the shape stands in.
  The list shows each drawn model as itself, in a small picture published with it.
- `/en/contact/` and its two sisters are the contact form (`src/page/contact.ts`). It posts
  to `/contact`, where the Worker emails the message to support@kete.my, with the visitor
  as the one to reply to, and keeps no copy. Five a minute from one address, and a field
  nobody sees catches programs.
  `/contact` leads to the visitor's language.
- The App Store and Google Play buttons are greyed out with a “Coming soon” badge, and are not links
  (`stores` in `src/page/parts.ts`), until the app is in the stores.
- Every page ends with who makes Kete, Hello Tinkers, and their other apps (`studio` in
  `src/page/frame.ts`). The apps' icons are stacked, and spread with their names under a
  pointer or the keyboard's focus; a phone or a narrow window shows them spread.
- The page works as HTML alone. The script moves the dial, and the 3D drawing (about
  240 KB) comes after the page has loaded, or not until it is touched for a visitor
  who saves data or asks for less motion. A car kept from the last visit that has no
  still of its own loads its drawing at once, except for a visitor who saves data.
- `/en/privacy/`, `/en/terms/`, `/en/delete-account/` and their sisters are the documents the stores
  ask for (`src/legal/`), with the same sections in each language. Move `changed` with every edit.
  `/privacy` and the others lead to the visitor's language, and the API Worker's old addresses lead here.
- `/prices.json` and `/cars/*` are passed on from the API Worker
  over a service binding, so the drawings have one copy. Should prices not come, the page shows
  the latest week in the app’s `apps/mobile/src/data/prices.json`, with its date.
- `pnpm --filter @kete/web art [screenshots]` draws the pictures in `public/`, which
  are committed. It needs Chrome and `.car-models/`. `scripts/fonts.py` cuts the fonts.
- The vehicle, its year, engine and paint, and a typed plate stay in the browser's
  `localStorage` (`src/client/saved.ts`) and are there on the next visit. The plate is never
  sent, and of the vehicle only its drawing is asked for, by model. The car's figures and its
  last drawing are kept beside them, so a reload begins with that car: `src/page/hold.ts`
  holds the first paint, for that visitor only, until the script has put it there. Until a
  plate is typed the page shows a made-up one, `KETE 0` and two digits: JPJ issues no number
  that begins with a nought, so it is never somebody's.
- PostHog and Google Analytics count visits (`src/client/visit.ts`), on kete.my itself only and
  not for a browser that sends Do Not Track or Global Privacy Control. The Worker marks the
  page for one that says so only in the request. See
  [Analytics](#analytics). Nothing else is loaded from another address: the policy in
  `scripts/build.ts` names the ones allowed. A configuration rule on the zone keeps
  Cloudflare from adding its own analytics script.

## The App Studio

`apps/app-studio` is a Next.js tool that makes the store listings from source and uploads
them: `pnpm studio:dev`, then <http://localhost:3001>. It runs on a Mac only and nothing
deploys it, so a change to it alone sends drivers nothing. Paths below are inside it.

| View | Size | Goes to |
| --- | --- | --- |
| iPhone 6.9" | 1290 × 2796, 9 images | App Store |
| iPhone Duo | 2853 × 2007, 8 images | App Store |
| iPad 13" | 2064 × 2752, 8 images | App Store, and Play's two tablet galleries |
| Android | 1080 × 1920, 8 images | Play |
| Header | 3840 × 1646 | App Store |
| Feature graphic, icon | 1024 × 500, 512 × 512 | Play |
| Landing card | 1200 × 1200 | Shared links |
| Descriptions | Text | Both |

| To change | Edit |
| --- | --- |
| Headlines and panel copy | `src/scenes/locales/` |
| Order and layout | `src/scenes/sceneData.tsx`, `duoSceneData.tsx` |
| Names, subtitles, keywords, short descriptions | `src/data/listingCopy.mjs` |
| Descriptions and release notes | `src/data/appDescriptions.ts` |
| Store languages | `src/data/storeLocales.mjs` |
| App captures | `public/assets/screenshots-*/`, with `capture.json` beside them |

- **The frames show the real app**, with made-up plates and amounts, and use its colours and
  type. A test fails when the palette and the app's differ.
- **Every capture is recorded** with its checksum and the commit it shows.
  `check:screenshots` fails on a missing, wrong-sized, repeated or unrecorded one. The skill
  `update-app-studio-screenshots` takes them again.
- **It answers this Mac only.** The upload routes write files and change the live listings,
  so the server listens on `127.0.0.1` and `src/middleware.ts` refuses any other host,
  origin or site, and any write that is not JSON. A new route keeps that.
- **An export needs a visible tab.** Drawing waits on a frame that a hidden tab never gets,
  so it hangs there with no error.
- Uploading needs `asc` and `gplay` signed in, and an `.env.local` copied from
  `.env.example`. The store identifiers stay in that file.
- An upload changes a live listing or the version under review. Do a `--dry-run` first.
  Nothing in it submits for review: once Kete is out on Play's production track, an upload
  that Play will not hold back stops with an error.

Why each word is in the listing is in [the listing guide](docs/seo-aso-guide.md).

## Services

| Worker | What it does |
| --- | --- |
| `kete-api`, `api.kete.my` | Sign-in, sync, garages, files, photo reading, places, prices, weather, map tiles |
| `kete-jobs` | On a schedule: pump prices, places, the forecast, clearing out what was deleted |
| `kete-ota`, `ota.kete.my` | Tells an installed app about over-the-air updates, and serves them |
| `kete-web`, `kete.my` | The website |

| Store | What is in it |
| --- | --- |
| D1 `kete-d1-app` | Accounts and everything drivers log. `d1/app/migrations` |
| D1 `kete-d1-common` | The same for everybody: places, pump prices, the forecast. `d1/common/schema.sql` |
| D1 `kete-d1-ota` | The update catalogue. `d1/ota/migrations` |
| R2 `kete-media` | Receipts and papers. Private, read through the API |
| R2 `kete-map` | The map of Malaysia, its fonts, and the vehicle drawings |
| R2 `kete-ota` | Update bundles |

What is common can be fetched again from its source, so it has a schema and no
migrations. What drivers log cannot, so it has migrations, and they only add.

Receipt and paper ids are immutable. A retry must send the same bytes.
Deleting an account removes access and queues its garage for erasure in one
D1 transaction. The API erases the first page, then the daily cleanup finishes
the job and checks for late uploads. It also drains unreferenced files over
30 days old, oldest first, for up to 12 minutes per run.

A job can be run by hand with `POST /run/<job>` and the `JOBS_TOKEN`. The jobs
Worker has no public address, so use `wrangler dev --remote` or a temporary route.

### What the stores check

- **A photo is read by somebody else's AI.** The app does not ask first. The privacy policy
  in `apps/web/src/legal` says who reads it, and a new reader has to be named there before it is used.
- An account can be deleted in Settings, Account and at `kete.my/delete-account`, the
  address Google Play asks for. Mail sent from there has to be answered within the 30 days it promises.
- A free trial is offered only to somebody the store says will get one.
- Government figures carry a link to their source, in Settings, About Kete and where they
  are shown.
- What leaves the phone is declared in `privacyManifests` in `app.json`, the privacy policy,
  App Store Connect and Play's Data safety form. A change to one is a change to all four.

What to fill in at each store is in [the listing guide](docs/seo-aso-guide.md#store-review).

### Signing in

Three ways, none with a password: Apple, Google, and a code by email. The app asks
`GET /v1/methods` and shows only what is set up, so a button never leads nowhere.

| To turn on | Set |
| --- | --- |
| Email | Nothing more: codes come from `EMAIL_FROM`, on a domain onboarded to Cloudflare Email Service |
| Google | `GOOGLE_CLIENT_IDS` on the API, `EXPO_PUBLIC_GOOGLE_*` and `GOOGLE_IOS_URL_SCHEME` in EAS |
| Apple | The Sign in with Apple capability on the App ID. The `APPLE_*` secrets revoke tokens on deletion |

An address can be sent 10 codes and enter 20 wrong ones in a Malaysian day, across
all its codes. Only a code that was mailed counts as sent, and only one that was compared
and did not match counts as wrong. Reviewers are never mailed, so only their wrong codes count. The counts are in D1
under a keyed hash of the address, and the daily cleanup clears earlier days. Past
either limit the answer is `429 slow_down`, as it is for the limits per minute. Limits
by network count an IPv6 /64 as one.

### Secrets

Set with `wrangler secret put` in the Worker's folder. The comments at the end of
each `wrangler.jsonc` list them. The working copies are in `.secrets/`.

| Where | Name |
| --- | --- |
| `kete-api` | `BETTER_AUTH_SECRET`, `REVENUECAT_WEBHOOK_TOKEN`, `REVENUECAT_SECRET_KEY` |
| `kete-api`, optional | `OPENROUTER_API_KEY` (photos are read by Workers AI without it), `PRO_ACCOUNTS`, `REVIEW_ACCOUNTS`, `REVIEW_CODE`, `APPLE_*` |
| `kete-jobs` | `JOBS_TOKEN`, and `OPEN_CHARGE_MAP_KEY` (optional: more chargers than OpenStreetMap has) |
| `kete-ota` | `FILE_URL_SECRET` |
| GitHub, repository | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `OTA_D1_READ_TOKEN`, `EXPO_TOKEN`, `ASC_APP_ID` |
| GitHub, `ota` environment | `HOT_UPDATER_CLOUDFLARE_API_TOKEN`, `HOT_UPDATER_CLOUDFLARE_R2_ACCESS_KEY_ID`, `HOT_UPDATER_CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `HOT_UPDATER_BUNDLE_SIGNING_KEY`, `STORE_BUILD_HANDOFF_KEY` |
| EAS, `production` | `EXPO_PUBLIC_HOT_UPDATER_API_KEY`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` |
| EAS, `production`, optional | `POSTHOG_CLI_API_KEY` (sensitive, since a local build cannot read a secret one: a personal key with error tracking write and organisation read) and `POSTHOG_CLI_PROJECT_ID`, for readable crash reports |

`OPENROUTER_API_KEY` comes from Kete's own OpenRouter workspace, never another project's.
That workspace holds an Anthropic key from Kete's own Claude Console workspace, first in
line and with OpenRouter's Anthropic capacity turned off, so Anthropic bills Kete directly.
Give both keys no expiry (the Claude Console offers 30 days) and both workspaces a spend
limit. If either key stops working, Workers AI reads the photos and the Worker logs
`photo reader failed`. The scan prompt is the same for everybody, and each scan asks for
it to be cached for an hour: keep dates and anything about a person out of it.

The GitHub environment `ota-soak` holds no secrets. Its wait timer is the hour an
update spends on beta.

## Deploying

A merge to `main` runs `cloudflare.yml`: the D1 schemas, then the jobs, update and
API Workers, then the website, in that order. `deploy.yml` waits for it before sending the app an
update. An older app keeps calling a newer API, so the API only grows: add a field
with a default, and never rename, narrow or require one.

### Store builds

A merge that touches the app also builds iOS and Android, submits them and registers them
for updates, so a native change needs nothing by hand. iOS goes to TestFlight, and Google
Play rolls the build out to the internal testers. Neither is a public release. A merge
that changes only the website, the Workers, `scripts/`, `.github/` or a Markdown file
builds nothing (`NON_APP_PATHS` in `deploy.yml`), and one that a newer app change has
already overtaken leaves the build to it.

The logs of a failed build are an artifact, encrypted because anyone can download it.
`store-build-handoff.sh open` reads it with the private hand-off key.

The builds start beside the checks, and submit once the checks have passed and the backend
is deployed. To try a change to the store build itself, dispatch `deploy.yml` from its
branch with `production` and `submit` off, which only builds. It runs that branch's code
with the production `EXPO_TOKEN`, so only do it for a branch you trust.

GitHub drops a build that finds no free Mac within 15 minutes.
`retry-unstarted-builds.yml` starts it again, up to seven times, unless a later merge has
changed the app.

### First store build

1. Create the client key with `hot-updater`, and set it in EAS.
2. Fill in the secrets above. The private half of the hand-off key is in `.secrets/`; its
   public half is `.github/keys/store-build-handoff.pem`.
3. Dispatch `deploy.yml` with `production` and the platform `all`. `submit` sends it to the stores and
   registers it for updates. Merges that touch the app do the same by themselves, so set
   the secrets first.

## Over-the-air updates

HotUpdater, on our own Worker. An update is signed, and a phone installs only what
the key in `apps/mobile/keys/public-key.pem` verifies.

### What needs a store build

Anything that changes `apps/mobile/fingerprint.json`: a native package, a config
plugin, `app.json`, an icon or a font. `pnpm check` rewrites the file when it is
stale. Commit it. The version is in `version.json` so that raising it does not cut
older installs off.

### What a merge ships

For each platform whose fingerprint matches a registered store build, a merge that
touches the app goes to `beta` at once, which TestFlight installs follow, and to
`production` an hour later. `ota-promote.yml` waits that hour in a run of its own, so the
run that builds the app ends and a dropped build can start again. With no matching store
build it sends no update, and the change arrives in the store build the same merge makes.
If a store build was submitted but not registered, import it by hand from `apps/mobile`:

```sh
npx hot-updater native-build import <file> --channel production
```

### Rolling out and rolling back

`ota.yml`, run from `main`:

| Action | What it does |
| --- | --- |
| `list` | Recent updates and their labels |
| `disable` | Phones go back to the update before, in about 15 seconds. On beta it is then never promoted |
| `enable` | Restores a disabled update |
| `rollout` | Sets the percentage of phones that get it |
| `promote` | Sends a beta update to production now instead of after its hour |

A phone whose update crashes at launch goes back by itself.

### OTA storage and retention

`ota-storage.yml` retires old updates and deletes files nothing refers to, weekly.
Run by hand, it only shows what it would delete.

## Error tracking

Errors go through `reportError` in `src/lib/errors.ts` to PostHog, with crashes. The
same one is sent once in five minutes. Builds and updates upload their source maps
once `POSTHOG_CLI_API_KEY` and `POSTHOG_CLI_PROJECT_ID` are set in EAS.
Set both, or neither.

## Analytics

PostHog, in a Kete organisation of its own, under the account's id and nothing else
about the person. No event carries a plate, a place, an amount or a name, and the app
tells PostHog not to work out a place from the network address. Native crashes cannot carry
that request, so the project's own GeoIP transformation is cut down to the country: put
back as PostHog ships it, it adds a town and coordinates. A
development build sends nothing unless `EXPO_PUBLIC_POSTHOG_DEV=1`.

This is the whole list. `src/lib/analytics.ts` has the properties, and
`scripts/repo-rules.test.mjs` checks that the two agree.

| Event | When |
| --- | --- |
| `App Active` | Once a day, with how many vehicles of which sort |
| `Signed In` | A sign-in worked |
| `Setup Step` | A step of the setup was reached, from the welcome screen on, before signing in. Not the welcome screen on a phone that has had an account |
| `Setup Finished` | What was set up before signing in reached the account: how many vehicles, and what is tracked |
| `Vehicle Added` | A vehicle was added, before signing in or after |
| `Entry Logged` | Something new was logged, and how: a form, a photo, a sentence, or one tap |
| `Photo Read` | A photo was sent to be read, and how it went |
| `Paper Added` | A paper was put in the glovebox |
| `Place Opened` | A station or workshop was opened |
| `Shared` | A picture, a PDF, a spreadsheet or an invite was shared |
| `Reminders Answered` | Notifications were offered, where, and whether they were allowed |
| `Pro Viewed` | The Pro screen was opened, and from where |
| `Purchase Started` | The store sheet was asked for |
| `Purchase Finished` | It closed, and how. RevenueCat knows what was paid |
| `Purchase Restored` | An earlier purchase was looked for, and what came of it |
| `Account Deleted` | Somebody deleted their account |

### On kete.my

The same PostHog project, and the Google Analytics property “Kete”. Visitors are never
identified. PostHog gets the fields written in `visit.ts` and has no library on the page.
Addresses are sent without what follows `?`, apart from `utm_source`, `medium`, `campaign`
and `content` when they are plain tags like `launch-2027`, starting with a letter. Another
site's address is cut down to its name. No event says which vehicle or plate.
`src/legal/` tells visitors all of this, so change the two together.

| On the website | When |
| --- | --- |
| `$pageview`, `$pageleave` | A page was opened, and left. Google's own is `page_view` |
| `Vehicle Tried` | The visitor changed the vehicle on the dial, once each time the page is opened |
| `Contact Sent` | A message was sent with the contact form |

## Where the numbers come from

`packages/data/research` keeps the source of every rate beside it.

| What | Source |
| --- | --- |
| Pump prices | data.gov.my, read every Wednesday evening, when the new ones are announced |
| BUDI95 quota | The Ministry of Finance's rules. What is left is an estimate, and labelled as one |
| Road tax | JPJ's published bands, by engine or motor and by region, including Langkawi and Labuan |
| Vehicles | JPJ registrations on data.gov.my |
| Service intervals | The makers' published schedules |
| Service prices | The makers' own price lists and nobody else's. See below |
| Places and the map | © OpenStreetMap contributors |
| Weather | MET Malaysia, on data.gov.my |

### Service prices

**Care → Official service prices** shows what a car's maker charges at each service,
what is replaced, and the parts, labour and tax, so a driver can hold a bill against it.
It covers Perodua, Proton, Honda, Toyota, Nissan, Mitsubishi, Hyundai, Volkswagen, Isuzu,
Chery, Omoda, Jaecoo, GWM, MG, GAC, Aion and Zeekr, and Kawasaki motorcycles. Mazda, BYD,
Kia and Subaru publish only what some years of servicing cost, so those show as plans.
A maker that publishes neither is not in it.

- **Only a maker's or its distributor's own site counts**, and a test holds the list of
  them. A dealer's copy does not: `perodua.com` is a dealer, Perodua is `perodua.com.my`.
- **No price is typed in.** `uv run scripts/service-prices/fetch.py <empty folder>` in
  `packages/data` downloads the lists (on a Mac, for the sheets that have to be read as
  pictures), `read.py <folder>` turns them into `research/service-prices.json`, and
  `pnpm data:build` packs that for the app. Toyota's month is set at the top of `fetch.py`.
- **A visit's lines are kept only when they add up to the total the maker printed.** If
  not, only the total is shown. A sheet read as a picture is stricter: every visit has to
  add up in one of three readings, or the sheet is left out. `read.py` names every sheet it left out.
- `more.py` reads the makers with a layout of their own, and the plans.
- `cars.py` says which car a sheet is for. Its years, fuel and engine decide
  which list comes first, and whether a price may be named without asking.
- The app names one price beside a reminder or on a bill only when every list that fits
  the car has that visit and agrees on it, nothing is charged on top, and it is not free
  for the first owner. Otherwise the driver picks the version.

A rate that changes goes into the research with its source, then `pnpm data:build`.
The app also asks the API for newer rates, so a change does not wait for an update.
