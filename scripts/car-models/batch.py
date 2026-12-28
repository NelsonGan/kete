# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy", "opencv-python-headless", "mcp>=1.12,<2","playwright"]
# ///
"""Run from the repo root. All mutable data, including attempts, stays in .car-models."""

import argparse
import asyncio
import csv
import json
import shutil
import sys
import time
from pathlib import Path

sys.dont_write_bytecode = True
from build import BIKES, generate, request

root = Path(".car-models")
sheets = root / "sheets"
out = root / "out"
review = root / "review"


def write(path, data):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, indent=2) + "\n")
    temp.replace(path)


def select(start, count, bikes, priority=()):
    with open("packages/data/research/catalogue/looks.csv") as f:
        rows = list(csv.DictReader(f))
    lookup = {row["look"]: row for row in rows}
    # A priority look is additional to the requested catalogue span.
    ids = dict.fromkeys(
        [*priority, *(row["look"] for row in rows[start - 1 : start - 1 + count])]
    )
    selected = [lookup[key] for key in ids]
    need = max(0, bikes - sum(row["body"] in BIKES for row in selected))
    candidates = [
        row
        for row in rows[start - 1 + count :]
        if row["body"] in BIKES and row["look"] not in ids
    ]
    return selected + candidates[:need]


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", type=int, default=1)
    parser.add_argument("--count", type=int, default=40)
    parser.add_argument("--bikes", type=int, default=8)
    parser.add_argument("--jobs", type=int, default=3)
    parser.add_argument("--sources-only", action="store_true")
    parser.add_argument(
        "--priority",
        nargs="*",
        default=[],
        help="Additional catalogue ids to draw first",
    )
    parser.add_argument(
        "--offline", action="store_true", help="Only bake already generated sheets"
    )
    parser.add_argument("--rebuild", action="store_true")
    parser.add_argument("--contact", type=Path)
    parser.add_argument(
        "--reject",
        nargs="*",
        default=[],
        help="Regenerate these visually rejected looks within the attempt cap",
    )
    parser.add_argument(
        "--directions",
        type=Path,
        help="JSON object of additional styling cues keyed by look",
    )
    args = parser.parse_args()
    directions = json.loads(args.directions.read_text()) if args.directions else {}
    if min(args.start, args.count, args.jobs) < 1 or args.bikes < 0:
        parser.error("Invalid batch range")
    for d in [sheets, out, review]:
        d.mkdir(exist_ok=True, parents=True)
    rows = select(args.start, args.count, args.bikes, args.priority)
    if not args.offline and not args.reject:
        write(root / f"batch-{args.start}.json", rows)
    stop = asyncio.Event()
    lock = asyncio.Semaphore(args.jobs)
    index = root / "index.json"
    finished = (
        {x["look"] for x in json.loads(index.read_text())} if index.exists() else set()
    )
    for row in rows:
        name = row["look"]
        if not name or not all(c.isalnum() or c in "-_" for c in name):
            parser.error(f"Invalid look id {name!r}")
    if len({row["look"] for row in rows}) != len(rows):
        parser.error("Duplicate look id")

    async def one(row, replace):
        name = row["look"]
        async with lock:
            if stop.is_set():
                return
            if (
                name in finished
                and name not in args.reject
                and not args.rebuild
                and all((out / f"{name}.{ext}").exists() for ext in ("kcar", "webp"))
            ):
                return
            path = sheets / f"{name}.png"
            record = sheets / f"{name}.json"
            attempts = json.loads(record.read_text()) if record.exists() else []
            if replace and len(attempts) >= 3:
                print(f"{name}: generation cap reached", flush=True)
            if (replace or not path.exists()) and len(attempts) < 3:
                start = time.monotonic()
                req = request(row, len(attempts) + 1)
                if name in directions:
                    req["prompt"] += " " + directions[name]
                log = {"request": req, "row": row}
                print("start", name, flush=True)
                try:
                    src = await generate(req)
                    shutil.copyfile(src, path.with_suffix(".tmp"))
                    if replace and path.exists():
                        # Keep the accepted source available until a replacement
                        # has actually arrived, even when quota stops a batch.
                        shutil.copyfile(
                            path, sheets / f"{name}.attempt-{len(attempts)}.png"
                        )
                    path.with_suffix(".tmp").replace(path)
                except (ExceptionGroup, RuntimeError, OSError, ValueError) as exc:
                    error = repr(exc)
                    log["error"] = error[-1000:]
                    if any(
                        x in error.lower()
                        for x in (
                            "quota",
                            "429",
                            "rate limit",
                            "usage limit",
                            "too many requests",
                            "credit",
                        )
                    ):
                        stop.set()
                log["seconds"] = round(time.monotonic() - start, 2)
                attempts.append(log)
                write(record, attempts)
                print(name, log.get("error", "ok"), log["seconds"], flush=True)

    def reject(name):
        source = sheets / f"{name}.png"
        record = sheets / f"{name}.json"
        if not source.exists() or not record.exists():
            return
        n = len(json.loads(record.read_text()))
        if n < 3:
            source.rename(sheets / f"{name}.attempt-{n}.png")
            finished.discard(name)
        else:
            print(f"{name}: generation cap reached", flush=True)

    for cycle in range(3):
        if not args.offline:
            await asyncio.gather(
                *(one(row, cycle == 0 and row["look"] in args.reject) for row in rows)
            )
        if stop.is_set():
            # Save completed images even when the provider stops mid-batch.
            # Do not consume another image request until the next invocation.
            if not args.sources_only:
                from review import run

                await asyncio.to_thread(
                    run, rows, root, write, args.rebuild, args.contact
                )
            print("Quota or rate limit, stopping")
            sys.exit(2)
        if args.sources_only:
            break
        from review import run

        failures = await asyncio.to_thread(
            run, rows, root, write, args.rebuild, args.contact
        )
        if args.offline:
            break
        pending = []
        for row in rows:
            name = row["look"]
            record = sheets / f"{name}.json"
            attempts = json.loads(record.read_text()) if record.exists() else []
            if name not in finished and not (sheets / f"{name}.png").exists():
                failures[name] = attempts[-1].get("error", "Missing image")
            if name in failures and len(attempts) < 3:
                pending.append(name)
        write(root / "failures.json", failures)
        if not pending or cycle == 2:
            break
        for name in pending:
            reject(name)


if __name__ == "__main__":
    asyncio.run(main())
