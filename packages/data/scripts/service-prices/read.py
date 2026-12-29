# /// script
# requires-python = ">=3.11"
# dependencies = ["pymupdf==1.26.*"]
# ///
"""uv run scripts/service-prices/read.py <folder>

Reads the folder that fetch.py filled into research/service-prices.json.

Only makers' own documents go in. A visit's lines are kept when parts, labour and
tax add up to the total the maker printed. Where they do not, the printed total is
kept and the line prices are left out, and a sheet where most visits do not add up
is left out whole.
"""
import html
import itertools
import json
import re
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cars
from table import mid, role, rows, sen, table, words

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'research' / 'service-prices.json'
CLOSE = 3  # sen, for a maker that rounds each line
MAX_KM = 300_000
PIXELS = 3000  # across the pictures fetch.py makes

JOBS = [
    ('spark_plugs', r'spark'),
    ('timing_belt', r'timing belt'),
    ('drive_belt', r'(drive|fan|v|fead|bsg)[ -]?belt$|(drive|v)[ -]belt \(|belt.*(fead|water pump)|v-ribbed'),
    ('brake_pads', r'brake pad'),
    ('brake_fluid', r'brake.*(fluid|dot)'),
    ('ev_gear_oil', r'reduc(er|tion)|drive motor oil|e-transaxle'),
    ('fuel_filter', r'fuel.*(filter|strainer)|filter.*fuel|diesel filter'),
    ('cabin_filter', r'(cabin|a/?c\b|air.?con\w*|dust|pollen|\bash\b|blower|conditioner|purifier).*(filter|fltr|refiner)|air refiner|n95|filter,? a/c'),
    ('transmission', r'\b(atf|cvtf?|ivtf?|dct|dctf|dpsf|hdctf)\b|trans(mission)?\b.*(oil|fluid|filter)|gear oil|gear fluid'),
    ('air_filter', r'air (cleaner|filter)|filter.*air cleaner'),
    ('oil_filter', r'oil.*filter|element s/a oil'),
    ('coolant', r'coolant|sllc|anti-?freeze'),
    ('wipers', r'wiper'),
    ('engine_oil', r'(engine|motor|helix|ecstar).*(\boil\b|\d+w-?/?\d+)|\bpgo\b|proton genuine oil|\bhelix\b|full syn'),
]
SMALL = r'gasket|washer|\bplugs?\b|o-?ring|seal|clip|bolt|hose|pipe|sleeve|tensioner|bush|windshield|window|grease|noviru|inspect|service front|consult'
OTHER = r'differential|diffrential|\bdiff\b|transfer|axle|power steering|fuel tank'


def job(name):
    """The app's name for the job, or nothing for a washer or a check."""
    # `CVT fluid + drain plug washer` is the fluid. The washer comes with it.
    text = re.split(r' \+ | w/ | with ', name.lower())[0]
    if re.search(OTHER, text) or (re.search(SMALL, text) and 'spark' not in text):
        return None
    return next((j for j, rx in JOBS if re.search(rx, text)), None)


def tidy(label):
    text = html.unescape(label).replace('Ɵ', 'ti').replace('\xa0', ' ')
    text = re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', text)).strip()
    text = re.sub(r'\b(PREVENTIVE MAINTENANCE SERVICE|Mandatory|Recommended|Optional|COMPI|PRICE)\b|(?<!\w)\(RM\)', ' ', text)
    text = re.sub(r'(\s+\d+( pcs| bottle)?)?(\s+[\d,]+\.\d\d)+(\s+\d+(\.\d+)?L?)?(?=\s|$)', '', text)
    # A maker's own part number says nothing to a driver.
    text = re.sub(r'\s*\((PW|A3|ER3)[^)]*\)|\s+ER3$|\s+H[0-9][0-9A-Z]{6,}|\s+0\.\d$', '', re.sub(r'\s+', ' ', text).strip())
    text = re.sub(r'^\d{1,2}\s+(?=[A-Z])|(?<!DOT)(?<!Dot)(?<!dot)\s+\d( unit)?$', '', text.strip()).strip(' *-;.,')
    text = text.replace('Diffrential', 'Differential').replace('Fuild', 'Fluid').replace('Retrainer', 'Retainer')
    if sum(c.isupper() for c in text) > 0.7 * sum(c.isalpha() for c in text) and len(text) > 5:
        text = text.capitalize()
        text = re.sub(r'(?i)\b(atf|cvt|dct|m/t|pgo|n95|sn|sp|dot|x70|cbu|ckd|\d+w-?\d+|\d(\.\d)?l)\b', lambda m: m[0].upper(), text)
    return text


def number(text):
    return int(re.sub(r'\D', '', text))


def visit(km, months, total, lines, labour=0, tax=0, **more):
    # A price whose name could not be read says nothing, so the visit keeps its total.
    named = all(p['name'] for p in lines if p['sen'])
    gap = abs(sum(p['sen'] or 0 for p in lines) + labour + tax - more.get('offSen', 0) - total)
    adds_up = named and gap <= CLOSE
    lines = [p for p in lines if p['name']]
    out = {'km': km, 'months': months, 'sen': total}
    if total == 0:
        out['parts'] = [{'name': p['name'], 'job': p['job']} for p in lines]
    elif adds_up:
        out['parts'] = lines
        if labour:
            out['labourSen'] = labour
        if tax:
            out['taxSen'] = tax
        out.update({k: v for k, v in more.items() if v})
    else:
        out['parts'] = [{'name': p['name'], 'job': p['job']} for p in lines]
        out['loose'] = True
        out['off'] = round(gap / total, 3)
    return out


def part(name, price):
    name = tidy(name)
    return {'name': name, 'job': job(name), 'sen': price}


def sheet(make, model, variant, first, last, cc, visits, source, as_of, tax=True, region=None):
    visits = [v for v in visits if v['km'] <= MAX_KM]
    known = [v['months'] for v in visits if v['months'] is not None]
    assert all(m > 0 for m in known) and known == sorted(set(known)), (make, model, variant, known)
    return {
        'make': make, 'model': model, 'variant': variant, 'from': first, 'to': last, 'cc': cc,
        'power': cars.power(make, model, variant), 'region': region, 'asOf': as_of, 'taxIncluded': tax, 'source': source, 'visits': visits,
    }


MONTHS = {m: i + 1 for i, m in enumerate('jan feb mar apr may jun jul aug sep oct nov dec'.split())}


def printed_date(text):
    """The day the maker says its prices are from."""
    text = re.sub(r'\s+', ' ', text)
    near = r'(?:as (?:of|at)|updated as of|effective(?: date| from)?|commencing|valid from)\s*:?\s*'
    m = re.search(near + r'(\d{1,2})(?:st|nd|rd|th)? ?([A-Za-z]{3})[a-z]*\.?,? (20\d\d)', text, re.I)
    if m and m[2].lower() in MONTHS:
        return f'{m[3]}-{MONTHS[m[2].lower()]:02}-{int(m[1]):02}'
    m = re.search(near + r'(\d{1,2})/(\d{1,2})/(20\d\d)', text, re.I)
    if m:
        return f'{m[3]}-{int(m[2]):02}-{int(m[1]):02}'
    m = re.search(near + r'([A-Za-z]{3})[a-z]* (20\d\d)', text, re.I)
    if m and m[1].lower() in MONTHS:
        return f'{m[2]}-{MONTHS[m[1].lower()]:02}'
    return None


def perodua(folder, sources):
    found = {}
    for row in json.loads((folder / 'perodua/all.json').read_text()):
        found.setdefault(row['model'], []).append(row['table']['data'])
    out = []
    for name, tables in found.items():
        model, variant, first, last, cc = cars.PERODUA[name]
        ways = [('auto', '' if 'CVT' in variant or model in ('Ativa', 'Aruz') else 'auto'), ('mn', 'manual')]
        for way, gearbox in ways:
            for side, region in (('penin', 'peninsular'), ('em', 'east')):
                visits = []
                for t in tables:
                    lines, labour, tax = [], 0, 0
                    for item in t['normal']:
                        price = sen(item[f'{way}_{side}'] or '-')
                        if price is None:
                            continue
                        what = item['item_name'].strip()
                        if re.search(r'(?i)labou?r', what):
                            labour += price
                        elif re.search(r'(?i)\bsst\b|service tax', what):
                            tax += price
                        else:
                            lines.append(part(what, price))
                    total = sum(p['sen'] for p in lines) + labour + tax
                    if not total:
                        continue
                    for km in re.findall(r'(\d[\d,]*) ?KM', t['header']['mileage'].upper()):
                        km = number(km)
                        visits.append(visit(km, None, total, lines, labour, tax))
                visits.sort(key=lambda v: v['km'])
                if visits:
                    out.append(sheet('perodua', model, ' '.join(x for x in (variant, gearbox) if x), first, last, cc, visits, sources['perodua'], None, region=region))
    return out


def proton(folder, sources):
    found = {}
    for page in sorted((folder / 'proton').glob('*.json')):
        for item in json.loads(page.read_text())['items']:
            # `service1` is an older set of the same rows that their page does not read.
            if not item['route']['path'].startswith('/global-content/procare/service/'):
                continue
            p = item['properties']
            if not (p.get('carModel') and p.get('carVariant') and p.get('monthPerKM')):
                continue
            key = (p['carModel']['name'], p['carVariant']['name'])
            found.setdefault(key, {}).setdefault(p['monthPerKM']['name'], []).append(
                (p['sortNum'], p['partDescription']['name'], sen(p['totalCost']))
            )
    out = []
    for key, intervals in found.items():
        if key not in cars.PROTON:
            print('no car for', key, file=sys.stderr)
            continue
        visits = []
        for interval, lines in intervals.items():
            m = re.match(r'([\d,]+) ?km ?/ ?(\d+)', interval, re.I)
            parts, labour, tax, total = [], 0, 0, None
            for _, name, price in sorted(lines, key=lambda x: x[0]):
                if re.search(r'(?i)grand total', name):
                    total = price
                elif re.search(r'(?i)labour', name):
                    labour += price
                elif re.search(r'(?i)service tax', name):
                    tax += price
                elif price is not None:
                    parts.append(part(name, price))
            if m and total is not None:
                visits.append(visit(number(m[1]), int(m[2]), total, parts, labour, tax))
        visits.sort(key=lambda v: v['km'])
        # Their page shows no date. When a row was last touched is not when the price began.
        out.append(sheet('proton', *cars.PROTON[key], visits, sources['proton'], None))
    return out


def emas(folder, sources):
    out = []
    for file, model in (('emas7', 'e.MAS 7'), ('emas5', 'e.MAS 5'), ('emasphev', 'e.MAS 7 PHEV')):
        page = (folder / f'html/{file}.html').read_text(errors='ignore')
        grid = [
            [re.sub(r'<[^>]+>', '', c).replace('RM', '').strip() for c in re.findall(r'(?s)<t[dh].*?</t[dh]>', r)]
            for r in re.findall(r'(?s)<tr.*?</tr>', re.search(r'(?s)<table.*?</table>', page)[0])
        ]
        kms, months = grid[0][3:], grid[1][1:]
        visits = []
        for k, km in enumerate(kms):
            parts, labour, tax, total = [], 0, 0, None
            for row in grid[2:]:
                price = sen(row[3 + k]) if len(row) > 3 + k else None
                if price is None:
                    continue
                what = role(row[0]) if row[0] != 'Labor' else 'labour'
                if what == 'total':
                    total = price
                elif what == 'labour':
                    labour = price
                elif row[0] == 'SST':
                    tax = price
                else:
                    parts.append(part(row[0], price))
            visits.append(visit(int(km) * 1000, int(months[k]), total, parts, labour, tax))
        out.append(sheet('proton', model, '', None, None, None, visits, sources[file], None))
    return out


def agreed(reads, first=None):
    """A sheet read from pictures of three sizes. Each visit has to add up in one of them
    and never differ between two that do, and no column may be missing. Otherwise the
    whole sheet is left out: one figure read wrong is worse than no list."""
    good = {}
    for read_ in filter(None, reads):
        for v in read_:
            if v.get('loose'):
                continue
            if v['km'] in good and good[v['km']]['sen'] != v['sen']:
                return None
            kept = good.setdefault(v['km'], v)
            if kept['months'] is None:
                kept['months'] = v['months']
    kms = sorted(good)
    if kms and kms[0] != 1_000:
        if first == 'none':
            pass
        elif first is None:
            return None  # The first visit was not read, and nobody has looked.
        else:
            good[1_000] = visit(1_000, first, 0, [])
            kms = [1_000, *kms]
    steps = [b - a for a, b in zip(kms, kms[1:]) if a >= 10_000]
    return [good[k] for k in kms] if len(steps) > 3 and len(set(steps)) == 1 else None


# What a sheet says is on top of its totals, or has a table of its own for.
EXTRAS = [
    ('engine_oil', r'engine oil replacement period depend'),
    ('oil_filter', r'oil filter replacement period depend'),
    ('spark_plugs', r'spark plugs? (are|is) replace'),
    ('coolant', r'long life coolant.{0,40}replacement|coolant \(?.{0,30}first replacement'),
    ('transmission', r'(cvt\)?|atf|transmission) fluid (recommended )?replace'),
    ('fuel_filter', r'fuel filter (is )?replace'),
    ('cabin_filter', r'cabin air filter (is )?replace'),
    ('air_filter', r'air cleaner filter element (is )?replace'),
]


def extras(text):
    text = re.sub(r'\s+', ' ', text).lower()
    return [j for j, rx in EXTRAS if re.search(rx, text)] or None


def grid_visits(found, scale=1.0, skip=()):
    t = table(found, 4.0 * scale)
    if not t:
        return None
    first_total = next((i for i, r in enumerate(t['rows']) if role(r['label']) == 'total'), None)
    if first_total is None:
        return None
    body = t['rows'][:first_total]
    marked = sum('x' in r['cells'].values() for r in body) >= 3
    visits = []
    for k, km_ in enumerate(t['km']):
        total = t['rows'][first_total]['cells'].get(k)
        if total in (None, 'x'):
            continue
        parts, labour, tax, hours = [], 0, 0, None
        for r in body:
            cell, what = r['cells'].get(k), role(r['label'])
            if cell is None or what in ('parts', 'total'):
                continue
            if skip and job(tidy(r['label'])) in skip:
                continue  # The row says when it is due, not what it costs in this visit.
            if re.search(r'(?i)labou?r (time|\(per)', r['label']):
                if any(re.match(r'(?i)labour cost', x['label']) for x in body):
                    continue
                hours = cell / 100 if r['money'] else None
                labour = round(r['money'][0] * hours) if r['money'] else 0
                continue
            if cell != 'x' and what == 'item' and r['money'] and marked:
                continue  # How many are needed, printed close to the first column.
            if cell == 'x':
                if not r['money']:
                    continue
                cell = min(r['money'])
                # Oil sold by the litre: `18.20 7.5L`. Parts sold by the piece: `87.20 4`.
                many = re.search(r'\s(\d+)(?: pcs| bottle)?\s+[\d,]+\.\d\d(\s+\d+)?\s*$', r['label']) or re.search(r'[\d,]+\.\d\d\s+(\d+(?:\.\d+)?)\s*L?\s*$', r['label'])
                if many and by_quantity(t):
                    cell = round(cell * float(many[1]))
            if what == 'labour':
                labour += cell
            elif what == 'tax':
                tax += cell
            elif cell:
                parts.append(part(r['label'], cell))
        visits.append(visit(km_, t['months'][k], total, parts, labour, tax))
        # Labour by the hour with no rate beside it: the total holds it, and no line does.
        if visits[-1].get('loose') and any(re.search(r'(?i)labou?r (time|\+)', r['label']) for r in t['rows']):
            visits[-1]['off'] = 0
    return visits


def by_quantity(t):
    """Whether the price is for one. Sheets with an hourly rate, or oil by the litre."""
    return any(re.search(r'\d\.\d\d\s+[\d.]+L\b', r['label']) for r in t['rows']) or any(
        re.search(r'(?i)labou?r (time|\(per)', r['label']) and r['money'] for r in t['rows']
    )


def toyota(page, path, source):
    """Three sizes of service, and under each the kilometres it is done at."""
    lines = rows(words(page), 3.0)
    text = page.get_text()
    code = re.search(r'Model Code\s*:\s*([A-Z0-9]+)', text)
    if not code or code[1] not in cars.CODES:
        return None
    model, first, last = cars.CODES[code[1]]
    if path.startswith('toyota/yaris.pdf') and code[1] == 'NSP151':
        model, first, last = 'Yaris', 2019, None
    joined_text = [' '.join(w[3] for w in r) for r in lines]
    squeezed = [re.sub(r'\s', '', t).lower() for t in joined_text]
    spot = lambda key: next((i for i, t in enumerate(squeezed) if t.startswith(key)), None)
    where = {k: spot(k) for k in ('totalpartsamount', 'labouramount', 'servicetax', 'totalalacarteprice', 'packageprice')}
    if None in where.values():
        return None

    def prices(i):
        got = []
        for w in lines[i]:
            if re.fullmatch(r'[\d,]+\.\d\d', w[3]):
                got.append((mid(w), sen(w[3])))
            elif w[3].lower() == 'free' or w[3] == '-':
                got.append((mid(w), 0))
        return got

    parts_total = prices(where['totalpartsamount'])
    at = [x for x, _ in parts_total]
    near = lambda x: min(range(len(at)), key=lambda k: abs(at[k] - x))

    def across(i):
        got = {}
        for x, v in prices(i):
            got.setdefault(near(x), v)
        return got

    labour, tax = across(where['labouramount']), across(where['servicetax'])
    whole, package = across(where['totalalacarteprice']), across(where['packageprice'])
    items, heights = [], []
    for r in lines[: where['totalpartsamount']]:
        flat = [w for w in r if mid(w) < at[0] - 25]
        t = ' '.join(w[3] for w in flat)
        m = re.match(r'(.+?)\s*(?:RM)?\s*([\d,]+\.\d\d)\s+(\d+)\s*$', t)
        if m:
            items.append(part(re.sub(r'\bRM$', '', m[1]).strip(), sen(m[2]) * int(m[3])))
            heights.append(sum(w[2] for w in flat) / len(flat))
    ticks = set()
    for d in page.get_drawings():
        box = d['rect'] * page.rotation_matrix
        if 3 < box.width < 16 and 3 < box.height < 16 and box.x0 > at[0] - 45 and heights:
            y = (box.y0 + box.y1) / 2
            i = min(range(len(heights)), key=lambda i: abs(heights[i] - y))
            if abs(heights[i] - y) < 6:
                ticks.add((i, near((box.x0 + box.x1) / 2)))
    visits = []
    ages = {}
    for r in lines[: where['totalpartsamount']]:
        ws = [w for w in r if mid(w) > at[0] - 45]
        for i, w in enumerate(ws):
            m = re.fullmatch(r'([\d,]{4,})km\*?', w[3])
            if not m:
                continue
            month = next((int(ws[j][3]) for j in range(i - 1, max(-1, i - 5), -1) if re.fullmatch(r'\d{1,3}', ws[j][3])), None)
            ages.setdefault(number(m[1]), (month, near(w[0] - 12)))
    for km, (months, k) in sorted(ages.items()):
        if k not in package or k not in whole:
            continue
        want = parts_total[k][1]
        sets = [
            c
            for n in range(1, len(items) + 1)
            for c in itertools.combinations(range(len(items)), n)
            if sum(items[i]['sen'] for i in c) == want
        ]
        ticked = tuple(i for i in range(len(items)) if (i, k) in ticks)
        lines_ = [items[i] for i in (sets[0] if len(sets) == 1 else ticked if ticked in sets else ())]
        visits.append(visit(km, months, package[k], lines_, labour.get(k, 0), tax.get(k, 0), offSen=whole[k] - package[k]))
    title = []
    for r in lines[: spot('modelcode')]:
        t = ' '.join(w[3] for w in r if w[1] < at[0] - 45 and w[3] != 'RM')
        if t and not re.search(r'(?i)unit price|mths|lubricants', t):
            title.append(t)
    variant = re.sub(r'(?i)^(toyota )?(vios / yaris|' + re.escape(model) + r'|ch-r|prius|supra)\b', '', ' '.join(title)).strip()
    # The Hilux has a sheet for each side of September 2020 under one name.
    split = re.search(r'launched\s+(after|before|below)\s+(\w+)\s+(20\d\d)', text)
    if split:
        after = split[1] == 'after'
        variant += f", {'after' if after else 'before'} {split[2][:3]} {split[3]}"
        first, last = (int(split[3]), last) if after else (first, int(split[3]))
    out = sheet('toyota', model, f'{variant} ({code[1]})'.strip(), first, last, None, visits, source, printed_date(text))
    # A job that one of the packages already has in it is not charged on top.
    inside = {p['job'] for v in visits for p in v['parts']}
    out['extra'] = [j for j in extras(text) or [] if j not in inside] or None
    return out


def seen(file):
    """What was read off a picture of the page: [left, right, middle, text]. The reader
    puts letters of other alphabets on the end of a price, and nothing here has any."""
    found = [(a, b, y, re.sub(r'[^\x20-\x7e●•]', '', text)) for a, b, y, text in json.loads(file.read_text())]
    # `1.663.20` is 1,663.20.
    return [(a, b, y, re.sub(r'^(\d)\.(\d{3}\.\d\d)$', r'\1,\2', text)) for a, b, y, text in found if text]


def mileage_row(lines):
    counts = lambda r: sum(bool(re.fullmatch(r'\d{1,3}', w[3])) for w in r)
    return next((r for r in lines if any('Mileage' in w[3] for w in r) and counts(r) > 4), None)


def priced_columns(cost):
    """The middle of each price. `42050` and `548 50` are one price each."""
    spans = []
    for w in cost[2:]:
        if spans and w[0] - spans[-1][1] < 25:
            spans[-1][1] = w[1]
        elif re.search(r'\d|FOC', w[3]):
            spans.append([w[0], w[1]])
    return [(a + b) / 2 for a, b in spans]


def evenly(line, cols, gap, first=None):
    """The count along the top, with a number that was not read filled in between two
    that were. Nothing is filled in unless the numbers read are evenly spaced, and the
    first ones come from the sheet's own notes: `1st interval at 1,000km or 1st month`."""
    read = {}
    for w in line:
        if re.fullmatch(r'\d{1,3}', w[3]):
            k = min(range(len(cols)), key=lambda k: abs(cols[k] - mid(w)))
            if abs(cols[k] - mid(w)) < gap * 0.45:
                read[k] = int(w[3])
    if len(read) == len(cols):
        out = [read[k] for k in range(len(cols))]
        return out if all(a < b for a, b in zip(out, out[1:])) else None
    # A first visit at 1,000 km stands outside the even count.
    ks = [k for k in sorted(read) if not (k == 0 and read[k] == 1)]
    if len(ks) < 4 or len({(read[b] - read[a]) / (b - a) for a, b in zip(ks, ks[1:])}) != 1:
        return None
    step = (read[ks[1]] - read[ks[0]]) / (ks[1] - ks[0])
    start = read[ks[0]] - step * ks[0]
    for k, said in (first or {}).items():
        if k not in read and k < ks[0]:
            read[k] = said
    if any(k not in read and k < ks[0] for k in range(len(cols))):
        return None
    out = [read.get(k, round(start + step * k)) for k in range(len(cols))]
    return out if all(a < b for a, b in zip(out, out[1:])) else None


def nissan(page, name, source, folder):
    """The words are drawn as shapes and only the dots are text, so each page is read as
    a picture, twice, at two sizes. A price counts when both readings agree."""
    reads = []
    for size in ('a', 'b'):
        found = seen(folder / f'img/{name}.{size}.json')
        big = max(w[1] for w in found)
        reads.append((found, big))
    first_km, first_month = {}, {}
    for found, big in (*reads, (seen(folder / f'img/{name}.c.json'), reads[0][1])):
        note = ' '.join(w[3] for r in rows(found, 14 * big / 2860) for w in r)
        for n, km, month in re.findall(r'(\d)(?:st|nd|rd) interval at ([\d,.]+) ?km or (\d+) ?(?:st|nd|rd|th)', note):
            first_km[int(n) - 1] = int(re.sub(r'\D', '', km)) // 1000
            first_month[int(n) - 1] = int(month)
    totals, heads = [], []
    for found, big in reads:
        line = 14 * big / 2860
        by = rows(found, line)
        cost = next((r for r in by if ' '.join(w[3] for w in r).startswith('Total Price')), None)
        head = mileage_row(by)
        if not cost:
            return None
        cols = priced_columns(cost)
        gap = min(b - a for a, b in zip(cols, cols[1:]))
        heads.append(evenly(head or [], cols, gap, first_km))
        got = {}
        for w in cost[2:]:
            k = min(range(len(cols)), key=lambda k: abs(cols[k] - mid(w)))
            if abs(cols[k] - mid(w)) < gap * 0.55:
                got[k] = got.get(k, '') + w[3]
        # Every price has its sen printed, so the last two digits are always sen.
        prices = {k: 0 if v.upper() == 'FOC' else int(re.sub(r'\D', '', v) or -1) for k, v in got.items() if v.upper() == 'FOC' or re.fullmatch(r'[\d.,: ]+', v)}
        totals.append((len(cols), prices))
    white = seen(folder / f'img/{name}.c.json')  # White on red reads better inverted.
    cost = next((r for r in rows(reads[0][0], 14 * reads[0][1] / 2860) if ' '.join(w[3] for w in r).startswith('Total Price')), None)
    cols = priced_columns(cost)
    gap = min(b - a for a, b in zip(cols, cols[1:]))
    by = rows(white, 14 * reads[0][1] / 2860)
    heads.append(evenly(mileage_row(by) or [], cols, gap, first_km))
    heads = [h for h in heads if h]
    kms = heads[0] if heads else None
    if totals[0] != totals[1] or len(totals[0][1]) != totals[0][0] or not kms:
        return None
    if any(h != kms for h in heads):
        return None
    prices = totals[0][1]
    found, big = reads[0]
    texts = [' '.join(w[3] for w in r) for r in rows(found, 14 * big / 2860)]
    title = next((t for t in texts if re.match(r'NISSAN .*YM', t)), None)
    m = re.match(r'NISSAN (.+?),? ?(?:[A-Z0-9/]+)? \((.+?)\) - YM (\d{4})(?:-(\d{4}|Current))?', title or '') or re.match(r'NISSAN (.+?), [A-Z0-9]+() - YM (\d{4})(?:-(\d{4}|Current))?', title or '')
    if not m:
        return None
    free = bool(re.search(r'(?i)with .{0,12}free', title))
    five = next((sen(re.search(r'RM([\d,]+\.\d\d)', t)[1]) for t in texts if 'Maintenance cost' in t and re.search(r'RM[\d,]+\.\d\d', t)), None)
    if five and five != sum(prices.values()):
        return None
    wide = page.rect.width / PIXELS
    months_row = next((r for r in rows(found, 14 * big / 2860) if any(w[3] == 'Month' for w in r)), [])
    cost = next(r for r in rows(found, 14 * big / 2860) if ' '.join(w[3] for w in r).startswith('Total Price'))
    cols = priced_columns(cost)
    gap = min(b - a for a, b in zip(cols, cols[1:]))
    white_months = next((r for r in by if any(w[3] == 'Month' for w in r)), [])
    months = evenly(white_months, cols, gap, first_month) or evenly(months_row, cols, gap, first_month) or [None] * len(cols)
    dots = [w for w in words(page) if w[3] in '●•']
    labels = [r for r in rows([w for w in found if mid(w) < cols[0] - gap * 0.6], 10 * big / 2860)]
    named = []
    for r in labels:
        ws = [w for w in r if w[0] > big * 0.12]
        if ws:
            named.append((sum(w[2] for w in ws) / len(ws), ' '.join(w[3] for w in ws)))
    visits = []
    for k, km in enumerate(kms):
        jobs = []
        for d in dots:
            x, y = mid(d) / wide, d[2] / wide
            if abs(x - cols[k]) < gap * 0.45:
                name_ = min(named, key=lambda n: abs(n[0] - y))
                if abs(name_[0] - y) < 24 * big / 2860:
                    jobs.append(name_[1])
        lines = [part(re.sub(r'^(Change|Replace) ', '', j), 0) for j in jobs if not re.search('Inspection|Refill', j)]
        v = visit(km * 1000, months[k], prices[k], lines, whole=True)
        v.pop('loose', None)
        v['parts'] = [{'name': p['name'][:1].upper() + p['name'][1:], 'job': p['job']} for p in lines]
        visits.append(v)
    raw = m[1].title()
    model = {'Grand': 'Grand Livina', 'Livina': 'Livina X-Gear', 'Kicks': 'Kicks e-Power', '370Z': '370Z', '37Oz': '370Z', 'X-Trail': 'X-Trail', 'Nv200': 'NV200'}.get(raw.split()[0], raw.split()[0])
    extra = re.sub(r'(?i)^(grand livina|livina x-gear|kicks e-power|nv200 vanette|37[o0]z|' + re.escape(model) + ')', '', m[1]).strip(' ,').replace('FACELIFT', 'facelift').replace('SINGLE CAB', 'Single Cab').replace('KING CAB', 'King Cab')
    variant = ' '.join(x for x in (extra, m[2].replace('AUTOMATIC', 'AT').replace('MANUAL', 'MT').replace('DIESEL', 'diesel')) if x)
    if free:
        variant += ', with free services'
    last = None if m[4] in (None, 'Current') else int(m[4])
    return sheet('nissan', model, variant, int(m[3]), last, None, visits, source, printed_date(' '.join(texts)), tax=False)


def one(job_):
    folder, path, source = Path(job_[0]), job_[1], job_[2]
    import fitz

    out, why, left = [], [], []
    doc = fitz.open(folder / path)
    for i, page in enumerate(doc):
        name, who = f'{path.replace("/", "__")}#{i}', None
        if path.startswith(('gac/', 'zeekr/', 'kawasaki/')):
            import more

            if path.startswith('zeekr/'):
                tables = more.zeekr(page, i, source)
                out += tables[1:] if tables else []
                got = tables[0] if tables else None
            elif path.startswith('gac/'):
                got = more.gac(page, source)
            else:
                # Read at two sizes. Keep the one where more visits add up.
                both = [more.kawasaki(seen(folder / f'img/{name}.{s}.json'), source, z) for s, z in (('a', 1), ('b', 1.4))]
                loose = lambda sheet_: sum(bool(v.get('loose')) for v in sheet_['visits'])
                got = min(filter(None, both), key=loose, default=None)
        elif path.startswith('toyota/'):
            got = toyota(page, path, source)
        elif path.startswith('nissan/'):
            got = nissan(page, name, source, folder)
        else:
            if path.startswith('honda/'):
                who = honda_names(folder)[Path(path).stem]
            else:
                who = cars.car(path, i)
            if not who:
                why.append(f'{name}: no car')
                continue
            text = page.get_text()
            if re.search(r'(?i)with (semi|fully).syn', text):
                why.append(f'{name}: two totals, for two oils')
                left.append(who)
                continue
            picture = path.startswith('oj/') or len(text) < 50
            if picture:
                reads = [seen(folder / f'img/{name}.{s}.json') for s in 'abc']
                visits = agreed([grid_visits(w, wide / page.rect.width) for w, wide in zip(reads, (3000, 4200, 3600))], cars.FREE_FIRST.get(Path(path).stem, None if path.startswith('oj/') else 'none'))
                text = ' '.join(w[3] for r in rows(reads[0], 14) for w in r)
            else:
                visits = grid_visits(words(page), skip=extras(text) or ())
            taxed = path.startswith('mitsu/') or bool(re.search(r'(?i)service tax|\bSST\b', ' '.join(r['label'] for r in (table(words(page)) or {'rows': []})['rows'])))
            got = visits and sheet(*who, visits, source, printed_date(text), tax=taxed)
            if got:
                got['extra'] = extras(text)
            if got and path.startswith('isuzu/'):
                got['end'] = table(words(page))['end']
        if not got or len(got['visits']) < 4:
            why.append(f'{name}: not read')
            if not (i and path.startswith('volkswagen/')):  # Their second page is terms.
                left.append(who or source)
            continue
        paid = [v for v in got['visits'] if v['sen']]
        good = sum(not v.get('loose') for v in paid)
        near = sum(v.get('off', 0) <= 0.05 for v in paid)
        if path.startswith('isuzu/') and abs((got.pop('end') or 0) - sum(v['sen'] for v in got['visits'])) <= 20:
            good = len(paid)
        elif near == len(paid):
            good = near
        if good < len(paid) * 0.6:
            why.append(f'{name}: only {good} of {len(paid)} add up')
            left.append((got['make'], got['model'], None, got['from'], got['to']))
            continue
        for v in got['visits']:
            v.pop('off', None)
        out.append(got)
    return out, why, left


def honda_names(folder):
    page = (folder / 'html/honda.html').read_text(errors='ignore')
    names = {}
    for m in re.finditer(r'(?s)<a[^>]+doc/maintenance/(\d+)[^>]*>(.*?)</a>', page):
        text = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m[2])).replace('View', '').strip()
        years = re.search(r'(\d{4})(?:YM)?-(?:(\d{4})YM|Current)', text)
        title = re.sub(r'\s*\d{4}(YM)?-.*$', '', text)
        model = next(x for x in ('City Hatchback', 'City', 'Accord', 'BR-V', 'Civic', 'CR-V', 'CR-Z', 'Freed', 'HR-V', 'Insight', 'Jazz', 'Odyssey', 'Prelude', 'Stream', 'WR-V', 'e:N1') if title.lower().replace('wrv', 'wr-v').startswith(x.lower()))
        variant = title.replace('WRV', 'WR-V')[len(model):].strip()
        names[m[1]] = ('honda', model, variant, int(years[1]), int(years[2]) if years[2] else None, None)
    return names


def could_be(row, sheet_):
    """Whether a car of this list could as well be one of the sheet that was left out."""
    if isinstance(sheet_, str):
        return row['source'] == sheet_
    make, model, _, first, last, *_ = sheet_
    years = (row['from'] or 0) <= (last or 9999) and (first or 0) <= (row['to'] or 9999)
    return (row['make'], row['model']) == (make, model) and years


def main():
    folder = Path(sys.argv[1]).resolve()
    sources = json.loads((folder / 'sources.json').read_text())
    import more

    lists = perodua(folder, sources) + proton(folder, sources) + emas(folder, sources) + more.mg(folder, sources)
    work = [(str(folder), p, u) for p, u in sorted(sources.items()) if p.endswith('.pdf') and not p.startswith('subaru/')]
    why, left = [], []
    with ProcessPoolExecutor(6) as pool:
        for got, bad, out in pool.map(one, work, chunksize=4):
            lists += got
            why += bad
            left += out
    years = {}
    for model, year, name, reply in json.loads((folder / 'mitsu/all.json').read_text()):
        years.setdefault(reply['data']['pdf'], []).append(int(year))
    for row in lists:
        if row['make'] == 'mitsubishi':
            got = sorted(years[row['source']])
            row['from'], row['to'] = got[0], None if got[-1] >= 2026 else got[-1]
    # A version whose sheet could not be read may cost something else, so no one price
    # can be named for the model.
    for row in lists:
        if any(could_be(row, sheet_) for sheet_ in left):
            row['unsure'] = True
    catalogue = json.loads((HERE.parents[1] / 'src/catalogue.json').read_text())
    known = {(m['make'], m['name']) for m in catalogue['models']}
    keep = []
    for row in lists:
        if (row['make'], row['model']) not in known:
            why.append(f"{row['make']} {row['model']}: not in the catalogue")
            continue
        keep.append({k: v for k, v in row.items() if v is not None})
    keep.sort(key=lambda r: (r['make'], r['model'], -r.get('from', 0), r.get('variant', ''), r.get('region', '')))
    plans = []
    for row in more.catalogue_plans(folder, sources):
        if (row['make'], row['model']) in known:
            plans.append(row)
        else:
            why.append(f"plan for {row['make']} {row['model']}: not in the catalogue")
    packed = lambda some: ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in some)
    OUT.write_text(f'{{"readOn":"{sources["readOn"]}","lists":[\n{packed(keep)}\n],"plans":[\n{packed(plans)}\n]}}\n')
    count = {}
    for r in keep:
        count[r['make']] = count.get(r['make'], 0) + 1
    print(count, sum(count.values()), 'lists', len(plans), 'plans')
    print('\n'.join(why))


if __name__ == '__main__':
    main()
