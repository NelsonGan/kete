"""Makers whose sheets are laid out in a way of their own, and the makers that sell
servicing as a plan for some years instead of printing what each visit costs."""
import html
import json
import re

import cars
from read import part, printed_date, sheet, tidy, visit
from table import MARKS, NUMBER, mid, rows, sen, table, words

ALL_PARTS = 'Parts'  # services.ts knows this name: one price for all of them together.


def text_of(cell):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', cell))).strip()


def cells_of(table_):
    for row in re.findall(r'(?s)<tr.*?</tr>', table_):
        yield [text_of(c) for c in re.findall(r'(?s)<t[dh].*?</t[dh]>', row)]


def mg(folder, sources):
    """One table for each model, ticks for the parts and one price for all of them."""
    page = (folder / 'html/mg.html').read_text(errors='ignore')
    out = []
    for name, body in re.findall(r'(?s)<div id="model-([^"]+)" class="tab-content[^"]*">(.*?</table>)', page):
        grid = list(cells_of(re.search(r'(?s)<table.*', body)[0]))
        heads = [re.match(r'(\d+)\**\s*/\s*([\d,]+) ?KM', c, re.I) for c in grid[0]]
        at = [i for i, m in enumerate(heads) if m]
        total = next(r for r in grid if re.match(r'Total Parts \+ Labour', r[0]))
        named = lambda rx: next(r for r in grid if re.match(rx, r[0], re.I))
        value = lambda row, i: sen(row[i]) if i < len(row) and re.search(r'\d', row[i]) else 0
        visits = []
        for i in at:
            if total[i] == 'N/A':
                continue  # Inside the free years, so there is no price to give.
            names = [part(r[0], 0) for r in grid[1:] if len(r) > i and r[i] == '✓']
            for p in names:
                p['sen'] = None
            parts = value(named('Total Parts Price'), i)
            if parts:
                names.append({'name': ALL_PARTS, 'job': None, 'sen': parts})
            km, months = int(heads[i][2].replace(',', '')), int(heads[i][1])
            visits.append(visit(km, months, sen(total[i]), names, value(named('Total Labour Charges'), i), value(named('SST'), i)))
        out.append(sheet(*cars.MG[name], visits, sources['mg'], None))
    return out


def gac(page, source):
    """Dots for the jobs, and a total with labour in it and tax not."""
    text = page.get_text()
    title = re.search(r'(?:GAC|AION) (?!PREV)[^\n]*', text)
    if not title:
        return None
    who = next((v for k, v in cars.GAC.items() if k in title[0].upper()), None)
    grid = table(words(page))
    if not who or not grid:
        return None
    total = next(r for r in grid['rows'] if 'Total Price' in r['label'])
    visits = []
    for k, km in enumerate(grid['km']):
        jobs = []
        for r in grid['rows']:
            if r['cells'].get(k) == 'x':
                name = re.sub(r'^.*?\b(Change|Replace) ', '', r['label'])
                if name != r['label']:
                    p = part(name, 0)
                    jobs.append({'name': p['name'], 'job': p['job'], 'sen': 0})
        v = visit(km, grid['months'][k], total['cells'][k], jobs)
        v.pop('loose', None)
        v.pop('off', None)
        v['parts'] = [{'name': p['name'], 'job': p['job']} for p in jobs]
        visits.append(v)
    out = sheet(*who, visits, source, printed_date(text), tax=False)
    if 'FREE' in title[0]:
        out['variant'] = ', '.join(x for x in (out.get('variant'), 'with free services') if x)
    return out


def zeekr(page, number, source):
    """Two or three tables on a page, one under the other, one for each version."""
    found = words(page)
    tops = sorted(w[2] for w in found if w[3] == '20,000km' or (w[3].startswith('20,000') and mid(w) < 320))
    out = []
    for i, top in enumerate(tops):
        end = tops[i + 1] - 8 if i + 1 < len(tops) else 10_000
        band = [w for w in found if top - 4 <= w[2] < end]
        head = [w for w in band if w[2] < top + 4]
        # Some pages set the number and its `km` apart, or run them together oddly, so
        # the columns are the eight totals and the eight years they stand under.
        years = sorted((mid(w), int(w[3][0])) for w in band if re.fullmatch(r'[1-8](st|nd|rd|th)', w[3]))
        if len(years) != 8:
            return None
        at = [x + 7 for x, _ in years]
        gap = min(b - a for a, b in zip(at, at[1:]))
        lines = rows([w for w in band if w[2] > max(w[2] for w in head) + 14], 3)
        label = lambda r: ' '.join(w[3] for w in r if mid(w) < at[0] - gap * 0.6)
        across = lambda r: {min(range(8), key=lambda k: abs(at[k] - mid(w))): w[3] for w in r if mid(w) > at[0] - gap * 0.6}
        prices = lambda key: {k: sen(v) for k, v in across(next(r for r in lines if label(r).startswith(key))).items() if NUMBER.match(v)}
        totals, parts, labour, tax = (prices(k) for k in ('TOTAL', 'Part Cost', 'Labour Cost', 'SST'))
        items = []
        for r in lines:
            m = re.search(r'([\d,]+\.\d\d) (\d+) [\d.]+$', label(r))
            if m:
                name = label(r)[: m.start()].strip() or 'Reducer Lubricant Oil Replacement (1L)'
                items.append((part(re.sub(r' Replacement', '', name).strip(' -'), sen(m[1]) * int(m[2])), {k for k, v in across(r).items() if v in MARKS}))
        visits = []
        for k in sorted(totals):
            if totals[k]:
                mine = [p for p, due in items if k in due]
                visits.append(visit((k + 1) * 20_000, (k + 1) * 12, totals[k], mine, labour.get(k, 0), tax.get(k, 0)))
        if (number, i) in cars.ZEEKR:
            out.append(sheet(*cars.ZEEKR[number, i], visits, source, None))
    return out


def kawasaki(found, source, scale=1.0):
    """Read from a picture. A figure counts when two of three agree: the lines, the
    parts total, and the total."""
    clean = lambda text: re.sub(r'[^\x20-\x7e]', '', text)
    found = [(a, b, y, clean(t)) for a, b, y, t in found if clean(t)]
    lines = rows(found, 12 * scale)
    text = [' '.join(w[3] for w in r) for r in lines]
    code = next((m for t in text if (m := re.search(r'\(((?:EL|ZX|EX|ER|ZR|LZ|LE|KLE|EN)[A-Z0-9]{3,6})\)', t))), None)
    who = cars.KAWASAKI.get(code[1]) if code else None
    if not who:
        return None
    money = lambda r: [(mid(w), int(re.sub(r'\D', '', w[3]))) for w in r if re.fullmatch(r'[\d.,]*\d[.,]\d\d', w[3])]
    total = next(r for r, t in zip(lines, text) if t.startswith('Total Retail'))
    at = [x for x, _ in money(total)]
    if len(at) != 5:
        at = [x for x, _ in money(next(r for r, t in zip(lines, text) if re.match(r'Oil filter', t, re.I)))][-5:]
    if len(at) != 5:
        return None
    near = lambda x: min(range(5), key=lambda k: abs(at[k] - x))
    gap = min(b - a for a, b in zip(at, at[1:]))
    across = lambda r: {near(x): v for x, v in money(r) if x > at[0] - gap * 0.5}
    start = next(i for i, t in enumerate(text) if t.startswith('Parts Desc'))
    items, sums, labour, printed = [], {}, {}, {}
    for r, t in zip(lines[start + 1 :], text[start + 1 :]):
        got = across(r)
        if re.match(r'Parts RR', t, re.I):
            sums = got
        elif re.match(r'Labour', t):
            labour = got
        elif t.startswith('Total Retail'):
            printed = got
            break
        elif got:
            name = ' '.join(w[3] for w in r if w[1] < at[0] * 0.3)
            items.append((name, got))
    due = {}
    for r in lines[:start]:
        for w in r:
            m = re.fullmatch(r'(\d{1,2}),000km', w[3])
            if m:
                due[int(m[1]) * 1000] = near(mid(w) + gap * 0.3)
    visits = []
    for km, k in sorted(due.items()):
        mine = [part(name, got[k]) for name, got in items if k in got]
        added = sum(p['sen'] for p in mine) + labour.get(k, 0)
        says = [added, printed.get(k), sums[k] + labour.get(k, 0) if k in sums else None]
        agreed = next((s for s in says if s and says.count(s) >= 2), None)
        if agreed:
            visits.append(visit(km, km // 1000, agreed, mine, labour.get(k, 0)))
    when = printed_date(' '.join(text))
    out = sheet(*who, visits, source, when, tax=False)
    out['kind'] = 'motorcycle'
    return out if len(visits) == len(due) == 9 else None


# --- Plans -------------------------------------------------------------------


def plan(make, model, name, price, source, **more):
    return {'make': make, 'model': model, 'name': name, 'sen': price, 'source': source, **{k: v for k, v in more.items() if v is not None}}


def mazda(folder, sources):
    """Four services for the sixth and seventh years, after the free ones."""
    page = (folder / 'html/mazda.html').read_text(errors='ignore')
    assert re.search(r'additional four \(4\) services', page) and re.search(r'140,000 ?km', page)
    # `Still within the 5 years`, or `registered between 1st January 2021 to ...`.
    since = int(re.search(r'registered between\D+\d+\D+(20\d\d)', text_of(page))[1])
    out = []
    for grid in re.findall(r'(?s)<table.*?</table>', page):
        if 'Engine Capacity' not in grid:
            continue
        price, left = None, 0
        diesel = bool(out)  # The petrol table stands first, the diesel one after it.
        for row in re.findall(r'(?s)<tr.*?</tr>', grid)[1:]:
            tds = re.findall(r'(?s)<td([^>]*)>(.*?)</td>', row)
            if len(tds) > 2:
                price = sen(text_of(tds[2][1]))
                left = int((re.search(r'rowspan="(\d+)"', tds[2][0]) or [0, 1])[1])
            assert left > 0, row
            left -= 1
            model = text_of(tds[0][1]).replace('MAZDA', '').strip()
            engine = text_of(tds[1][1])
            name = engine.replace('(TURBO)', 'turbo').replace('(', '').replace(')', '')
            sizes = re.findall(r'\d\.\d', engine)
            out.append(plan('mazda', model, name + (' diesel' if diesel else ''), price, sources['mazda'], services=4, fromKm=100_000, toKm=140_000, months=84, only='beforeFreeEnds', **{'from': since},
                cc=int(float(sizes[0]) * 1000) if len(sizes) == 1 else None, power='diesel' if diesel else 'petrol',
                jobs=['engine_oil', 'oil_filter', 'cabin_filter', 'brake_fluid']))
    return out


BYD_JOBS = [('ev_gear_oil', 'Reducer Oil'), ('cabin_filter', 'Air Conditioning Filter'), ('brake_fluid', 'Brake Fluid'), ('ev_coolant', 'Coolant'), ('aircon', 'Refrigerant'), ('alignment', 'Tyre Alignment'), ('wipers', 'Wiper Blades'), ('battery', '12V Battery'), ('brake_pads', 'Brake Pads')]


def byd(folder, sources):
    page = (folder / 'html/byd.html').read_text(errors='ignore')
    assert 'Peninsular Malaysia, except Langkawi' in page
    out = []
    for block in re.split(r'(?=<div class="byd-cares-content" id="[a-z]+-sp">)', page)[1:]:
        title = text_of(re.search(r'(?s)<h1 class="big-title">(.*?)</h1>', block)[1])
        models = [m for k, m in cars.BYD.items() if k in title.upper()]
        base = []
        # Two versions side by side are printed again, one after the other, for a phone.
        block = re.sub(r'(?s)<div class="[^"]*" id="desktop">.*?(?=<div class="[^"]*" id="mobile">)', '', block)
        for kind, body in re.findall(r'(?s)<h1>\s*(Standard|Plus) Package\s*</h1>(.*?)(?=<h1>\s*(?:Standard|Plus) Package|$)', block):
            jobs = [j for j, w in BYD_JOBS if w in text_of(re.split(r'(?i)Include:|Additional', body, maxsplit=1)[-1])]
            if kind == 'Standard':
                base = jobs
            seen = set()
            version = ''
            for bit in re.findall(r'(?s)<h\d[^>]*>.*?</h\d>|<p[^>]*>.*?</p>|<div[^>]*id="title">.*?</div>', body):
                t = text_of(bit)
                if t in ('Premium', 'Performance'):
                    version = t
                elif m := re.fullmatch(r'(\d) Years or ([\d,]+) km', t):
                    span = (int(m[1]) * 12, int(m[2].replace(',', '')))
                elif (m := re.fullmatch(r'RM ([\d,]+)', t)) and (version, span) not in seen:
                    seen.add((version, span))
                    for model in models:
                        sold = 'Ultra' if model == 'Atto 3' and 'ATTO 3 ULTRA' in title.upper() else ''
                        out.append(plan('byd', model, ' '.join(x for x in (sold, version, kind) if x), sen(m[1]), sources['byd'], months=span[0], toKm=span[1],
                            region='mainland', jobs=base + [j for j in jobs if j not in base]))
    return out


def kia(folder, sources):
    page = text_of((folder / 'html/kia.html').read_text(errors='ignore'))
    assert 'less than 11 months old' in page and 'under 10,000 km' in page
    prices = page[page.index('Kia Maintenance Plan Pricing') : page.index('All information and illustrations')]
    out = []
    for model, name, years, price in re.findall(r'(Carnival|Sportage) ([\w.]+(?: HV)?) (\d) years RM([\d,]+\.\d\d)', prices):
        out.append(plan('kia', model, name.replace('2.2D', '2.2 diesel').replace('HV', 'hybrid'), sen(price), sources['kia'], months=int(years) * 12, only='new',
            cc=int(float(re.match(r'\d\.\d', name)[0]) * 1000), power='diesel' if name.endswith('D') else 'hybrid' if 'HV' in name else 'petrol'))
    return out


def subaru(folder, sources):
    """Two visits bought together. The dearer pair has the 40,000 km service in it."""
    import fitz

    page = fitz.open(folder / 'subaru/subarucare.pdf')[0]
    lines = [(r[0][2], ' '.join(w[3] for w in r)) for r in rows(words(page), 5)]
    priced = [(y, [sen(p) for p in re.findall(r'RM[\d,]+', t)]) for y, t in lines if len(re.findall(r'RM[\d,]+', t)) == 4]
    out = []
    for (y, prices), (old, first, last) in zip(priced[:2], (('older', None, 2017), ('onwards', 2018, None))):
        near = ' '.join(t for at, t in lines if abs(at - y) < 13)
        assert all(w in near for w in ('XV', 'Forester', old)), near
        for model in ('XV', 'Forester'):
            shift = model == 'Forester'  # Its new shape came a year after the XV's.
            for name, price, jobs in (('10,000 + 20,000 km', prices[0], ['engine_oil', 'oil_filter']), ('30,000 + 40,000 km', prices[1], ['engine_oil', 'oil_filter', 'air_filter', 'brake_fluid'])):
                out.append(plan('subaru', model, f'2.0, {name}', price, sources['subaru/subarucare.pdf'], services=2, months=12, toKm=20_000, cc=1995, noTax=True, date=printed_date(page.get_text()),
                    **{'from': first and first + shift, 'to': last and last + shift}, jobs=jobs))
    return out


def catalogue_plans(folder, sources):
    out = mazda(folder, sources) + byd(folder, sources) + kia(folder, sources) + subaru(folder, sources)
    # Wrong pages would still read as something, so hold them to what makes sense.
    assert all(50_000 <= p['sen'] <= 3_000_000 for p in out)
    return out
