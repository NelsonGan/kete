# /// script
# requires-python = ">=3.11"
# dependencies = ["pymupdf==1.26.*"]
# ///
"""uv run scripts/service-prices/fetch.py <empty folder>

Downloads what each maker publishes about its own service prices in Malaysia, from
the maker's or its distributor's own site and nowhere else. perodua.com, for one, is
a dealer: Perodua is perodua.com.my. Needs a Mac, for reading the sheets that draw
their figures as shapes. Then run read.py on the same folder.

Toyota's sheets carry the month in their address: see TOYOTA.
"""
import datetime
import json
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
AGENT = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36'}
TOYOTA = 'july-2026'
TOYOTA_MODELS = 'vios vios-hev yaris yaris-cross-hev corolla-altis corolla-cross corolla-cross-hev gr-corolla camry camry-hev prius chr hilux fortuner innova innova-zenix-hev veloz avanza rush sienta wish alphard vellfire harrier hiace gr-yaris gr-supra urban-cruiser'
ISUZU = 'https://pickuptruck.isuzu.net.my/wp-content/uploads/'
SUBARU = 'https://www.subaru.asia/my/assets/promos/aftersales/subarucare/info4.pdf'
ISUZU_SHEETS = """2023/04/Service-Maintenance-Package-D-Max-Single-Cab-3.0L-MT
2023/04/Service-Maintenance-Package-Isuzu-D-Max-Standard-1.9L-4x4-MT-2023
2023/04/Service-Maintenance-Package-Isuzu-D-Max-Premium-3.0l-4x4-AT-2023
2023/04/Service-Maintenance-Package-Isuzu-D-Max-X-Terrain-3.0L-4x4-AT-2023"""
PAGES = {
    'html/perodua.html': 'https://www.perodua.com.my/after-sales/service-maintenance',
    'html/honda.html': 'https://www.honda.com.my/aftersales/maintenance',
    'html/nissan.html': 'https://nissan.com.my/v2/service-schedule-pricing/',
    'html/mitsubishi.html': 'https://www.mitsubishi-motors.com.my/maintenance-schedule/',
    'html/chery.html': 'https://www.chery.my/after-sales/maintenance/',
    'html/oj.html': 'https://www.omodajaecoo.com.my/services',
    'html/gwm.html': 'https://www.gwm.com.my/en/exclusive-services',
    'html/volkswagen.html': 'https://www.volkswagen.com.my/volkswagen-service/service-pricing-guide',
    'html/mg.html': 'https://www.mgmalaysia.com/service/',
    'html/gac.html': 'https://gacmotor.com.my/service/',
    'html/zeekr.html': 'https://www.zeekrlife.com/en-my/service/',
    'html/kawasaki.html': 'https://kawasaki.com.my/maintenance-package',
    'html/mazda.html': 'https://mazda.com.my/mazda-extended-service-maintenance',
    'html/byd.html': 'https://byd.simemotors.my/byd-cares',
    'html/kia.html': 'https://www.kia.com/my/owners/service-maintenance/kia-maintenance-plan.html',
    'html/emas7.html': 'https://emas.proton.com/services-e-mas-7/',
    'html/emas5.html': 'https://emas.proton.com/services-e-mas-5/',
    'html/emasphev.html': 'https://emas.proton.com/services-e-mas-7-phev/',
    **{f'html/hyundai-{k}.html': f'https://www.hyundai.com/my/en/connect-to-service/maintenance/periodic-maintenance-service/{k}' for k in ('sedan', 'suv', 'mpv', 'ev')},
}


def get(url, form=None):
    body = urllib.parse.urlencode(form).encode() if form else None
    for attempt in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, body, AGENT), timeout=30).read()
        except urllib.error.URLError as error:
            # An old Python cannot speak to every maker's site. curl can.
            if 'SSL' in str(error):
                return subprocess.run(['curl', '-sL', '-m', '30', '-A', AGENT['User-Agent'], url], capture_output=True).stdout
            if getattr(error, 'code', None) == 404:
                return None
        except OSError:
            pass
    print('no answer from', url, file=sys.stderr)
    return None


def main():
    folder = Path(sys.argv[1]).resolve()
    for name in 'html perodua proton mitsu honda toyota nissan chery oj gwm hyundai volkswagen isuzu gac zeekr kawasaki subaru img'.split():
        (folder / name).mkdir(parents=True, exist_ok=True)
    pool = ThreadPoolExecutor(8)
    keep = lambda pair: (folder / pair[0]).write_bytes(get(pair[1]) or b'')
    list(pool.map(keep, PAGES.items()))
    page = lambda name: (folder / f'html/{name}.html').read_text(errors='ignore')
    found = lambda name, pattern: sorted(set(re.findall(pattern, page(name))))

    # Perodua and Proton answer from a picker rather than a document.
    api = 'https://www.perodua.com.my/cms/api.php?type='
    ask = lambda query: json.loads(get(api + query) or '{"data":null}')
    models = re.findall(r'<option value="([^"]+)">', page('perodua'))
    intervals = pool.map(lambda m: ask('sm_mileage_list&model=' + urllib.parse.quote(m))['data'] or [], models)
    pairs = [(m, x) for m, xs in zip(models, intervals) for x in xs]
    tables = pool.map(lambda p: ask(f"sm_table&id={p[1]['id']}"), pairs)
    (folder / 'perodua/all.json').write_text(json.dumps([{'model': m, 'interval': x, 'table': t} for (m, x), t in zip(pairs, tables)]))
    rows = 'https://www.proton.com/umbraco/delivery/api/v2/content?filter=contentType:procareService'
    total = json.loads(get(rows + '&take=1'))['total']
    list(pool.map(keep, [(f'proton/{n}.json', f'{rows}&skip={n}&take=1000') for n in range(0, total, 1000)]))

    # Mitsubishi's picker answers with the address of a document.
    ajax = 'https://www.mitsubishi-motors.com.my/wp-admin/admin-ajax.php'
    answer = lambda what, **form: json.loads(get(ajax, {'action': f'get_maintenance_schedule_{what}', **form}) or '{"data":{}}')
    html = page('mitsubishi')

    def sheets(model):
        return [
            [model, year, variant, answer('pdf', model=model, year=year, variant=variant)]
            for year in answer('year', model=model)['data'].get('years', [])
            for variant in answer('variants', model=model, year=year)['data'].get('variants', [])
        ]

    picked = re.findall(r'<option value="([^"]+)">', html[html.find('id="model"') : html.find('id="year"')])
    mitsubishi = [row for rows_ in pool.map(sheets, picked) for row in rows_]
    (folder / 'mitsu/all.json').write_text(json.dumps(mitsubishi))

    files = {f"mitsu/{r[3]['data']['pdf'].split('/')[-1]}": r[3]['data']['pdf'] for r in mitsubishi}
    add = lambda kind, site, urls: files.update({f"{kind}/{u.split('/')[-1]}": u if u.startswith('http') else site + u for u in urls})
    files.update({f'honda/{n}.pdf': f'https://www.honda.com.my/doc/maintenance/{n}' for n in found('honda', r'doc/maintenance/(\d+)')})
    base = f'https://www.toyota.com.my/content/dam/malaysia/price-list-maintenance-packages/periodic-maintenance/{TOYOTA}'
    files.update({f'toyota/{m}.pdf': f'{base}/{m}-{TOYOTA}.pdf' for m in TOYOTA_MODELS.split()})
    files.update({f"nissan/{re.sub(r'^NISSAN-Webchart-[0-9]+-[0-9]+-', '', u.split('/')[-1])}": 'https://nissan.com.my' + u for u in found('nissan', r'/v2/wp-content/uploads/[^"\'\s]+Webchart[^"\'\s]+\.pdf')})
    add('chery', 'https://www.chery.my', found('chery', r'[^"\'\s\\()]*Chery[-_]Service[^"\'\s\\()]+\.pdf'))
    add('oj', 'https://www.omodajaecoo.com.my', found('oj', r'/themes/[^"\'\s()]*Maintenance[^"\'\s()]*\.pdf'))
    add('gwm', 'https://www.gwm.com.my', found('gwm', r'/content/[^"\'\s()]*(?:-main|_maintenance)\.pdf'))
    add('volkswagen', 'https://www.volkswagen.com.my', [u for u in found('volkswagen', r'/dam/files/download/[^"\\\s]+?\.pdf') if not re.search('Spec-Sheet|Price-List', u)])
    for kind in ('sedan', 'suv', 'mpv', 'ev'):
        add('hyundai', 'https://www.hyundai.com', found(f'hyundai-{kind}', r'/content/dam/hyundai/my/en/data/marketing/maintenance/[^"\s]+?\.pdf'))
    add('gac', 'https://gacmotor.com.my', found('gac', r'/wp-content/uploads/[^"\'\s]+PMS[^"\'\s]*\.pdf'))
    add('kawasaki', '', [u.replace(' ', '%20') for u in found('kawasaki', r'https://cdn\.kawasaki\.com\.my/pdfs/maintenance-page/[^"]+\.pdf')])
    add('zeekr', '', [u.replace('\\u002F', '/').replace('\\/', '/') for u in found('zeekr', r'https?:[^"\'\s<>]+Service-Maintenance-Schedule-And-Pricing\.pdf')])
    files['subaru/subarucare.pdf'] = SUBARU
    files.update({f"isuzu/{s.split('/')[-1]}.pdf": f'{ISUZU}{s}.pdf' for s in ISUZU_SHEETS.split()})
    list(pool.map(keep, files.items()))

    sources = {'readOn': datetime.date.today().isoformat(), 'proton': 'https://www.proton.com/after-sales/procare'}
    sources |= {k: PAGES[f'html/{k}.html'] for k in ('perodua', 'emas7', 'emas5', 'emasphev', 'mg', 'mazda', 'byd', 'kia')}
    for name, url in files.items():
        if (folder / name).read_bytes()[:4] == b'%PDF':
            sources[name] = url
        else:
            print('no document at', url, file=sys.stderr)
    (folder / 'sources.json').write_text(json.dumps(sources, indent=1))
    pictures(folder, [n for n in sources if n.endswith('.pdf')])


def pictures(folder, names):
    """Reads the pages whose figures are drawn, from a picture of each. Nissan's twice,
    at two sizes, and once inverted for the white headings."""
    import fitz

    made = []
    for name in names:
        doc = fitz.open(folder / name)
        for i, page in enumerate(doc):
            nissan = name.startswith('nissan/')
            if not (nissan or name.startswith(('oj/', 'kawasaki/')) or len(page.get_text()) < 50):
                continue
            stem = f"{name.replace('/', '__')}#{i}"
            for mark, wide in (('a', 3000), ('b', 4200), ('c', 3000)) if nissan else (('a', 3000), ('b', 4200)) if name.startswith('kawasaki/') else (('a', 3000), ('b', 4200), ('c', 3600)):
                picture = page.get_pixmap(dpi=int(wide / page.rect.width * 72), colorspace=fitz.csGRAY if mark == 'c' else fitz.csRGB)
                if mark == 'c':
                    picture.invert_irect()
                picture.save(folder / f'img/{stem}.{mark}.png')
                made.append(folder / f'img/{stem}.{mark}.png')
    reader = folder / 'ocr'
    subprocess.run(['swiftc', '-O', HERE / 'ocr.swift', '-o', reader], check=True)
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(lambda some: subprocess.run([reader, *some], check=True), [made[i::15] for i in range(15) if made[i::15]]))


if __name__ == '__main__':
    main()
