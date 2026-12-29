"""Which car each maker's sheet is for, in the names of our catalogue.

Kilometres, parts and prices are never typed here: they are read from the sheet.
The years only decide which sheet is offered first, and come from the sheet where
it prints them, or from when that model code was sold.
"""
import re

CODES = {  # Toyota model code: model, from, to
    'GGH20': ('Alphard', 2008, 2014), 'ANH20': ('Alphard', 2008, 2014),
    'GGH30': ('Alphard', 2015, 2022), 'TAHA40': ('Alphard', 2023, None),
    'F654': ('Avanza', 2015, 2021), 'F653': ('Avanza', 2015, 2021),
    'F652': ('Avanza', 2011, 2015), 'F651': ('Avanza', 2011, 2015),
    'F601': ('Avanza', 2004, 2011),
    'AXVH80': ('Camry', 2024, None), 'AVV50': ('Camry', 2015, 2018),
    'AXVA80': ('Camry', 2024, None), 'AXVA70': ('Camry', 2022, 2023),
    'ASV70': ('Camry', 2018, 2021), 'ASV71': ('Camry', 2018, 2021),
    'ASV50': ('Camry', 2012, 2018), 'ASV51': ('Camry', 2015, 2018),
    'ACV51': ('Camry', 2012, 2014), 'ACV40': ('Camry', 2006, 2011),
    'ACV30': ('Camry', 2002, 2006), 'SXV20': ('Camry', 1998, 2001),
    'ZGX11': ('C-HR', 2018, 2023),
    'ZRE211': ('Corolla Altis', 2019, None), 'ZRE141': ('Corolla Altis', 2010, 2018),
    'ZZE141': ('Corolla Altis', 2008, 2010), 'ZZE121': ('Corolla Altis', 2001, 2007),
    'ZVG10': ('Corolla Cross', 2022, None), 'ZSG10': ('Corolla Cross', 2021, None),
    'TGN51': ('Fortuner', 2005, 2015), 'TGN156': ('Fortuner', 2016, None),
    'GUN155': ('Fortuner', 2016, None), 'GUN165R': ('Fortuner', 2016, None),
    'KUN50': ('Fortuner', 2005, 2015), 'GUN156': ('Fortuner', 2021, None),
    'DB42': ('Supra', 2019, None), 'DB06': ('Supra', 2019, None),
    'MXUA80': ('Harrier', 2021, None), 'ASU60': ('Harrier', 2018, 2020),
    'TRH203': ('Hiace', 2005, None), 'KDH200': ('Hiace', 2005, None),
    'KDH201': ('Hiace', 2005, None), 'LH172': ('Hiace', 1990, 2004),
    'LH112': ('Hiace', 1990, 2004), 'GDH32': ('Hiace', 2019, None),
    'GUN125': ('Hilux', 2016, None), 'GUN135': ('Hilux', 2016, None),
    'KUN26': ('Hilux', 2005, 2015), 'KUN25': ('Hilux', 2005, 2015),
    'KDN190': ('Hilux', 2001, 2004), 'KDN165': ('Hilux', 2001, 2004),
    'MAGH10': ('Innova Zenix', 2023, None), 'MAGA10': ('Innova Zenix', 2023, None),
    'TGN140': ('Innova', 2016, 2023), 'TGN40': ('Innova', 2005, 2015),
    'ZVW30': ('Prius', 2009, 2016),
    'F850': ('Rush', 2018, 2024), 'F700': ('Rush', 2008, 2017),
    'NSP170': ('Sienta', 2016, 2019), 'SZ181C': ('Urban Cruiser', 2026, None),
    'AGH30': ('Vellfire', 2015, 2022), 'AGH40': ('Vellfire', 2023, None),
    'W151E': ('Veloz', 2022, None), 'NYC100': ('Vios', 2026, None),
    'NGC102': ('Vios', 2023, None), 'NCP150': ('Vios', 2013, 2018),
    'NCP93': ('Vios', 2007, 2013), 'NCP42': ('Vios', 2003, 2007),
    'NSP151': ('Vios', 2019, 2022), 'ANE11': ('Wish', 2003, 2009),
    'NYC200': ('Yaris Cross', 2026, None), 'NCP91': ('Yaris', 2006, 2013),
}

PERODUA = {  # their picker: model, variant, from, to, cc
    'ATIVA': ('Ativa', '', 2021, None, 998),
    'NEW ALZA (CVT) 1500cc': ('Alza', '1.5 CVT', 2022, None, 1496),
    'ALZA': ('Alza', '1.5', 2009, 2021, 1495),
    'AXIA': ('Axia', '1.0', 2014, 2022, 998),
    'NEW AXIA (CVT)': ('Axia', '1.0 CVT', 2023, None, 998),
    'AXIA E': ('Axia', 'E', 2023, None, 998),
    'MYVI (CVT) 1300cc': ('Myvi', '1.3 CVT', 2022, None, 1329),
    'MYVI (CVT) 1500cc': ('Myvi', '1.5 CVT', 2022, None, 1496),
    'MYVI 1300cc': ('Myvi', '1.3', 2017, 2021, 1329),
    'MYVI 1500cc': ('Myvi', '1.5', 2017, 2021, 1496),
    'BEZZA 1000cc': ('Bezza', '1.0', 2016, None, 998),
    'BEZZA 1300cc': ('Bezza', '1.3', 2016, None, 1329),
    'ARUZ 1500cc': ('Aruz', '1.5', 2019, None, 1496),
    'TRAZ (CVT) 1500cc': ('Traz', '1.5 CVT', 2026, None, 1496),
}

PROTON = {  # their picker, model and variant: model, variant, from, to, cc
    ('ALL-NEW SAGA', '4AT'): ('Saga', '1.5 4AT', 2025, None, 1499),
    ('ALL-NEW SAGA', 'CVT'): ('Saga', '1.5 CVT', 2025, None, 1499),
    ('SAGA', 'SAGA AT'): ('Saga', '1.3 AT', 2019, 2025, 1332),
    ('SAGA', 'SAGA CVT'): ('Saga', '1.3 CVT', 2011, 2019, 1332),
    ('SAGA', 'SAGA MT'): ('Saga', '1.3 MT', 2011, 2025, 1332),
    ('Persona', 'PERSONA CVT'): ('Persona', 'CVT', 2016, None, 1597),
    ('Persona', 'PERSONA MT'): ('Persona', 'MT', 2016, None, 1597),
    ('Iriz', 'IRIZ CVT'): ('Iriz', 'CVT', 2014, None, None),
    ('Iriz', 'IRIZ MT'): ('Iriz', 'MT', 2014, None, None),
    ('EXORA', 'EXORA CVT'): ('Exora', 'CVT', 2009, 2023, 1561),
    ('EXORA', 'EXORA MT'): ('Exora', 'MT', 2009, 2023, 1597),
    ('ERTIGA', 'ERTIGA AT'): ('Ertiga', 'AT', 2016, 2019, None),
    ('ERTIGA', 'ERTIGA MT'): ('Ertiga', 'MT', 2016, 2019, None),
    ('PERDANA', 'PERDANA 2.4'): ('Perdana', '2.4', 2016, 2020, 2354),
    ('PERDANA', 'PERDANA 2.0'): ('Perdana', '2.0', 2016, 2020, 1997),
    ('X50', '1.5T / 1.5 TGDi'): ('X50', '1.5T / 1.5 TGDi', 2020, 2023, 1477),
    ('2024 X50', '1.5T / 1.5 TGDi'): ('X50', '2024, 1.5T / 1.5 TGDi', 2024, 2024, 1477),
    ('ALL-NEW X50', '1.5TD'): ('X50', '1.5TD', 2025, None, 1499),
    ('X70', '1.8 6-SPEED 2WD'): ('X70', '1.8 6-speed 2WD', 2018, 2019, 1799),
    ('X70', '1.8 6-SPEED AWD'): ('X70', '1.8 6-speed AWD', 2018, 2019, 1799),
    ('X70', '1.8 TGDi 2WD'): ('X70', '1.8 TGDi 2WD', 2020, 2021, 1799),
    ('X70', '1.5 TGDi 2WD'): ('X70', '1.5 TGDi 2WD', 2022, 2024, 1477),
    ('X70', '1.5 TGDi AWD'): ('X70', '1.5 TGDi AWD', 2022, 2024, 1477),
    ('2025 X70', '1.5 TGDi 2WD'): ('X70', '2025, 1.5 TGDi 2WD', 2025, 2025, 1477),
    ('2026 X70', '1.5TD'): ('X70', '1.5TD', 2026, None, 1499),
    ('X90', '1.5 TGDi BSG'): ('X90', '1.5 TGDi BSG', 2023, 2025, 1477),
    ('2026 X90', '1.5 TD'): ('X90', '1.5TD', 2026, None, 1499),
    ('S70', '1.5T 7DCT'): ('S70', '1.5T', 2023, 2025, 1477),
    ('2026 S70', '1.6 TD'): ('S70', '2026, turbo', 2026, None, None),
    ('2026 S70', '1.5L NA'): ('S70', '1.5 NA', 2026, None, 1499),
    ('S70 RS', '1.5 TD'): ('S70', 'RS 1.5TD', 2026, None, 1499),
}

FILES = [  # part of the file name: make, model, variant, from, to, cc
    ('TIGGO-CROSS_2026.pdf#0', 'chery', 'Tiggo Cross', '1.5 HEV', 2025, None, 1498),
    ('TIGGO-CROSS_2026.pdf#2', 'chery', 'Tiggo Cross', '1.5T', 2025, None, 1498),
    ('OMODA-5_2025', 'omoda', '5', '', 2023, 2024, 1498),
    ('O5_2025', 'omoda', '5', '2025', 2025, None, 1498),
    ('TIGGO-8-1.6T', 'chery', 'Tiggo 8', '1.6T', 2025, None, 1598),
    ('TIGGO-8-PRO', 'chery', 'Tiggo 8 Pro', '', 2023, None, None),
    ('TIGGO-9', 'chery', 'Tiggo 9', '', 2025, None, None),
    ('TIGGO-7-PRO', 'chery', 'Tiggo 7 Pro', '', 2024, None, 1598),
    ('TIGGO_7_PHEV', 'chery', 'Tiggo 7', 'PHEV', 2025, None, 1498),
    ('TIGGO_8_PHEV', 'chery', 'Tiggo 8', 'PHEV', 2025, None, 1498),
    ('C9_2WD', 'omoda', 'C9', '2WD', 2024, None, 1998),
    ('C9_AWD', 'omoda', 'C9', 'AWD', 2024, None, 1998),
    ('Omoda_C9_PHEV', 'omoda', 'C9', 'PHEV', 2025, None, 1498),
    ('Omoda_C7', 'omoda', 'C7', '', 2025, None, None),
    ('J5EV', 'jaecoo', 'J5 EV', '', 2026, None, None),
    ('J5_Maintenance', 'jaecoo', 'J5', '', 2026, None, 1498),
    ('J7-2WD', 'jaecoo', 'J7', '2WD', 2024, None, 1598),
    ('J7-AWD', 'jaecoo', 'J7', 'AWD', 2024, None, 1598),
    ('J7-PHEV', 'jaecoo', 'J7', 'PHEV', 2025, None, 1498),
    ('J8-2WD', 'jaecoo', 'J8', '2WD', 2025, None, 1998),
    ('J8-AWD', 'jaecoo', 'J8', 'AWD', 2025, None, 1998),
    ('gwm_tank_300_ice', 'gwm', 'Tank 300', '2.0T', 2024, None, None),
    ('tank-300-hev', 'gwm', 'Tank 300', 'HEV', 2025, None, None),
    ('tank-500', 'gwm', 'Tank 500', 'HEV', 2025, None, None),
    ('haval-h6-main', 'gwm', 'Haval H6', 'HEV', 2024, None, 1497),
    ('ora-good-cat', 'gwm', 'Ora Good Cat', '', 2022, None, None),
    ('wey-g9-hev', 'gwm', 'Wey G9', 'HEV', 2026, None, None),
    ('wey-g9-phev', 'gwm', 'Wey G9', 'PHEV', 2026, None, None),
    ('Creta-SU2id', 'hyundai', 'Creta', '1.5', 2023, 2025, 1497),
    ('Elantra-AD20', 'hyundai', 'Elantra', 'AD 2.0', 2017, 2019, 1999),
    ('ElantraSport-AD16', 'hyundai', 'Elantra', 'Sport AD 1.6T', 2017, 2019, 1591),
    ('Elantra-CN7', 'hyundai', 'Elantra', 'CN7', 2020, None, 1598),
    ('Ioniq-AE', 'hyundai', 'Ioniq', 'Hybrid AE', 2016, 2020, 1580),
    ('Ioniq5-max', 'hyundai', 'Ioniq 5', 'Max', 2022, None, None),
    ('Ioniq5-plus-lite', 'hyundai', 'Ioniq 5', 'Plus / Lite', 2022, None, None),
    ('ioniq6-max-awd', 'hyundai', 'Ioniq 6', 'Max AWD', 2023, None, None),
    ('ioniq6-max-rwd', 'hyundai', 'Ioniq 6', 'Max RWD', 2023, None, None),
    ('Kona-EV1', 'hyundai', 'Kona Electric', 'Max', 2021, None, None),
    ('Kona-EV2', 'hyundai', 'Kona Electric', 'Plus / Lite', 2021, None, None),
    ('Kona-FL16', 'hyundai', 'Kona', 'facelift 1.6T', 2021, 2023, 1598),
    ('Kona-FL20', 'hyundai', 'Kona', 'facelift 2.0', 2021, 2023, 1999),
    ('Kona-OS16', 'hyundai', 'Kona', '1.6T', 2020, 2020, 1591),
    ('Kona-OS20', 'hyundai', 'Kona', '2.0', 2020, 2020, 1999),
    ('NX4_1.6_T-GDI_HEV', 'hyundai', 'Tucson', '1.6T HEV Prestige', 2025, None, 1598),
    ('NX4_1.6_T-GDI_Prestige', 'hyundai', 'Tucson', '1.6T Prestige', 2025, None, 1598),
    ('NX4_1.6_T-GDI_Prime', 'hyundai', 'Tucson', '1.6T Prime', 2025, None, 1598),
    ('NX4_G_2.0_Style', 'hyundai', 'Tucson', '2.0 Style', 2025, None, 1999),
    ('Tucson-NX4-16T', 'hyundai', 'Tucson', 'NX4 1.6T', 2023, 2024, 1598),
    ('Tucson-NX4-20', 'hyundai', 'Tucson', 'NX4 2.0', 2023, 2024, 1999),
    ('Tucson-TL16', 'hyundai', 'Tucson', 'TL 1.6T', 2016, 2022, 1591),
    ('Tucson-TL20-CRDi', 'hyundai', 'Tucson', 'TL 2.0 diesel', 2016, 2022, 1995),
    ('Tucson-TL20', 'hyundai', 'Tucson', 'TL 2.0', 2016, 2022, 1999),
    ('Palisade-2021', 'hyundai', 'Palisade', '2.2 diesel', 2022, 2022, 2199),
    ('Palisade-2023', 'hyundai', 'Palisade', '2.2 diesel facelift', 2023, 2025, 2199),
    ('Palisade-3.8', 'hyundai', 'Palisade', '3.8', 2022, 2025, 3778),
    ('SantaFe-TM-PE16', 'hyundai', 'Santa Fe', 'TM facelift 1.6T', 2021, 2024, 1598),
    ('SantaFe-TM-PE22', 'hyundai', 'Santa Fe', 'TM facelift 2.2 diesel', 2021, 2024, 2151),
    ('SantaFe-TM22', 'hyundai', 'Santa Fe', 'TM 2.2 diesel', 2019, 2020, 2199),
    ('SantaFe-TM24', 'hyundai', 'Santa Fe', 'TM 2.4', 2019, 2020, 2359),
    ('G1.6T_HEV_Prestige', 'hyundai', 'Santa Fe', '1.6T HEV Prestige', 2025, None, 1598),
    ('G1.6T_HEV_Prime', 'hyundai', 'Santa Fe', '1.6T HEV Prime', 2025, None, 1598),
    ('G2.5T_Calligraphy', 'hyundai', 'Santa Fe', '2.5T Calligraphy', 2025, None, 2497),
    ('Sonata-DN8', 'hyundai', 'Sonata', 'DN8 2.5', 2020, 2023, 2497),
    ('Starex-TQFL', 'hyundai', 'Grand Starex', 'TQ', 2008, 2022, 2497),
    ('Staria-US4', 'hyundai', 'Staria', 'US4 2.2', 2022, 2024, 2199),
    ('Prestige_10s', 'hyundai', 'Staria', '2.2 Prestige 10-seat', 2025, None, 2199),
    ('Prestige_7s', 'hyundai', 'Staria', '2.2 Prestige 7-seat', 2025, None, 2199),
    ('R2.2_Prime', 'hyundai', 'Staria', '2.2 Prime', 2025, None, 2199),
    ('R2.2_Style', 'hyundai', 'Staria', '2.2 Style', 2025, None, 2199),
    ('stargazer', 'hyundai', 'Stargazer', '1.5', 2026, None, 1497),
    ('Single-Cab-3.0L', 'isuzu', 'D-Max', 'Single Cab 3.0 MT', 2023, 2025, 2999),
    ('Premium-3.0l', 'isuzu', 'D-Max', '3.0 AT Premium', 2023, 2025, 2999),
    ('X-Terrain-3.0L', 'isuzu', 'D-Max', '3.0 AT X-Terrain', 2023, 2025, 2999),
    ('Standard-1.9L-4x4-MT-2023', 'isuzu', 'D-Max', '1.9 MT', 2023, 2025, 1898),
    ('xforce-2026-early-bird', 'mitsubishi', 'Xforce', 'early bird', 2026, None, None),
    ('xforce-2026', 'mitsubishi', 'Xforce', '', 2026, None, None),
    ('xpander-2024', 'mitsubishi', 'Xpander', '2024 on', 2024, None, 1499),
    ('xpander-2020', 'mitsubishi', 'Xpander', '2020 to 2023', 2020, 2023, 1499),
    ('Arteon-R-Line-4MOTION', 'volkswagen', 'Arteon', 'R-Line 4MOTION 2.0', 2022, None, 1984),
    ('Arteon-R-Line-GP', 'volkswagen', 'Arteon', 'R-Line 2.0', 2020, 2021, 1984),
    ('Beetle-1.2', 'volkswagen', 'Beetle', '1.2 TSI', 2012, 2020, 1197),
    ('Beetle-1.4', 'volkswagen', 'Beetle', '1.4 TSI', 2012, 2020, 1390),
    ('Beetle-2.0', 'volkswagen', 'Beetle', '2.0 TSI', 2012, 2020, 1984),
    ('Beetle-Dune', 'volkswagen', 'Beetle', 'Dune 1.4 TSI', 2017, 2020, 1395),
    ('Passat-CC-2.0TSI-(CCZA)', 'volkswagen', 'CC', '2.0 TSI (CCZA)', 2009, 2012, 1984),
    ('Passt-CC-2.0TSI-(CAWB)', 'volkswagen', 'CC', '2.0 TSI (CAWB)', 2009, 2012, 1984),
    ('Passat-CC-R-line', 'volkswagen', 'CC', 'R-Line', 2009, 2012, 1798),
    ('CC-GP', 'volkswagen', 'CC', '1.8 TSI', 2012, 2016, 1798),
    ('Cross-Touran', 'volkswagen', 'Touran', 'Cross 1.4 TSI', 2011, 2016, 1390),
    ('EOS', 'volkswagen', 'Eos', '2.0 TSI', 2008, 2015, 1984),
    ('Golf-RL-MK8.5', 'volkswagen', 'Golf', 'Mk8.5 R-Line', 2025, None, 1498),
    ('Golf-GTI-MK8.5', 'volkswagen', 'Golf', 'Mk8.5 GTI', 2025, None, 1984),
    ('NBD-Golf8-R', 'volkswagen', 'Golf', 'Mk8.5 R', 2025, None, 1984),
    ('Golf-Mk7.5-GTI', 'volkswagen', 'Golf', 'Mk7.5 GTI', 2018, 2020, 1984),
    ('Golf-Mk7.5-R-2.0', 'volkswagen', 'Golf', 'Mk7.5 R', 2018, 2020, 1984),
    ('Golf-Mk7.5-R-Line', 'volkswagen', 'Golf', 'Mk7.5 R-Line 1.4', 2018, 2020, 1395),
    ('Golf-Mk7-GTI', 'volkswagen', 'Golf', 'Mk7 GTI', 2013, 2017, 1984),
    ('Golf-Mk7-R-2.0', 'volkswagen', 'Golf', 'Mk7 R', 2013, 2017, 1984),
    ('Golf-Mk7-R-Line', 'volkswagen', 'Golf', 'Mk7 R-Line 1.4', 2013, 2017, 1395),
    ('Golf-Mk6-1.4', 'volkswagen', 'Golf', 'Mk6 1.4 TSI', 2009, 2012, 1390),
    ('Golf-Mk6-GTI', 'volkswagen', 'Golf', 'Mk6 GTI', 2009, 2012, 1984),
    ('Golf-Mk6-R', 'volkswagen', 'Golf', 'Mk6 R', 2009, 2012, 1984),
    ('Golf-GTI-2.0', 'volkswagen', 'Golf', 'Mk8 GTI', 2022, 2024, 1984),
    ('Golf-R-2.0', 'volkswagen', 'Golf', 'Mk8 R', 2022, 2024, 1984),
    ('Golf-R-Line', 'volkswagen', 'Golf', 'Mk8 R-Line 1.4', 2022, 2024, 1395),
    ('Jetta-1.4', 'volkswagen', 'Jetta', '1.4 TSI', 2011, 2015, 1390),
    ('Jetta-GP', 'volkswagen', 'Jetta', '1.4 TSI facelift', 2016, 2018, 1395),
    ('Passat-B7', 'volkswagen', 'Passat', 'B7 1.8 TSI', 2011, 2015, 1798),
    ('Passat-1.8', 'volkswagen', 'Passat', '1.8 TSI', 2016, 2019, 1798),
    ('Passat-2.0', 'volkswagen', 'Passat', '2.0 TSI', 2016, 2019, 1984),
    ('Passat-Elegance', 'volkswagen', 'Passat', 'Elegance 2.0 TSI', 2020, 2022, 1984),
    ('Passat-R-Line', 'volkswagen', 'Passat', 'R-Line 2.0 TSI', 2020, 2022, 1984),
    ('Polo-1.2', 'volkswagen', 'Polo', '1.2 TSI', 2010, 2013, 1197),
    ('Polo-1.6L', 'volkswagen', 'Polo', '1.6', 2014, 2020, 1598),
    ('Polo-GTI', 'volkswagen', 'Polo', 'GTI', 2010, 2013, 1390),
    ('Polo-Sedan', 'volkswagen', 'Polo', 'Sedan 1.6', 2010, 2015, 1598),
    ('Scirocco-1.4', 'volkswagen', 'Scirocco', '1.4 TSI', None, None, 1390),
    ('Scirocco-2.0', 'volkswagen', 'Scirocco', '2.0 TSI', None, None, 1984),
    ('Scirocco-R', 'volkswagen', 'Scirocco', 'R', None, None, 1984),
    ('Sharan', 'volkswagen', 'Sharan', '2.0 TSI', 2011, 2016, 1984),
    ('Tayron-Elegance', 'volkswagen', 'Tayron', 'Elegance', 2026, None, None),
    ('Tayron-R-Line', 'volkswagen', 'Tayron', 'R-Line', 2026, None, None),
    ('Tiguan-MK1-1.4', 'volkswagen', 'Tiguan', 'Mk1 1.4 TSI', 2009, 2016, 1390),
    ('Tiguan-MK1-2.0', 'volkswagen', 'Tiguan', 'Mk1 2.0 TSI', 2009, 2016, 1984),
    ('Tiguan-1.4', 'volkswagen', 'Tiguan', '1.4 TSI', 2017, 2020, 1395),
    ('Allspace-1.4TSI-Elegance', 'volkswagen', 'Tiguan Allspace', '1.4 Elegance', 2020, None, 1395),
    ('Allspace-2.0', 'volkswagen', 'Tiguan Allspace', '2.0 R-Line', 2020, None, 1984),
    ('Allspace-Highline', 'volkswagen', 'Tiguan Allspace', '1.4 Highline', 2020, None, 1395),
    ('Allspace-Life', 'volkswagen', 'Tiguan Allspace', '1.4 Life', 2020, None, 1395),
    ('Touareg-3.6', 'volkswagen', 'Touareg', '3.6 V6', None, None, 3597),
    ('Touareg-Hybrid', 'volkswagen', 'Touareg', 'Hybrid', None, None, 2995),
    ('Touareg-R-Line', 'volkswagen', 'Touareg', 'R-Line', 2023, None, None),
    ('Touareg-TDI', 'volkswagen', 'Touareg', 'TDI', None, None, None),
    ('Vento-Comfortline', 'volkswagen', 'Vento', 'Comfortline 1.6', 2016, 2020, 1598),
    ('Vento-Highline', 'volkswagen', 'Vento', 'Highline 1.2 TSI', 2016, 2020, 1197),
]


MG = {  # the tab on their page: make, model, variant, from, to, cc
    'mg4': ('mg', 'MG4', '', 2024, None, None),
    'mg4-xpower': ('mg', 'MG4', 'XPOWER', 2024, None, None),
    'mgs5': ('mg', 'S5', '', 2025, None, None),
    'mgzs-ev': ('mg', 'ZS EV', '', 2022, None, None),
    'mg5': ('mg', 'MG5', '', 2024, None, 1498),
    'mghs': ('mg', 'MG HS', '', 2024, None, 1490),
    'mgcyberster-rwd': ('mg', 'Cyberster', 'RWD', 2025, None, None),
    'mgcyberster-4wd': ('mg', 'Cyberster', '4WD', 2025, None, None),
    'mgzs-15-turbo': ('mg', 'ZS', '1.5 Turbo', 2026, None, None),
    'mgzs-hybrid-plus': ('mg', 'ZS', 'Hybrid+', 2026, None, None),
}

GAC = {  # part of the heading
    'GS3 EMZOOM': ('gac', 'GS3 Emzoom', '7WDCT', 2025, None, 1497),
    'EMKOO': ('gac', 'Emkoo', '', 2024, None, 1497),
    'M8': ('gac', 'M8', 'PHEV', 2024, None, None),
    'AION Y PLUS': ('aion', 'Y Plus', '', 2024, None, None),
}

ZEEKR = {  # page and table of their document
    (0, 0): ('zeekr', '7X', 'Standard RWD', 2025, None, None),
    (0, 1): ('zeekr', '7X', 'Long Range RWD', 2025, None, None),
    (0, 2): ('zeekr', '7X', 'Performance AWD', 2025, None, None),
    (1, 0): ('zeekr', '009', 'Executive FWD', 2025, None, None),
    (1, 1): ('zeekr', '009', 'Luxury / Ultra Luxury AWD', 2025, None, None),
    (2, 0): ('zeekr', 'X', 'Premium RWD', 2024, None, None),
    (2, 1): ('zeekr', 'X', 'Flagship AWD', 2024, None, None),
}

KAWASAKI = {  # the code printed on the sheet. The app has no other Kawasaki yet.
    'EX250P': ('kawasaki', 'Ninja 250', 'EX250P', 2018, None, 249),
    'EX250Y': ('kawasaki', 'Ninja 250', 'EX250Y', 2018, None, 249),
    'ZX250K': ('kawasaki', 'Ninja ZX-25R', 'ZX-25R / ZX-25RR', 2021, None, 250),
    'ER250G': ('kawasaki', 'Z250', 'ABS', 2019, None, 249),
    'ER650S': ('kawasaki', 'Z650', '', 2017, None, 649),
    'ER650R': ('kawasaki', 'Z650', 'RS', 2022, None, 649),
}

BYD = {  # part of the heading
    'SEAL 6': 'Seal 6', 'ATTO 2': 'Atto 2', 'ATTO 3': 'Atto 3', 'DOLPHIN': 'Dolphin',
    'NEW BYD SEAL': 'Seal', 'SEALION 7': 'Sealion 7', 'M6': 'M6',
}


def mitsubishi(name):
    """`triton-4x4-vgt-at-gl-2017-2018-maintenance-schedule.pdf`, as they name them."""
    stem = re.sub(r'(-maintenance-schedule)?\.pdf$', '', name)
    years = [int(y) for y in re.findall(r'20\d\d', stem)]
    base = re.sub(r'-?(20\d\d|onwards)', '', stem)
    model, _, rest = base.partition('-')
    cc = {'20': 1998, '24': 2360}.get(rest) if model == 'outlander' else None
    variant = {'20': '2.0', '24': '2.4'}.get(rest, rest.replace('-', ' ').upper().replace('PREMIUM', 'Premium').replace('ADVENTURE', 'Adventure').replace('ATHLETE', 'Athlete').replace('KNIGHT', 'Knight').replace('PHANTOM', 'Phantom').replace('SINGLE CAB', 'Single Cab'))
    last = None if 'onwards' in stem else years[-1] if len(years) > 1 else years[0]
    return ('mitsubishi', {'asx': 'ASX'}.get(model, model.capitalize()), variant, years[0], last, cc)


# Read by eye. The picture reader passes over a lone 1, and these four sheets start with
# a free visit at 1,000 km. The number is the month printed over it.
FREE_FIRST = {
    'J5EV-Maintenance-Schedule': 1,
    'J7-AWD-Maintenance-Schedule': 1,
    'J7-PHEV-Maintenance-Schedule': 1,
    'Omoda_C7_Maintenance_Schedule': 1,
}


def car(path, page=0):
    name = path.split('/')[-1]
    for part, *rest in FILES:
        if part in name or ('#' in part and part in f'{name}#{page}'):
            return tuple(rest)
    return mitsubishi(name) if path.startswith('mitsu/') else None


def power(make, model, variant):
    """What each car runs on, from its name. The sheets themselves seldom say."""
    name = f'{model} {variant}'
    if model in ('MG4', 'S5', 'ZS EV', 'Cyberster', '7X', '009', 'X', 'Y Plus', 'Leaf', 'J5 EV', 'Ora Good Cat', 'Ioniq 5', 'Ioniq 6', 'Kona Electric', 'e.MAS 5', 'e.MAS 7', 'e:N1', 'Urban Cruiser'):
        return 'ev'
    if 'PHEV' in name:
        return 'phev'
    # The Serena has been an S-Hybrid since 2014. Its sheets call it 2.0 CVT.
    if re.search(r'(?i)HEV|hybrid|e-power|i-mmd', name) or model in ('Prius', 'Ioniq', 'CR-Z', 'Insight') or (model == 'Serena' and 'CVT' in variant):
        return 'hybrid'
    # Volkswagen's 1.5 eTSI is a mild hybrid.
    if model == 'Tayron' or variant == 'Mk8.5 R-Line':
        return 'hybrid'
    if re.search(r'(?i)diesel|TDI|VGT', name) or model in ('D-Max', 'Triton', 'Hilux', 'Staria', 'Grand Starex'):
        return 'diesel'
    return 'petrol'
