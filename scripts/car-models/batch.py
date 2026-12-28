# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy", "opencv-python-headless", "playwright"]
# ///
"""Makes the 3D drawing of every vehicle described in `drawn/`, from the repo root.

    uv run scripts/car-models/batch.py [LOOK...] [--all] [--jobs 6]

Only what changed since last time is made again. Everything goes in `.car-models/code`.
"""

import argparse
import csv
import fcntl
import hashlib
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).parent
drawn = here / "drawn"
root = Path(".car-models/code")
KITS = {False: "kit.py", True: "bike.py"}
sys.path.insert(0, str(drawn))


def write(path, data):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, indent=2) + "\n")
    temp.replace(path)


def load(path, empty):
    return json.loads(path.read_text()) if path.exists() else empty


def make(looks, part):
    """One worker: draws and builds its share, and leaves what came of it in a file."""
    from review import run

    with open("packages/data/research/catalogue/looks.csv") as f:
        rows = {row["look"]: row for row in csv.DictReader(f)}
    sheets = root / "sheets"
    for bikes, kit in KITS.items():
        files = [
            str(drawn / f"{look}.json")
            for look in looks
            if bool(read(look).get("bike")) == bikes
        ]
        if files:
            subprocess.run(
                [sys.executable, str(drawn / kit), str(sheets), *files],
                check=True,
                stdout=subprocess.DEVNULL,
            )
    made, failures = run([rows[look] for look in looks], root)
    write(part, {"made": made, "failures": failures})


def read(look):
    from kit import read

    return read(drawn / f"{look}.json")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("looks", nargs="*")
    parser.add_argument("--all", action="store_true", help="Make them all again")
    parser.add_argument("--jobs", type=int, default=6)
    parser.add_argument("--part", type=Path, help=argparse.SUPPRESS)
    args = parser.parse_args()
    for name in ("sheets", "out", "parts"):
        (root / name).mkdir(exist_ok=True, parents=True)
    if args.part:
        make(args.looks, args.part)
        return

    # Two of these at once would write over each other's list of what is made.
    turn = open(root / "lock", "w")
    fcntl.flock(turn, fcntl.LOCK_EX)
    with open("packages/data/research/catalogue/looks.csv") as f:
        known = [row["look"] for row in csv.DictReader(f)]
    described = {path.stem for path in drawn.glob("*.json")}
    if described - set(known):
        parser.error(f"Not in the catalogue: {' '.join(sorted(described - set(known)))}")
    index = {entry["look"]: entry for entry in load(root / "index.json", [])}
    failures = load(root / "failures.json", {})
    # A change to one of the kits is no reason to make the others' vehicles again.
    shared = (here / "build.py").read_bytes()
    kits = {bikes: (drawn / name).read_bytes() for bikes, name in KITS.items()}
    kits[True] += (here / "motorcycle.py").read_bytes()

    def stamp(look):
        spec = read(look)
        code = shared + kits[bool(spec.get("bike"))]
        return hashlib.sha256(code + json.dumps(spec).encode()).hexdigest()[:16]

    origin, broken = {}, {}
    for look in described:
        # One that is half written, or `like` one that is not there, waits its turn.
        try:
            origin[look] = stamp(look)
        except (ValueError, OSError) as e:
            broken[look] = f"cannot be read: {e}"
    todo = [
        look
        for look in (args.looks or [look for look in known if look in described])
        if look in origin
        if args.all or args.looks or index.get(look, {}).get("from") != origin[look]
    ]
    jobs = max(1, min(args.jobs, len(todo) // 4 + 1))
    shares = [todo[i::jobs] for i in range(jobs)] if todo else []

    def work(item):
        """What came of a share. One bad description stops its worker, so the share is
        halved until that one is alone."""
        name, share = item
        part = root / "parts" / f"{name}.json"
        part.unlink(missing_ok=True)
        subprocess.run([sys.executable, __file__, *share, "--part", str(part)])
        result = load(part, None)
        if result is not None:
            return result
        if len(share) == 1:
            return {"made": {}, "failures": {share[0]: "its worker stopped"}}
        half = len(share) // 2
        one, two = work((f"{name}a", share[:half])), work((f"{name}b", share[half:]))
        return {key: {**one[key], **two[key]} for key in one}

    with ThreadPoolExecutor(max(jobs, 1)) as pool:
        for share, result in zip(shares, pool.map(work, enumerate(shares))):
            for look in share:
                index.pop(look, None)
                failures.pop(look, None)
            failures |= result["failures"]
            for look, entry in result["made"].items():
                index[look] = {**entry, "from": origin[look]}
    # A vehicle whose description is gone is gone.
    index = {look: entry for look, entry in index.items() if look in described}
    failures = {look: why for look, why in failures.items() if look in described} | broken
    write(root / "index.json", [index[look] for look in known if look in index])
    write(root / "failures.json", failures)
    print(f"{len(todo)} made, {len(index)} in all, {len(failures)} failed")
    for look, why in failures.items():
        print(f"  {look}: {why}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
