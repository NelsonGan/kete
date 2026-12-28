# Highway data notes (checked 28 December 2026)

Files: `highways.json` (77 places, 129 nodes, 323 edges, 113 stops, 79 city tolls). Scripts: `/tmp/kete-research/highway-work/scripts/` (`build.py` graph, `finish.py` stops, tolls and JSON, `check.py` validation and the table below).

## How to use it

- **Weight the shortest path by time, not plain km.** Use `km / 100` for edges whose `highway` starts with `E` and `km / 65` for the rest, then report the sums of `km` and `tollSen`. Plain km gives the same route for most main trips, but not all: KL to Lumut then takes 216 km of mostly federal road at RM1.56 instead of 239 km at RM12.88, and KL to Melaka leaves at Simpang Ampat (RM10.50) instead of Ayer Keroh (RM12.87).
- `highway` is an E-number, an `FT` federal route, `state`, or `local` for the access road between a town and its toll plaza.
- Some `local` edges carry a small toll. It is part of the closed-system fare, not a separate plaza (see Method).
- `oneWay` is used only for the two Penang bridges: RM5.74 towards the island, free towards the mainland.
- `null` in a stop means not confirmed. `petrol: []` means the operator lists no station.
- On E8, Perasing to Ajil use the operator's north/south; the other E8 stops use east/west. North and east both mean away from Kuala Lumpur.

## Method

- **Closed systems (PLUS, LPT, WCE, Senai-Desaru, SKVE):** each interchange gets a position on the line and, where needed, a ramp charge, both derived from official entry-to-exit fares. Edge toll = difference in position. The ramp charge sits on the access edge.
- **Second Link:** Senai Utara to Tanjung Kupang includes Lima Kedai (3.19) and Tanjung Kupang (6.14).
- **Distances:** highway edges come from OSRM route geometry; town roads and access roads from OSRM distance tables, not hand-measured.
- **Discounts:** fares are normal rates. The 50% Christmas discount ran 23-24 December only. The next one announced is 4-5 February 2027.

## Fare checks

"Official" is the operator's own figure, except Senai-Desaru, which is a third-party copy of the operator's chart. Many of these fares were also used to build the graph, so an exact match shows the model reproduces them; it is not independent proof of the fare. Differences are in sen.

| From               | To                  | Official RM | Graph RM | Diff | Source       |
| ------------------ | ------------------- | ----------- | -------- | ---- | ------------ |
| jalan-duta         | juru                | 35.51       | 35.51    | +0   | PLUS API     |
| sungai-besi        | skudai              | 33.21       | 33.21    | +0   | PLUS API     |
| jalan-duta         | ipoh-selatan        | 21.73       | 21.73    | +0   | PLUS API     |
| sungai-besi        | ayer-keroh          | 12.87       | 12.87    | +0   | PLUS API     |
| juru               | jitra               | 11.97       | 11.97    | +0   | PLUS API     |
| sungai-besi        | juru                | 44.20       | 44.29    | +9   | PLUS API     |
| jalan-duta         | tapah-ic            | 15.91       | 15.91    | +0   | PLUS API     |
| jalan-duta         | kuala-kangsar-ic    | 24.60       | 24.60    | +0   | PLUS API     |
| jalan-duta         | taiping-utara       | 28.78       | 28.78    | +0   | PLUS API     |
| jalan-duta         | alor-setar-utara    | 45.51       | 45.51    | +0   | PLUS API     |
| jalan-duta         | tanjung-malim-ic    | 7.79        | 7.78     | -1   | PLUS API     |
| jalan-duta         | sungai-petani-utara | 39.20       | 39.20    | +0   | PLUS API     |
| jalan-duta         | jitra               | 47.48       | 47.48    | +0   | PLUS API     |
| ipoh-utara         | juru                | 13.78       | 13.78    | +0   | PLUS API     |
| ipoh-selatan       | tapah-ic            | 5.90        | 5.90     | +0   | PLUS API     |
| sungai-besi        | seremban-ic         | 5.25        | 5.25     | +0   | PLUS API     |
| sungai-besi        | pagoh               | 18.94       | 18.94    | +0   | PLUS API     |
| sungai-besi        | yong-peng-utara     | 23.70       | 23.70    | +0   | PLUS API     |
| sungai-besi        | ayer-hitam          | 25.91       | 25.91    | +0   | PLUS API     |
| sungai-besi        | tangkak             | 15.83       | 15.83    | +0   | PLUS API     |
| sungai-besi        | simpang-ampat       | 10.50       | 10.50    | +0   | PLUS API     |
| ayer-keroh         | skudai              | 20.34       | 20.34    | +0   | PLUS API     |
| seremban-ic        | ayer-keroh          | 7.63        | 7.62     | -1   | PLUS API     |
| seremban-ic        | skudai              | 27.96       | 27.96    | +0   | PLUS API     |
| ayer-keroh         | pagoh               | 6.07        | 6.07     | +0   | PLUS API     |
| jalan-duta         | skudai              | 38.54       | 38.63    | +9   | PLUS API     |
| jalan-duta         | ayer-keroh          | 18.29       | 18.29    | +0   | PLUS API     |
| juru               | skudai              | 71.91       | 72.10    | +19  | PLUS API     |
| klia-ic            | juru                | 40.75       | 40.93    | +18  | PLUS API     |
| klia-ic            | ayer-keroh          | 13.04       | 13.13    | +9   | PLUS API     |
| putrajaya-ic       | ipoh-selatan        | 25.75       | 25.84    | +9   | PLUS API     |
| sungai-besi        | tapah-ic            | 24.68       | 24.69    | +1   | PLUS API     |
| sungai-besi        | lukut               | 8.93        | 8.93     | +0   | PLUS API     |
| skudai             | tanjung-kupang      | 9.99        | 9.98     | -1   | PLUS API     |
| sungai-besi        | tanjung-kupang      | 42.21       | 42.21    | +0   | PLUS API     |
| juru               | lunas               | 2.62        | 2.62     | +0   | PLUS API     |
| jalan-duta         | lunas               | 38.13       | 38.13    | +0   | PLUS API     |
| jalan-duta         | bandar-cassia       | 34.96       | 34.96    | +0   | PLUS API     |
| karak              | temerloh-ic         | 6.00        | 6.00     | +0   | LPT operator |
| karak              | kuantan-ic          | 19.60       | 19.60    | +0   | LPT operator |
| karak              | kuala-terengganu-ic | 39.24       | 39.24    | +0   | LPT operator |
| karak              | dungun-ic           | 30.87       | 30.87    | +0   | LPT operator |
| temerloh-ic        | kuantan-ic          | 13.90       | 13.80    | -10  | LPT operator |
| kuantan-ic         | kuala-terengganu-ic | 19.84       | 19.84    | +0   | LPT operator |
| gambang            | kuala-terengganu-ic | 22.54       | 22.54    | +0   | LPT operator |
| cukai              | kuala-terengganu-ic | 14.68       | 14.92    | +24  | LPT operator |
| sde-senai          | sde-penawar         | 13.50       | 13.50    | +0   | SDE          |
| sde-ulu-tiram      | sde-penawar         | 9.90        | 9.90     | +0   | SDE          |
| sde-ulu-tiram      | sde-cahaya-baru     | 5.60        | 5.60     | +0   | SDE          |
| wce-lekir          | wce-taiping-selatan | 13.12       | 13.12    | +0   | WCE          |
| wce-sitiawan       | wce-taiping-selatan | 12.95       | 12.96    | +1   | WCE          |
| wce-sitiawan-utara | wce-taiping-selatan | 11.44       | 11.44    | +0   | WCE          |
| wce-sitiawan       | wce-beruas          | 7.30        | 7.74     | +44  | WCE          |
| wce-banting        | wce-sae             | 3.53        | 3.53     | +0   | WCE          |
| wce-banting        | skve-ayer-hitam     | 6.26        | 6.26     | +0   | SKVE         |
| skve-ayer-hitam    | skve-pulau-indah    | 8.10        | 8.11     | +1   | SKVE         |

54 of 56 are within 20 sen. Worst: Sitiawan to Beruas on the WCE (+44). Short WCE and SKVE hops can be off by about 40 to 60 sen, because those fares are not additive (SKVE Teluk Panglima Garang to Pulau Indah is RM3.60 here, RM4.20 officially).

Juru to Bukit Kayu Hitam: the PLUS API returns nothing for Bukit Kayu Hitam. The last toll is Jitra, so Juru to Jitra (RM11.97) is the full toll.

Sources: PLUS API `plusapp-api-prod1.azurewebsites.net/api/tolls/GetTollFare/{from}/{to}/1` (used by the calculator on plus.com.my); LPT from afaprime.com, with Karak to Kuala Terengganu confirmed on lpt2.com.my; WCE from wce.com.my/toll-rates; SKVE from skve.com.my/toll-rates; Senai-Desaru from klia2.info.

## Other checks

- `check.py`: JSON parses, every edge endpoint exists, ids are unique, the Peninsular graph is connected, all Borneo towns reach each other.
- Town-to-town km against OSRM's fastest route (2,003 pairs over 40 km): 90% within 10% by km, 80% by time. Some OSRM far-north to Kelantan routes look as if they cross Thailand, so those gaps are not necessarily errors here.
- Rest stops on E1, E2 and E8 were projected on the road to test KM marker and side.

## City tolls

- Main source: LAPAN Nav's list, which says it was compared with the LLM calculator on 8 December 2026. LLM's own calculator was not reachable. Many fares were also compared with Wikipedia's per-highway tables; I found no figure there to confirm LDP, SPRINT, DUKE or SILK.
- Butterworth Outer Ring Road was confirmed on the operator's site.
- NNKSB (Bukit Raja, Kapar) comes only from Wikipedia. Treat it as unconfirmed.
- EKVE is distance-based, so entries are entry-exit pairs. Section 2 (Ampang to Ukay Perdana) is toll-free until 23 January 2027; the RM1.16 is for ramps and still applies. The two Ukay Perdana fares may change after that.
- Left out: Senai-Desaru "Bestari Perdana" RM1.85 (no location found). The Johor Bahru Eastern Dispersal Link has no toll.

## Uncertain or missing

- **WCE:** Sections 3, 4 and 7 are still closed (WCE status, 30 November 2026), so the graph has a gap between SAE and Bukit Raja and between Assam Jawa and Hutan Melintang. Teluk Intan, Ayer Tawar and Sungai Wangi R&Rs were not confirmed open and are left out. No petrol station was found open on the WCE.
- **LPT1:** one article says the schedule was amended on 4 September 2026. I could not find the order. The operator's calculator still gives RM19.60 Karak to Kuantan. The Pelabuhan Kuantan interchange exists but is not a node.
- **LEKAS:** RM5.50 (Kajang Selatan to Setul) plus RM2.30 (Ampangan) come from a third party. Intermediate plazas are not included.
- **KM markers estimated from geometry:** E8 from Gombak to Kuantan except Genting Sempah (about 1.5 km either way), all WCE stops, and Bukit Kobah, Sungai Besi, Skudai, Rawang southbound and Ipoh Selatan.
- **Corrections to the PLUS list:** Sungai Muda is listed southbound but lies on the northbound side. Bukit Kobah is listed at KM 116, but its position gives about KM 65. PLUS's KM 450.8 for the Sungai Buloh lay-by is kept, though the map suggests about 453.6. PLUS also lists an Ayer Keroh OBR northbound at KM 201, which matches nothing on the map, so the bridge is one entry (KM 210, both directions).
- **Facilities:** lay-bys at Bentong, Lanchang, Maran and Kuantan have no confirmed facilities. EV chargers are true only where a source lists one.
- **Central Spine Road:** the newest section (Lipis, 11.7 km, November 2026) may not be in the OSRM distances yet.
- **East coast road FT3** (Kuantan, Kemaman, Dungun, Kuala Terengganu) is left out because it would beat the expressway on plain km. As a result Dungun to Kuala Terengganu shows 117 km by expressway instead of about 74 km by the coast.
- **Borneo:** Limbang and Lawas routes pass through Brunei, so they need passports.
- **Motorcycles:** the brief says they pay nothing. LAPAN Nav lists motorcycle tolls on KL-Karak, LPT, Butterworth Outer Ring Road, Butterworth-Kulim and the Johor Causeway; Wikipedia says KL-Karak and the Ring Road are free. Check before telling riders it is free everywhere.

OpenStreetMap data (stop, plaza and interchange coordinates, distances) is under the ODbL, so the app needs the credit "© OpenStreetMap contributors".
