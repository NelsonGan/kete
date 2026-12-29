"""Reads a price table out of a page by where each word sits.

A maker's sheet is a grid: kilometres along the top, parts down the side. The
column a price belongs to is the kilometre heading it stands under.
"""
import re

NUMBER = re.compile(r'^(?:RM)?-?\d[\d,]*(?:\.\d+)?\*{0,2}$')
MARKS = set('●√R✓•')
MONEY = re.compile(r'^[\d,]+\.\d\d$')
# Lines that head a part of the table, and are not the name of the row beneath.
TITLE = re.compile(r'(?i)unit price|^description|lubricants ?/|maintenance service( schedule)?$|^(compulsory|recommended) service(?!.*(fee|total))')


def sen(text):
    try:
        return round(float(text.replace('RM', '').replace(',', '').strip('*')) * 100)
    except ValueError:
        return None


def words(page):
    """(left, right, middle, text) for each word, the way the page is read."""
    import fitz

    found = []
    for x0, y0, x1, y1, text, *_ in page.get_text('words'):
        box = fitz.Rect(x0, y0, x1, y1) * page.rotation_matrix
        # Neighbouring prices can run together: RM391.30RM391.30.
        parts = re.findall(r'RM[\d,.]+', text) if text.count('RM') > 1 else [text]
        width = (box.x1 - box.x0) / len(parts)
        for i, part in enumerate(parts):
            found.append((box.x0 + width * i, box.x0 + width * (i + 1), (box.y0 + box.y1) / 2, part))
    return joined(found)


def joined(found):
    """Puts back together a price that was set one letter at a time."""
    out = []
    for w in sorted(found, key=lambda w: (round(w[2]), w[0])):
        last = out[-1] if out else None
        if (
            last
            and len(w[3]) == 1
            and re.fullmatch(r'[RM\d.,]+', last[3] + w[3])
            and (len(last[3]) == 1 or last[4])
            and abs(last[2] - w[2]) < 1.5
            and -1 < w[0] - last[1] < 1.6
        ):
            out[-1] = (last[0], w[1], last[2], last[3] + w[3], True)
        else:
            out.append((*w, False))
    return [w[:4] for w in out]


def rows(found, tolerance=4.0):
    out = []
    for w in sorted(found, key=lambda w: w[2]):
        near = out and w[2] - out[-1][-1][2] <= tolerance and w[2] - out[-1][0][2] <= tolerance * 1.6
        if near:
            out[-1].append(w)
        else:
            out.append([w])
    return [sorted(r) for r in out]


def mid(w):
    return (w[0] + w[1]) / 2


def headings(lines):
    """Rows that only count up: the kilometres and the months."""
    for i, line in enumerate(lines):
        numbers = []
        for w, after in zip(line, [*line[1:], None]):
            text = re.sub(r'(?i)k?m\*?$|k$|\*|,|/', '', w[3])
            if re.fullmatch(r'\d+(\.\d)?', text):
                # `12 months` is centred over its column, not the 12.
                named = after and re.match(r'(?i)(months?|mths?)$', after[3])
                numbers.append((float(text), (w[0] + after[1]) / 2 if named else mid(w)))
        # The 1,000 of "x 1,000 km" stands before the count.
        while len(numbers) > 1 and numbers[0][0] >= numbers[1][0]:
            numbers = numbers[1:]
        values = [n for n, _ in numbers]
        if len(values) >= 5 and all(a < b for a, b in zip(values, values[1:])):
            yield i, numbers, ' '.join(w[3] for w in line).lower()


def between(numbers):
    """A heading that was not read, or is misprinted, between two that were: 30 where 20
    and 40 stand two columns apart. Its prices still have to add up."""
    if len(numbers) < 5:
        return numbers
    steps = sorted(b[1] - a[1] for a, b in zip(numbers, numbers[1:]))
    wide = steps[len(steps) // 2]
    out = [numbers[0]]
    for number in numbers[1:]:
        value, x = out[-1]
        if abs((number[1] - x) - 2 * wide) < wide * 0.25:
            out.append(((value + number[0]) / 2, (x + number[1]) / 2))
        out.append(number)
    return out


def table(found, tolerance=4.0):
    lines = rows(found, tolerance)
    heads = list(headings(lines))[:3]
    far = next(((i, n) for i, n, _ in heads if n[-1][0] >= 1000), None)
    if not far:
        far = next(((i, n) for i, n, t in heads if re.search(r'km|mileage|odometer', t)), None)
    age = next(((i, n) for i, n, t in heads if (not far or i != far[0]) and n[-1][0] <= 300), None)
    if not far:
        return None
    far = (far[0], between(far[1]))
    kms = [n for n, _ in far[1]]
    kms = [round(n if kms[-1] >= 1000 else n * 1000) for n in kms]
    at = [x for _, x in far[1]]
    gap = min(b - a for a, b in zip(at, at[1:]))
    left = at[0] - gap * 0.62
    column = lambda w: min(range(len(at)), key=lambda k: abs(at[k] - mid(w)))
    months = [None] * len(at)
    for n, x in age[1] if age else []:
        k = min(range(len(at)), key=lambda k: abs(at[k] - x))
        # A month that stands between two columns belongs to neither.
        if abs(at[k] - x) < gap * 0.3:
            months[k] = int(n)
    body = [w for line in lines[max(far[0], age[0] if age else 0) + 1 :] for w in line if w[3] != 'RM']
    out, end = [], None
    for line in rows([w for w in body if mid(w) >= left], tolerance):
        cells = {}
        for w in line:
            k = column(w)
            if abs(at[k] - mid(w)) > gap * 0.8:
                if NUMBER.match(w[3]):
                    end = sen(w[3])
                continue
            if re.match(r'(?i)(foc|free|percuma)', w[3]):
                cells[k] = 0
            elif NUMBER.match(w[3]):
                cells[k] = sen(w[3])
            elif w[3] in MARKS:
                cells.setdefault(k, 'x')  # `R = Replace` under a price is a footnote.
        if cells:
            out.append({'y': sum(w[2] for w in line) / len(line), 'cells': cells, 'words': []})
    side = rows([w for w in body if mid(w) < left], tolerance * 0.75)
    side = [line for line in side if any(MONEY.match(w[3]) for w in line) or not TITLE.search(' '.join(w[3] for w in line))]
    priced = [line for line in side if any(MONEY.match(w[3]) for w in line)]
    if len(priced) >= 3:
        out = by_price(out, priced, tolerance)
    for line in side:
        y = sum(w[2] for w in line) / len(line)
        near = min(out, key=lambda r: abs(r['y'] - y), default=None)
        if near and abs(near['y'] - y) < 14 * max(1, tolerance / 4):
            near['words'] += line
    for row in out:
        ordered = [w for line in rows(row.pop('words'), tolerance * 0.75) for w in line]
        row['label'] = ' '.join(w[3] for w in ordered)
        row['money'] = [sen(w[3]) for w in ordered if MONEY.match(w[3])]
    return {'km': kms, 'months': months, 'rows': out, 'end': end}


def by_price(marks, priced, tolerance):
    """A sheet that prints each price once and dots where it is due: one row for each
    price, with the dots nearest to it, even when it is never due in this table."""
    out = [{'y': sum(w[2] for w in line) / len(line), 'cells': {}, 'words': []} for line in priced]
    for row in marks:
        dots = any(c == 'x' for c in row['cells'].values())
        near = min(out[: len(priced)], key=lambda r: abs(r['y'] - row['y']))
        if (dots and abs(near['y'] - row['y']) < 9) or abs(near['y'] - row['y']) < tolerance * 0.75:
            for k, cell in row['cells'].items():
                if cell != 'x' or k not in near['cells']:
                    near['cells'][k] = cell
        else:
            out.append(row)
    return sorted(out, key=lambda r: r['y'])


def role(label):
    if re.search(r'(?i)total parts? ?\+', label):
        return 'total'
    if re.search(r'(?i)\b(sst|service tax)\b', label):
        return 'tax'
    if re.search(r'(?i)total labou?r charges', label):
        return 'labour'
    if re.search(r'(?i)parts? ?(rrp|price|amount)|^parts\b|total part', label):
        return 'parts'
    if re.search(r'(?i)\btotal\b|maintenance (cost|fee)|items fee|grand total', label):
        return 'total'
    if re.search(r'(?i)\blabou?r\b', label):
        return 'labour'
    return 'item'
