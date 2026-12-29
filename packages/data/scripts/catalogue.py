# /// script
# requires-python = ">=3.11"
# dependencies = ["duckdb==1.5.0"]
# ///
"""uv run scripts/catalogue.py /path/to/jpj
JPJ vehicle registrations, data.gov.my, CC BY 4.0. Counts are registrations,
not active vehicles. Rank discounts older registrations, including used imports.
https://storage.data.gov.my/transportation/cars_{year}.parquet
https://storage.data.gov.my/transportation/motorcycles_{year}.parquet

The motorcycle input is the 2000–2026 maker/year count from the second
dataset, keyed by retail make (Sanyang Motors = SYM, QJMotor = QJ Motor,
Keeway Motor = Keeway). JPJ does not publish a motorcycle model breakdown.
generations.json consolidates cars.json and cars-extended.json with additional
page research. The source list and drawing notes stay out of the app bundle.
"""

import csv
import itertools
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "research" / "catalogue"


def read(name):
    return json.loads((DATA / name).read_text())


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


names = read("names.json")


def clean(make, model):
    model = model.strip()
    key = make + " " + model
    if model.lower() in ("others", "unknown", "") or key in names["drop"]:
        return None
    if key in names["models"]:
        return tuple(names["models"][key].split("|"))
    if make == "Chery" and model.startswith(("Jaecoo ", "Omoda ", "iCaur ")):
        return tuple(model.split(" ", 1))
    if make == "Naza" and model in [
        "Forte",
        "Sorento",
        "Picanto",
        "Spectra",
        "Carnival",
        "Sportage",
        "Optima",
    ]:
        return "Kia", model
    if make == "Porsche" and model.startswith("911 "):
        return make, "911"
    return names["makes"].get(make, make), model


def survival(age):
    return 0.97 ** min(age, 10) * 0.93 ** max(0, age - 10)


def registrations(folder):
    rows = duckdb.execute(
        """
        select maker, model, year(date_reg), type, colour, fuel, count(*)
        from read_parquet(?) group by all order by all
    """,
        [str(folder / "cars_*.parquet")],
    ).fetchall()
    latest = max(row[2] for row in rows)
    cars = defaultdict(
        lambda: {k: Counter() for k in ("years", "body", "paint", "fuel", "alias")}
    )
    colors = {
        "grey": "graphite",
        "titanium": "graphite",
        "gold": "yellow",
        "beige": "brown",
        "pink": "red",
        "maroon": "red",
        "purple": "blue",
    }
    for make, model, year, body, color, fuel, n in rows:
        pair = clean(make, model)
        if not pair:
            continue
        car = cars[pair]
        if pair != (make, model):
            car["alias"][make + " " + model] += n
        car["years"][year] += n
        car["body"][body] += n
        if color != "unknown":
            car["paint"][colors.get(color, color)] += n
        car["fuel"][fuel] += n
    for car in cars.values():
        car["n"] = car["years"].total()
        car["score"] = sum(n * survival(latest - y) for y, n in car["years"].items())
    return dict(
        sorted(
            ((k, v) for k, v in cars.items() if v["n"] >= 5),
            key=lambda item: (-item[1]["score"], item[0]),
        )
    )


def compact(values):
    return {k: v for k, v in values.items() if v is not None}


def engine(row):
    def thousand(key):
        return round(row[key] * 1000) if row.get(key) is not None else None

    e = {
        k: row.get(k)
        for k in (
            "label",
            "power",
            "cc",
            "grade",
            "kmPerL",
            "serviceKm",
            "serviceMonths",
            "drive",
            "oilKm",
        )
    }
    e.update(
        kw=row.get("motorKw"),
        tank=thousand("tankL"),
        battery=thousand("batteryKwh"),
        range=row.get("rangeKm"),
        ac=row.get("acKw"),
        dc=row.get("dcKw"),
    )
    if row.get("roadTaxClass"):
        e["saloon"] = row["roadTaxClass"] == "saloon"
    if not e["label"]:
        e["label"] = "EV" if e["power"] == "ev" else e["power"].title()
    return compact(e)


def short_years(counts):
    # Isolated imports and backdated records should not extend a high-volume model for decades.
    years = [y for y, n in counts.items() if n >= counts.total() * 0.002] or list(
        counts
    )
    return min(years), max(years)


def common(counts, default=None):
    return counts.most_common(1)[0][0] if counts else default


def fallback(car, body):
    first, last = short_years(car["years"])
    fuel = common(car["fuel"])
    power = (
        "ev"
        if fuel == "electric"
        else "hybrid"
        if "hybrid" in fuel
        else "diesel"
        if "diesel" in fuel
        else "petrol"
    )
    return [
        dict(
            name="",
            body=body,
            engines=[
                {
                    "label": power.upper() if power == "ev" else power.title(),
                    "power": power,
                    "saloon": common(car["body"]) == "motokar",
                }
            ],
            **{"from": first, "to": last},
        )
    ]


def catalogue(folder):
    cars = registrations(folder)
    latest = max(max(c["years"]) for c in cars.values())
    specs = read("generations.json")
    bodies = read("bodies.json")
    bikes = read("motorcycles.json")
    bike_rows = read("../motorcycles.json")
    makes, scores, models = {}, Counter(), []
    descriptions = read("features.json")
    looks = []

    def add(make, name, kind, n, score, rank, paint, gens, aliases):
        mid = slug(make)
        key = slug(make + " " + name)
        maker = makes.setdefault(mid, {"id": mid, "name": make, "kind": [], "n": 0})
        if kind not in maker["kind"]:
            maker["kind"].append(kind)
        maker["n"] += n
        scores[mid] += score
        model = {
            "id": key,
            "make": mid,
            "name": name,
            "kind": kind,
            "n": n,
            "rank": rank,
            "paint": paint,
            "gens": [],
        }
        if aliases:
            model["alias"] = " ".join(aliases)
        models.append(model)
        for index, gen in enumerate(gens, 1):
            look = gen.get("look", key + "-" + str(index))
            item = {k: v for k, v in gen.items() if k != "source"}
            item["look"] = look
            model["gens"].append(item)
            body = item["body"]
            cue = descriptions.get(look) or descriptions.get(key) or descriptions[body]
            # An engine sold with another roof has a drawing of its own.
            others = [e["look"] for e in item["engines"] if "look" in e]
            for drawing in [look, *others]:
                looks.append(
                    [
                        drawing,
                        make,
                        name,
                        item["name"],
                        item["from"],
                        item.get("to"),
                        body,
                        *item.get("dims", ["", "", ""]),
                        descriptions.get(drawing, cue),
                    ]
                )

    for (make, name), car in cars.items():
        key = slug(make + " " + name)
        body = bodies.get(key)
        if not body:
            raise ValueError(f"Assign a body in bodies.json for {make} {name}")
        gens = specs.get(key) or fallback(car, body)
        if key not in specs and gens[0]["to"] == latest:
            gens[0].pop("to")
        add(
            make,
            name,
            "car",
            car["n"],
            car["score"],
            len(models) + 1,
            common(car["paint"], "silver"),
            gens,
            sorted(car["alias"]),
        )

    registered = {m["id"] for m in models}
    additional = read("additional.json")
    for key, (make, name) in additional.items():
        if key in registered:
            continue
        add(make, name, "car", 0, 0, len(models) + 1, "white", specs[key], [])

    def bike_score(make):
        return sum(n * survival(latest - int(y)) for y, n in bikes[make].items())

    counted = set()
    groups = defaultdict(list)
    for row in bike_rows:
        groups[row["make"], row["model"]].append(row)
    ordered = sorted(
        groups,
        key=lambda pair: (
            -bike_score(pair[0]),
            -max(r["popularity"] for r in groups[pair]),
            pair,
        ),
    )
    for rank, (make, name) in enumerate(ordered, 1):
        gens = []
        for row in sorted(groups[make, name], key=lambda r: r["yearFrom"]):
            gens.append(
                compact(
                    {
                        "name": row["gen"] or "",
                        "from": row["yearFrom"],
                        "to": row["yearTo"],
                        "body": row["body"],
                        "engines": [engine(row)],
                    }
                )
            )
        for older, newer in itertools.pairwise(gens):
            if older.get("to", latest) >= newer["from"]:
                older["to"] = newer["from"] - 1
        add(make, name, "motorcycle", 0, 0, rank, "black", gens, [])
        if make not in counted:
            # JPJ publishes no bike model split. Never distribute the maker's total across bikes.
            counted.add(make)
            makes[slug(make)]["n"] += sum(bikes[make].values())
            if "car" not in makes[slug(make)]["kind"]:
                scores[slug(make)] = bike_score(make)

    with (DATA / "looks.csv").open("w", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(
            [
                "look",
                "make",
                "model",
                "generation",
                "from",
                "to",
                "body",
                "lengthMm",
                "widthMm",
                "heightMm",
                "features",
            ]
        )
        writer.writerows(looks)
    ordered_makes = sorted(
        makes.values(),
        key=lambda m: ("car" not in m["kind"], -scores[m["id"]], m["id"]),
    )
    return {"makes": ordered_makes, "models": models}


if __name__ == "__main__":
    result = catalogue(Path(sys.argv[1]))
    (ROOT / "src/catalogue.json").write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
