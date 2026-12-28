# Motorcycles and service data: method, sources, limits

Researched 28 December 2026. Files: `motorcycles.json` (130 entries: 113 petrol, 17 electric) and `service.json` (39 items, 34 schedules, `inspectionLife`).

## Motorcycles

**Sources, best first**

1. Maker pages and manuals: Boon Siew Honda, Hong Leong Yamaha (Y15ZR page; archived Y15ZR and NMAX manuals), Modenas, Kawasaki Malaysia, SYM manuals from MForce.
2. Zigwheels Malaysia spec pages. Where both existed, the maker figure was used: BeAT 4.2 L (Zigwheels 4.0), Dash 125 4.0 L (4.3), Wave Alpha 2025 4.0 L (3.7).
3. paultan.org, iMotor, MotoMalaysia, Wikipedia, dealer pages.

**Popularity is an estimate.** The official JPJ motorcycle file (data.gov.my, to 30 Nov 2026) has the maker but no model. Real maker counts, petrol, 2023 to Nov 2026: Yamaha 1,404,037; Honda 630,553; Modenas 143,601; SM Sport 91,149; Aveta 90,559; WMoto 51,440; QJ Motor 49,294; SYM (Sanyang) 41,539. The split between models is judgement.

**Confidence**

- `high` (38): cc and tank from a maker page or manual, or from more than one source.
- `medium` (83): mostly one third-party page.
- `low` (9): a key value is missing or the source is weak.
- It rates cc and tank only. **Sale years were mostly not verified** and can be off by a year or two, more for older models.

**Fields to treat with care**

- `grade` is "95" for every petrol model. It was not checked per model.
- `kmPerL` is mostly a maker or listing claim. Real use is usually lower. Null for 86 models.
- `oilL` is the drain-and-refill amount where known, not the dry fill. Two exceptions may be total fill: the Aveta Ranger Max and the Ego models. Null for 75 models.
- `oilKm` is the maker's interval. Honda says 6,000 km, while Malaysian workshops usually say 2,000 to 3,000 km. Null means use the 3,000 km default.
- `batteryKwh` is often volts x amp-hours. `rangeKm` is a claim, often at 25 km/h. The MEV-1 Pro range may be for two batteries.
- `drive` is null for hub-motor electric models and where not confirmed.

**Popularity 4 or 5 but not fully verified**

- Honda EX5 Dream 100: no good tank figure, left null.
- Modenas Kriss 110 carburettor: tank from Wikipedia; cc from general knowledge.
- One source or an inferred match: LC135 V1 to V7, Y16ZR, EZ115, Ego Avantiz, NVX, Wave Alpha 2017, RS-X 2021 (uses the Winner's figures).

**Conflicts**

- Wave 125i tank: 5.4 L (Boon Siew Honda), not 4 L (Wikipedia).
- LC135 tank: 4.0 L before the 2022 Fi and 4.6 L after. Wikipedia gives 4.6 L for all.

**Left out**

- Honda and Yamaha electric models: JPJ shows no electric Honda, and 2 electric Yamahas in total.
- Vmoto, TailG, Blacknight, Tromox: registered, but no usable Malaysian specs found.
- Tayo, Moda, Voge, Dayang, Demak: sizeable makers, not covered.

## Service items

- Defaults prefer a maker interval sold in Malaysia. The notes say when a number is only common practice or a planning estimate.
- Prices are guides. Maker centre lists (Perodua, Honda, Toyota, Nissan) are solid; workshop ranges come mostly from price blogs. **Several ranges are parts only**, and each note says so.
- Motorcycle tyre, chain and battery prices are one chain's "from" prices, from small to big bikes.
- Ten items have no price: tyre rotation, timing chain, DPF, AdBlue, hybrid battery filter, EV gear oil, EV coolant, chain lube, chain adjustment, valve clearance.
- `perType.motorcycle` covers all motorcycles. The app must filter chain items, belt items and coolant by `drive` and cooling type. The catalogue has no cooling field.
- `inspectionLife` entries with a null source are general knowledge.

## Schedules

- **Perodua**: Peninsular list prices, read from an authorised dealer's copy (perodua.com, not perodua.com.my). PanduKereta checked the same figures on Perodua's site on 27 November 2026. All seven variants add up to the published totals. Items are verified for the Myvi and Axia only; Bezza is partly known; Alza and Ativa show just oil and filter. No Aruz, Traz or QV-E milestones.
- **Proton**: 2026 S70 and X70 booklets. The e.MAS prices came from a search copy because the page blocks access.
- **Honda, Toyota, Nissan**: read from the makers' 2026 price PDFs. Nissan is the N17 Almera; the Turbo's 7,000 km interval is from 2020.
- **Toyota conflict**: the booklet says 10,000 km, but the Vios price list also has basic oil visits every 5,000 km between.
- **Mazda conflict**: Bermaz services at 10,000 km; the Mazda6 manual says oil every 5,000 km for Malaysia.
- **Mitsubishi**: 2020 prices from a news site.
- **BYD**: New Zealand schedule. No Malaysian one was found.
- **Tesla**: cabin filter is 12 months on the Malaysian page and 2 years in the manual.
- **Honda motorcycles**: from the BeAT and Wave Alpha charts. Newer PDFs hide the symbols, so other models are assumed to match.
- **Yamaha motorcycles**: Y15ZR and first-generation NMAX manuals. Other models are assumed to match the Y15ZR.
- **Modenas**: no published interval found. The NS200 figure is Bajaj's.
- **SYM**: Sport Rider 125i says oil every 1,000 km and the VF3i 185 every 3,000 km.

`items: null` on a milestone means unknown. An empty `milestones` list means only the interval is known.

## Checks

Both files parse; ids are unique; enums, ranges, price order and item references pass. Of the source links, 14 did not open for a script: 10 refused access (403) and 4 failed to connect. Those facts came from search results, not the page itself.
