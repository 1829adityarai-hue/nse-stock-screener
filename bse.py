"""Read BSE's final cash-market UDiFF file independently of NSE."""
import csv
import io
import math
import time
from datetime import date, timedelta
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = "https://www.bseindia.com/download/BhavCopy/Equity/"


def parse(raw, day):
    records = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    required = set("TradDt FinInstrmId TckrSymb ClsPric PrvsClsgPric TtlTradgVol TtlTrfVal".split())
    if not required.issubset(records.fieldnames or []):
        raise ValueError(f"Unexpected BSE columns: {str(records.fieldnames)[:400]}")
    rows = []
    for r in records:
        if date.fromisoformat(r["TradDt"][:10]) != day:
            raise ValueError("BSE session date mismatch")
        if not r["ClsPric"].strip() or not r["TtlTradgVol"].strip():
            continue
        close = float(r["ClsPric"])
        prev = float(r["PrvsClsgPric"] or 0)
        vol = int(float(r["TtlTradgVol"]))
        value = float(r["TtlTrfVal"]) / 1e7 if r["TtlTrfVal"].strip() else None
        if not all(math.isfinite(x) for x in (close, prev, vol)) or (value is not None and not math.isfinite(value)):
            raise ValueError("Non-finite BSE value")
        if vol > 0:
            label = (r["TckrSymb"].strip() + " · " + r["FinInstrmId"].strip()).strip()
            rows.append([label, close, (close-prev)*100/prev if prev > 0 else None, vol, value, None])
    if len(rows) < 100:
        raise ValueError("Incomplete BSE report")
    return rows


def latest(today):
    for offset in range(12):
        day = today - timedelta(days=offset)
        url = ROOT + f"BhavCopy_BSE_CM_0_0_0_{day:%Y%m%d}_F_0000.CSV"
        req = Request(url, headers={"User-Agent":"Mozilla/5.0", "Referer":"https://www.bseindia.com/"})
        for attempt in range(2):
            try:
                with urlopen(req, timeout=40) as response:
                    raw = response.read()
                    if raw.lstrip().startswith(b"<"):
                        print(f"BSE {day}: received a web page instead of a CSV. {raw[:120]!r}")
                        break
                    rows = parse(raw, day)
                print(f"BSE {day}: {len(rows)} traded instruments")
                return {"date":day.isoformat(), "source":url, "rows":rows}
            except HTTPError as err:
                if err.code in (404,410):
                    break
                if err.code < 500 or attempt:
                    raise
                time.sleep(3)
    raise RuntimeError("No recent BSE final report")
