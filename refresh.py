"""Build a static snapshot from the latest available official NSE report."""
import csv
import io
import json
import math
import subprocess
import bse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
ARCHIVE = "https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_{}.csv"


def number(value):
    if value in ("", "-"):
        return None
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError("Invalid market field")
    return result


def parse(raw, day):
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")), skipinitialspace=True)
    reader.fieldnames = [key.strip() for key in reader.fieldnames or []]
    required = set("SYMBOL SERIES DATE1 CLOSE_PRICE PREV_CLOSE TTL_TRD_QNTY TURNOVER_LACS DELIV_PER".split())
    if not required.issubset(reader.fieldnames):
        raise ValueError("Unexpected NSE report columns")
    rows = []
    seen = set()
    for record in reader:
        r = {k: v.strip() for k, v in record.items()}
        if r["SERIES"] != "EQ":
            continue
        if datetime.strptime(r["DATE1"], "%d-%b-%Y").date() != day:
            raise ValueError("Report date mismatch")
        symbol = r["SYMBOL"]
        if not symbol or symbol in seen:
            raise ValueError("Missing or repeated EQ symbol")
        seen.add(symbol)
        close, prev, volume, turnover, delivery = map(number, (r[k] for k in
            ("CLOSE_PRICE", "PREV_CLOSE", "TTL_TRD_QNTY", "TURNOVER_LACS", "DELIV_PER")))
        if None in (close, volume, turnover):
            raise ValueError("Missing price or activity")
        change = (close - prev) / prev * 100 if prev else None
        rows.append([symbol, close, change, volume, turnover / 100, delivery])
    if len(rows) < 100:
        raise ValueError("Incomplete EQ report")
    return rows


def main():
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    for offset in range(12):
        day = today - timedelta(days=offset)
        url = ARCHIVE.format(day.strftime("%d%m%Y"))
        try:
            with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as response:
                rows = parse(response.read(), day)
        except HTTPError as err:
            if err.code == 404:
                continue
            raise
        snapshot = {"date": day.isoformat(), "source": url, "rows": rows}
        reports = {"NSE": snapshot, "BSE": bse.latest(today)}
        subprocess.run(["node", str(ROOT / "publish.mjs")], cwd=ROOT,
                       input=json.dumps(reports, allow_nan=False), text=True, check=True)
        print(f"{day}: {len(rows)} EQ securities")
        return
    raise RuntimeError("No recent report available")


if __name__ == "__main__":
    main()
