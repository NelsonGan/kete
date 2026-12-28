# Malaysian car catalogue: method and caveats

`cars.json` holds 249 entries (28 December 2026), most common first. 123 are high confidence, 120 medium, 6 low.

## Read this first: road tax class is an inference

`roadTaxClass` comes from the `type` column of JPJ's registration data on data.gov.my, over each entry's sale years: `motokar` became "saloon"; `jip`, `motokar_pelbagai_utiliti`, `window_van` and `pick_up` became "nonSaloon". Two things to know:

- JPJ's rate guideline has two private tables, "Motokar Saloon" and "other than Motokar Saloon". No document found says outright that body type `motokar` means the saloon table for crossovers.
- Published price lists disagree. For the Mazda CX-30 2.0, one says RM379 (saloon) and three say RM439.20 (non-saloon). For the HR-V 1.8 they are split. CarBase treats all SUVs as non-saloon.

**Let the driver change the class.** Entries that look like SUVs or MPVs but are registered as motokar: Honda HR-V up to mid 2025, WR-V, Mazda CX-3 and CX-30, Hyundai Matrix, Toyota Harrier 2003-2013, Tesla Model Y, Perodua QV-E, Hyundai Kona Electric.

- HR-V changed from `motokar` to `jip` in July 2025, so it has separate entries before and after.
- Mixed registrations, majority used: Harrier 2003-2013, BYD M6, Mercedes EQE, smart #1 and #3 (not told apart by JPJ), Hyundai Atos and Matrix. In the extended file: Mercedes GLC X253 and the first Honda Jazz.
- EV road tax since 1 January 2026 depends on motor kW only, so class does not matter for EVs (secondary sources citing a JPJ circular).

## Sources

- **JPJ registrations**, data.gov.my, 2000 to 30 November 2026, 16.2 million rows: years sold, popularity, class.
- **CarBase.my** (about 1,900 variant pages): main source from about 2013 on.
- **Perodua owner's manuals and brochures**: tank sizes for every Perodua except the Alza 2 (paultan, CarBase) and the EV.
- **auto-data.net**: older cars. It is a global database, so some figures may be for another market.
- Also zigwheels.my, paultan.org, Toyota, Honda and Proton e.MAS sites, and used-car listings.

wapcar.my and carlist.my refused direct requests; listing figures were read through search results. So were most other non-CarBase, non-auto-data pages. Proton's brochure links redirect to its home page, so petrol Protons have no maker document behind them.

## Confidence

- **high**: a maker's document, or two sources agreeing on tank and engine size (for EVs, on battery and range).
- **medium**: one source, or a second that is weak or disagrees slightly.
- **low**: sources conflict, or a figure is missing or thinly supported.

Two sites can share one database, so "two sources" is not always independent.

Of 96 entries with popularity 4 or 5, 75 are high, 20 medium and 1 low.

- Low: Saga Iswara / LMST 1.3 (sources say 45 L and 40 L; 45 used).
- Medium: Wira 1.5, Waja (both 1.6 engines), Saga 1.6, first Perdana, X70 1.5 (2022-2026), Vios 2007, Avanza 2004 and 2006, Innova 2005, Estima 2006, Wish 2009, Alphard 2015, Sentra N16, Serena 2018, Navara 2015, Ranger 2.2, BR-V, Naza Citra, Swift 2005.

## Conflicts settled

| Car              | Used                    | Rejected                              |
| ---------------- | ----------------------- | ------------------------------------- |
| Vios Hybrid tank | 36 L (Toyota Malaysia)  | 40 L (CarBase)                        |
| Axia 2023 tank   | 36 L (manual, brochure) | 33 L (zigwheels; fits the older body) |
| Jaecoo J7 tank   | 51 L 2WD, 57 L AWD      | one figure for both                   |
| Tiggo 7 Pro tank | 57 L                    | 51 L (Pakistan car, other engine)     |
| Ativa engine     | 998 cc (brochure)       | 996 cc (CarBase)                      |
| Satria Neo tank  | 50 L, medium            | 45 L (UK sources)                     |

## Gaps and judgement calls

- **Null tank**: Toyota Unser, Honda Accord 2008 2.0.
- **Other low entries**: Saga Iswara 1.5, Naza Forte 1.6, Proton Arena.
- **Axia E**: sold after 2023 on the old body with a 33 L tank; the 2023 entry says 36 L.
- **Body style**: one entry covers sedan and hatchback where the engine and tank match (for example Mazda 3, Wira and Aeroback).
- **e.MAS 7 PHEV engine**: 1,499 cc is from Wikipedia's page on the Geely it is based on.
- **popularity**: a formula on registrations since 2000 (100,000+ is 5; 28,000+ 4; 8,000+ 3; 2,000+ 2), one lower if sales ended before 2010. The split between engines of one model is my estimate; JPJ does not record engine size.
- **grade**: my judgement, not sourced. 97 for BMW, Mercedes and Audi; 95 for other petrol cars.
- **serviceKm / serviceMonths**: confirmed for Proton and e.MAS (booklets), Mazda, Chery and Jaecoo (press). Perodua rests on blogs. For Honda and Toyota only 10,000 km was found; the 6 months is my assumption. Atto 3 rests on one third-party site. Omoda C9 is assumed the same as Jaecoo. Null elsewhere.
- **kmPerL**: maker's claim, mixed test cycles. Null for constant-speed (90 km/h) and plug-in figures.
- **motorKw**: my conversion from published hp, matched to the usual rated kW; it can be a few kW out near a tax band edge.
- **rangeCycle**: often my reading of which cycle the figure matches, as CarBase rarely labels it. Null for ten EVs where unclear.
- EV entries cover one or two popular versions, not every battery.

## Left out

91 less common entries, built the same way, are in `/tmp/kete-research/cars-work/cars-extended.json` (for example Mitsubishi ASX, Kia Cerato, VW Polo, Honda Jazz 2008, Peugeot 408, Lexus RX). No entries at all for Land Rover, Renault, Chevrolet, Ssangyong, Neta, Aion, Dongfeng, Maxus or Foton, nor for the Proton Tiara. Proton 1.3 Gen-2, Wira 1.8, Satria GTi and Waja 1.8 are missing too.
