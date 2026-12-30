# Kete: SEO and ASO guide

Researched 28 December 2026 for Malaysia, and the store listings again on 30 December. Before each submission, remove anything the app doesn't do.

## The plan in short

1. **Lead with "roadtax", one word.**
2. **Fill in English (UK), Malay and Simplified Chinese on the App Store.** Malaysia reads the first two. Singapore reads English (UK) and Simplified Chinese, so the Chinese listing is for there. On Google Play, fill in all three.
3. **Use kete.my for what a listing can't hold:** fuel prices, roadtax calculators and service schedules by model.
4. **Always say "Kete app" in marketing.** For "kete", Google currently suggests Ketereh, keterangan and kereta.
5. **Never look like a government app.** Kete mentions BUDI95 and road tax, so this is the main rejection risk.

## Keywords

| Keyword | Use it in |
|---|---|
| roadtax | Title |
| road tax, roadtax calculator | Keyword field, description |
| car maintenance, car service | Subtitle |
| fuel log | "log" in the subtitle, "fuel" in the keyword field |
| petrol malaysia | Title word, keyword field |
| harga minyak, harga petrol | Malay keyword field |
| servis kereta | Malay title and subtitle, Play short description |
| ev charging | "EV" in the title, "charging" in the keyword field |
| kereta, motor | Malay title, to say what Kete is |
| budi95 | Description only |
| renew roadtax | Leave out: Kete cannot renew it |
| saman | Leave out unless it gets built |

**The rival to watch is Bengkel Auto**, the closest Malaysian logbook in both stores. The rest of the top results are government apps, insurers who renew roadtax, and foreign fuel logs.

**Watch the intent behind "roadtax".** Many of these people want to renew, and Kete only tracks, works it out and reminds. Put a "Renew on MyJPJ" link on the road tax screen, or they may leave and rate the app badly.

## The listing text

The text is kept once, in the App Studio, which counts it and uploads it. Change it there:

| What | File | Limit |
|---|---|---|
| Name, subtitle, keywords, promotional text, Play short description | [`listingCopy.mjs`](../apps/app-studio/src/data/listingCopy.mjs) | 30, 30, 100, 170, 80 |
| Description and release note | [`appDescriptions.ts`](../apps/app-studio/src/data/appDescriptions.ts) | 4,000 and 500 |
| Which of our languages goes to which store language | [`storeLocales.mjs`](../apps/app-studio/src/data/storeLocales.mjs) | |

### App Store rules

- Separate keywords with commas and no spaces. Don't repeat a word from the name, subtitle or category: a test catches the first two.
- Words combine into phrases only inside one language. "roadtax" in English and "kalkulator" in Malay do not make a phrase, so each language needs its own whole ones.
- Leave out competitor names, JPJ and MyJPJ. Apple doesn't allow trademarked terms or popular app names packed into metadata.
- The description and promotional text don't affect ranking. Use the promotional text for news, such as a fuel price change: it can change without a new version.
- Nobody has shown that the words in screenshots or in the names of in-app purchases rank. Write them for the reader.
- **Category:** Utilities. Finance is a sensible second.

### Google Play rules

- Play has no keyword field, so the description matters more. Use each main phrase naturally and don't stuff it.
- The short description shows before "read more". Put what Kete does first, not where it is made.
- **Category:** Auto & Vehicles.

### Descriptions

- The first three lines show without a tap. They say what it is, what you get, that it is made for Malaysia, and that it is not a government app.
- On the App Store, a line under the terms link names Apple's standard licence. The studio adds it.
- Before each submission, open all four official links in the description. A dead one counts as a missing one.

Have a fluent speaker read the Malay and the Chinese before they go live.

## Screenshots

The first one to three can show in App Store search results, so they matter most. Apple allows up to 10. Make a set in each language, with one short line per image.

| # | Screen | English | Malay | Chinese |
|---|---|---|---|---|
| 1 | Home | Track your fuel efficiency | Pantau penggunaan minyak anda | 记录您的油耗 |
| 2 | No phone | What Kete keeps for you | Apa yang Kete simpan | Kete 帮您记录 |
| 3 | Care | Track service and parts | Pantau servis dan alat ganti | 记录保养和零件 |
| 4 | Logbook, fuel | See your km/L for every fill | Lihat km/L anda setiap kali isi | 每次打油的 km/L |
| 5 | Road tax and insurance | Roadtax and insurance countdown | Baki hari roadtax dan insurans | 路税和保险倒数 |
| 6 | Log a fill | Log a fill at the pump | Rekod isi minyak di pam | 在油站记录打油 |
| 7 | EV home | Charging cost for your EV | Kos cas untuk EV anda | 电动车充电费用 |
| 8 | Motorcycle home | For your motorcycle too | Untuk motosikal anda juga | 摩托车也能用 |
| 9 | One month | What each month costs | Kos setiap bulan | 每个月的费用 |

Fuel efficiency and service lead, because they are what a driver keeps a logbook for. The home is captured with BUDI95 off, so it shows the range left and the km/L: the quota is an estimate, and it must not look like the point of the app. On the iPhone the first three run together as one picture. The iPad and Duo sets leave out 2, which is drawn for a tall screen, and Play leaves out 9, because it takes eight. The captions are in [`src/scenes/locales`](../apps/app-studio/src/scenes/locales).

- Show the real app, with made-up plates and amounts.
- Don't put government logos or a picture of an official licence or road tax in any image.

## Ratings

- Ask after something goes well, such as the third saved fill or a finished service record. Never ask on first launch or after an error.
- Use the built-in Apple and Google review prompts, and never offer a reward for a review.
- Reply to every low rating, in the language it was written in.

## Website: kete.my

### Pages to build, in order

| Page | Real searches it answers | What makes it useful |
|---|---|---|
| Home | kete app, car maintenance app malaysia | What Kete does, plus store links |
| Roadtax calculator | kira roadtax motor, cara kira roadtax kereta, roadtax ev malaysia 2026 | Car, motorcycle and EV in one tool |
| Fuel price this week | harga minyak terkini, harga petrol hari ini | Updated every week without fail, with price history |
| Service schedule by model | jadual servis kereta myvi, bezza, axia, alza, proton saga, honda city | The maker's intervals and a typical cost for each visit |
| Fuel cost calculator | cara kira minyak kereta per km, cara kira penggunaan minyak kereta | RM per km and km per litre |
| EV charging cost | kos cas ev di rumah, ev charging malaysia price | Home and public charging side by side |
| Motorcycle oil change | tukar minyak hitam motor berapa km | Answer by model, such as Vario 150 |
| KL to Penang cost | tol kl ke penang berapa | Toll and fuel together |
| BUDI95 balance | budi95 baki, cara semak kuota budi95 | Clear steps that send people to the official portal |

**Start with the roadtax calculator.** It matches the app's main keyword and doesn't need weekly upkeep. Only launch the fuel price page once updates are automatic, because an old price is worse than no page.

### How to build them

- **Languages:** Malay at `/ms/`, English at `/en/` and Chinese at `/zh/`. Write each properly instead of machine-translating. Many of the searches above are in Malay.
- **hreflang:** each page links to itself and its other versions with `ms-MY`, `en-MY`, `zh-MY` and `x-default`.
- **Titles:** put the answer first, for example `Kira Roadtax Kereta, Motor & EV 2026 | Kete`.
- **Answer at the top:** give the number or tool first and the explanation below it.
- **Speed:** calculators should work on a slow phone. Render the content as HTML, not only with JavaScript.
- **Sources:** show the date and a link to the official source on every price, rate and quota.
- **Structured data:** use `SoftwareApplication` on the home page. Only add a rating when it's real and visible on the page.
- **Model pages:** publish one only when it has real figures for that model. Near-identical pages can hurt the whole site.
- **App links:** add an Apple Smart App Banner and a Google Play link to every page. Each tool should lead to its matching app screen.

## Staying out of trouble

- No JPJ, MyJPJ, BUDI95 or "official" in the app name, icon or developer name.
- Keep the "independent app" line in both store descriptions and inside the app.
- Never ask for a government portal login.
- Call the quota an estimate wherever Kete calculates it.
- Link the official source of every government figure, in both descriptions and in the app. Google's rejection notices name a missing source or disclaimer as the reason, and its [policy on government information](https://support.google.com/googleplay/android-developer/answer/17006354) asks for both.
- Recheck fuel prices, quotas and road tax rates before each release. They change.

## Store review

What a reviewer needs, and where it goes. Nothing here is in the repository's hands: each is filled in at the store. Sign-in codes and contact details never go in this file.

| Where | What to enter |
|---|---|
| Support URL (App Store) | `https://kete.my/en/contact/`, `https://kete.my/ms/contact/` for Malay |
| Privacy policy, both stores | `https://kete.my/privacy` |
| Account deletion URL (Play, Data safety) | `https://kete.my/delete-account` |
| Review sign-in, both stores | An address in `REVIEW_ACCOUNTS` and the `REVIEW_CODE`, set on `kete-api`. Sign in with it once and log a few fills, so the screens are not empty |
| Government apps declaration (Play) | Not a government app |
| Financial features (Play) | None. The loan screen is a calculator and offers no loan |
| Advertising ID (Play) | Not used |
| Age rating | No web browsing, chat or public content. A garage is shared by private invite only |
| Subscriptions and the lifetime purchase (App Store) | A review screenshot on each, and all of them submitted with the first version |

**Privacy answers.** App Store privacy and Play Data safety, all linked to the account and none used for tracking: name, email, account id, device id (for analytics), approximate location, photos, files (PDF papers), what the driver logs, purchases, app use, crashes and diagnostics. Data is encrypted in transit and can be deleted.

**Review notes, to paste:**

```text
Kete is a logbook for a Malaysian driver's vehicles. An account is needed because the logbook lives on our server: it syncs between phones and is shared with family.

Sign in: tap "Continue with email", enter the review address, then the review code. No email is sent.

Photo reading: the round scan button on the add screen. The photo is sent to our server and read by an AI model, as the privacy policy says. Everything can be typed instead.
Kete Pro: Settings, Kete Pro. Restore, terms and privacy are at the bottom.
Delete account: Settings, Account, Delete my account.

Kete is not a government app. It never asks for a government login. The BUDI95 figure is an estimate from what the driver logs, and sources are linked in Settings, About Kete.
Updates over the air carry JavaScript fixes only and never change what the app is for.
```

## Launch checklist

**Before launch**
- [ ] Get a fluent speaker to review the Malay copy, and another the Chinese.
- [ ] Publish the home page, privacy policy and roadtax calculator.
- [ ] Set up Google Search Console and submit the sitemap.

**At launch**
- [ ] Fill in English, Malay and Chinese on both stores.
- [ ] Test every link from the website to the stores.
- [ ] Note the starting rank for the keywords below.

**Every month**
- [ ] Record ranks in the Malaysian stores: `kete`, `roadtax`, `car maintenance`, `car service`, `petrol malaysia`, `servis kereta`, `roadtax calculator`, `harga minyak`, `fuel log`. In Singapore, `汽车保养`.
- [ ] Check store conversion and which searches bring people in (App Store Connect and Play Console).
- [ ] Check Search Console for pages on the second page of Google, and improve those first.
- [ ] Change one thing at a time, such as the subtitle or first screenshot, and give it a few weeks before judging.

## Sources

- [Apple: App Store search](https://developer.apple.com/app-store/search/)
- [Apple: product page](https://developer.apple.com/app-store/product-page/)
- [Apple: App Review Guidelines, 2.3.7](https://developer.apple.com/app-store/review/guidelines/)
- [Apple: languages by country](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/)
- [Google Play: metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842)
- [Google Play: misleading claims and government links](https://support.google.com/googleplay/android-developer/answer/9888077)
- [Google Play: government information](https://support.google.com/googleplay/android-developer/answer/17006354)
- [Google Play: store listing fields](https://support.google.com/googleplay/android-developer/answer/9859152)
- [Google Search: software app structured data](https://developers.google.com/search/docs/appearance/structured-data/software-app)
- [Google Search: language versions](https://developers.google.com/search/docs/specialty/international/localized-versions)
