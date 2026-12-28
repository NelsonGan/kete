# Notes for rules.json

Checked 28 December 2026. Every source URL and date is in `sources` in rules.json.
**Read** means I opened the text. **Extract** means I only saw a search engine's summary of the page.

## Verified against official documents (read)

| Topic                                             | Document                                                                                                                                                                                                                                        | Date                           |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Road tax by cc: cars, motorcycles, islands        | [JPJ LKM guideline](https://www.jpj.gov.my/wp-content/uploads/2026/07/Lampiran-A-Garis_Panduan_Pengiraan_LKM_Bajet_20092-2.pdf)                                                                                                                 | 2009 rules, uploaded July 2026 |
| EV road tax                                       | [JPJ circular 01/2026, attachment](https://www.jpj.gov.my/wp-content/uploads/2026/07/Lampiran-B-01.04.2026-Garis-Panduan-Kadar-LKM-Bagi-Kenderaan-Motor-Elektrik-ZEVs.pdf)                                                                      | 1 Apr 2026                     |
| Compounds                                         | [JPJ offence list 2026](https://www.jpj.gov.my/wp-content/uploads/2026/01/SENARAI-KESALAHAN-TINDAKAN-PENGUATKUASAAN-JPJ-2026.pdf)                                                                                                               | Jan 2026                       |
| Court penalties, s.23(1) and s.90(2)              | [Act 333](https://www.apad.gov.my/index.php/en/source-of-information/akta/668-act-333-road-transport-act-1987/file)                                                                                                                             | as at 15 Oct 2023              |
| Renewal window, 6/12 months, late licence renewal | [JPJ MyJPJ FAQ](https://www.jpj.gov.my/wp-content/uploads/2024/12/FAQ-Pembaharuan-eLKM-eLMM-Melalui-MyJPJ_kemaskini-02.01.2024.pdf)                                                                                                             | 2 Jan 2024                     |
| Licence fees, 1-10 years                          | [JPJ CDL page](https://www.jpj.gov.my/pembaharuan-lesen-memandu-kompeten-cdl/)                                                                                                                                                                  | updated 7 Aug 2025             |
| BUDI rules, shared quota, RM250 cap, reset day    | [MOF FAQ](https://www.budimadani.gov.my/assets/pdfs/20260630_BM_SoalanLazim_Final.pdf)                                                                                                                                                          | 30 Jun 2026                    |
| Quota back to 300 litres                          | [MOF / Bernama](https://www.mof.gov.my/portal/en/news/press-citations/budi95-quota-restored-to-300-litres-a-month)                                                                                                                              | 30 Aug 2026                    |
| Diesel price RM2.10, who qualifies                | [MOF / Bernama](https://www.mof.gov.my/portal/en/news/press-citations/budi-diesel-starts-tomorrow-700-000-vehicle-owners-to-pay-rm2-10-a-litre)                                                                                                 | 30 Jun 2026                    |
| Hire purchase                                     | [BNM guide](https://www.bnm.gov.my/documents/20124/40668/HP+Consumer+Guide_EN_2026.pdf), [ABM statement](https://www.abm.org.my/press-releases/banks-in-malaysia-introduce-changes-to-hire-purchase-financing-with-early-settlement-discounts/) | 2026; 16 Mar 2026              |
| ToU hours and holidays; AFA change                | [myTNB tariff](https://www.mytnb.com.my/tariff/index.html), [myTNB notice](https://www.mytnb.com.my/announcements/entry/enhanced-afa-mechanism)                                                                                                 | undated; 24 Dec 2026           |

The cc tables, EV bands and BUDI figures also match at least one news or guide page.

## Conflicts and how I resolved them

- **Motorcycle 251-500cc, Peninsula:** JPJ prints RM180. Some sites say RM100. Used JPJ.
- **Sabah/Sarawak non-saloon above 1,600cc:** one calculator site differs. Used JPJ.
- **EV per-model lists:** several are wrong (for example e.MAS 7 at RM200). JPJ's table gives RM180 at 160 kW. The minister's 2024 note also gave RM100 at exactly 110 kW; the 2026 circular says RM80. Used the circular.
- **Electric motorcycles:** most sites print RM9-RM42. The circular then takes 50% off above 7.5 kW. Both versions are in the file.
- **Insurance penalty:** some insurers' blogs say RM2,000. The Act says RM1,000, three months' jail, or both. The Act text is dated 2023, so a later amendment is possible.
- **Non-citizen licence fee:** JPJ's Malay page says RM120, its older English page RM60. Used RM120.
- **BUDI95 e-hailing lower tier:** 1,500 km in the MOF FAQ (June 2026); 2,000 km on Grab's page dated 1 September 2026 (extract). Used 2,000 and flagged it.
- **Diesel price:** RM2.15 was the early-access and old East Malaysia price, and is still the commercial SKDS price. Individuals pay RM2.10.
- **Hire purchase "banned from 1 June 2026":** only partly true. Banks may still write flat-rate loans until 31 March 2027.
- **JustGO on the Penang Bridge:** one December guide says not covered; another gives 23 September 2026 as the start. Used the dated one.
- **Tesla for other cars:** RM1.80 is out of date; RM1.26-RM1.55 since November 2026 (extract).

## Calculated here, not published

- EV motorcycle payable amounts (half of the base rate).
- Flat equivalents of bank EIRs and the flat-to-EIR table. The method reproduces BNM's example.
- Off-peak home EV rate: 24.43 + 4.55 + 12.85 = **41.83 sen/kWh**. For a home above 800 kWh in December 2026, about 49.94 sen with AFA, service tax and KWTBB. The EEI rebate is not included.

## Weaker evidence

- **TNB rates in sen:** paultan.org and several guides agree, all citing TNB's schedule. I did not see the schedule itself.
- **EEI bands:** two guides agree.
- **Sarawak bands:** extract only; the official PDF returned 404 when I opened it.
- **Sabah bands:** one site citing SESB's booklet.
- **Motor tariff table:** a school textbook citing the 2015 tariff, and an agency page for the Peninsula.
- **Private car NCD:** PIAM's scale as quoted by an insurance agent. Motorcycle NCD is from a QBE policy wording (read).
- **Bank rates:** two comparison sites, not the banks' own pages. They disagree on Maybank and Public Bank, so those are left out.
- **EV charging:** reported site prices, not operator rate cards.
- **Toll classes, Second Link for motorcycles, open-payment list:** guides, no LLM page.
- **MyEG suspension:** last confirmed 30 November 2026.

## Could not confirm (null in the file)

- Whether D + B2 costs RM50 or RM30 a year.
- Whether a licence expired under three years still counts for BUDI95.
- Exactly how long an unused NCD lasts.
- SonicBoom prices.
- TNB household threshold and AFA for January 2027 (not yet announced).
- The older rate for diesel 4x4s in Sabah.
- A fixed time for the Wednesday fuel announcement.
- An MLFF start date.
- A live JPJ web page for road tax rates; the file links JPJ's two PDFs instead.

## Access notes

paultan.org and soyacincau.com block automated downloads. paultan.org pages were read through a fetch tool that summarises; soyacincau.com only as search extracts.
