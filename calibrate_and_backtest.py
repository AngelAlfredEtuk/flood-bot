"""
Flood alert helper for the n8n project (standard library only).

1. CALIBRATE: for every new community in communities.csv (thresholds still 0;
   add --all to redo every row), download 2005-2025
   daily river discharge from the free Open-Meteo Flood API (GloFAS model),
   take each year's peak, and set three thresholds:
       watch   = 50th percentile of annual peaks  (~ a flood every 2 years)
       warning = 80th percentile                  (~ every 5 years)
       danger  = 95th percentile                  (~ every 20 years)
   The thresholds are written back into communities.csv.

2. BACKTEST: replay a past season (default 2022) day by day using the same
   rule as the n8n Code node, and report the first day each level would
   have been reached, so you can say "our system would have warned
   Lokoja N days before the 2022 peak".

Usage:
    python calibrate_and_backtest.py            # calibrate, then backtest 2022
    python calibrate_and_backtest.py --year 2024
"""
import csv
import http.client
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
CSV_PATH = HERE / "communities.csv"
FLOOD_API = "https://flood-api.open-meteo.com/v1/flood"


def get_json(url, timeout=300):
    """Fetch with retries: the free API slows down or refuses bursts of requests."""
    for attempt, wait in enumerate([0, 10, 30, 60, 120]):
        if wait:
            print(f"   ...retrying in {wait}s (attempt {attempt + 1})")
            time.sleep(wait)
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r:
                return json.load(r)
        except (OSError, http.client.HTTPException, json.JSONDecodeError) as e:
            last = e
            print(f"   request failed: {e}", flush=True)
    raise RuntimeError(f"Open-Meteo kept failing: {last}")


def fetch_discharge(lat, lon, start, end):
    url = (f"{FLOOD_API}?latitude={lat}&longitude={lon}"
           f"&daily=river_discharge&start_date={start}&end_date={end}")
    d = get_json(url)["daily"]
    return list(zip(d["time"], d["river_discharge"]))


def percentile(values, p):
    s = sorted(values)
    k = (len(s) - 1) * p / 100
    lo, hi = int(k), min(int(k) + 1, len(s) - 1)
    return s[lo] + (s[hi] - s[lo]) * (k - lo)


def level_for(q, row):
    """Same rule as the n8n 'Compute risk level' node."""
    if q >= float(row["danger_m3s"]):
        return 3
    if q >= float(row["warning_m3s"]):
        return 2
    if q >= float(row["watch_m3s"]):
        return 1
    return 0


def snap_to_river(row, radius=3, step=0.05):
    """The model grid is ~5 km, so a town's exact point can land on a small
    stream. Search nearby cells and keep the one with the largest flow
    (the main river). Prints the move so the team can sanity-check it."""
    lat0, lon0 = float(row["lat"]), float(row["lon"])
    pts = [(round(lat0 + i * step, 3), round(lon0 + j * step, 3))
           for i in range(-radius, radius + 1) for j in range(-radius, radius + 1)]
    lats = ",".join(str(p[0]) for p in pts)
    lons = ",".join(str(p[1]) for p in pts)
    url = (f"{FLOOD_API}?latitude={lats}&longitude={lons}"
           f"&daily=river_discharge&start_date=2024-08-01&end_date=2024-10-31")
    results = get_json(url, timeout=180)
    best, best_q = (lat0, lon0), -1
    for (la, lo), res in zip(pts, results):
        q = max((v or 0) for v in res["daily"]["river_discharge"])
        if q > best_q:
            best, best_q = (la, lo), q
    if best != (lat0, lon0):
        print(f"{row['community']:<12} snapped {lat0},{lon0} -> {best[0]},{best[1]} "
              f"(2024 peak {best_q:.0f} m3/s)")
        row["lat"], row["lon"] = str(best[0]), str(best[1])


def save(rows):
    with CSV_PATH.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def calibrate(rows, recalibrate_all=False):
    for row in rows:
        # Only new rows (thresholds still 0) are snapped and calibrated, so
        # re-running the script never drifts communities that are already set up.
        if not recalibrate_all and float(row["watch_m3s"] or 0) > 0:
            continue
        time.sleep(3)  # be gentle with the free API
        snap_to_river(row)
        series = fetch_discharge(row["lat"], row["lon"], "2005-01-01", "2025-12-31")
        peaks = {}
        for day, q in series:
            if q is None:
                continue
            y = day[:4]
            peaks[y] = max(peaks.get(y, 0), q)
        annual = list(peaks.values())
        row["watch_m3s"] = round(percentile(annual, 50))
        row["warning_m3s"] = round(percentile(annual, 80))
        row["danger_m3s"] = round(percentile(annual, 95))
        print(f"{row['community']:<12} peaks {min(annual):>8.0f}-{max(annual):>8.0f} m3/s  "
              f"-> watch {row['watch_m3s']}, warning {row['warning_m3s']}, danger {row['danger_m3s']}",
              flush=True)
        save(rows)  # keep progress if a later request fails


def backtest(rows, year, lead_days=7):
    print(f"\nBacktest {year}: forecast window = next {lead_days} days "
          "(uses observed model values as a perfect-forecast stand-in)")
    table = [f"# {year} replay\n",
             "Model values used as a perfect forecast, 7-day window. Days = warning before the peak.\n",
             "| Community | State | Peak date | WATCH | WARNING | DANGER |",
             "|---|---|---|---|---|---|"]
    for row in rows:
        time.sleep(1)
        series = fetch_discharge(row["lat"], row["lon"], f"{year}-06-01", f"{year}-12-31")
        qs = [q or 0 for _, q in series]
        peak_i = max(range(len(qs)), key=qs.__getitem__)
        first = {}
        for i in range(len(series)):
            window_max = max(qs[i:i + lead_days + 1])
            lvl = level_for(window_max, row)
            for l in range(1, lvl + 1):
                first.setdefault(l, i)
        names = {1: "WATCH", 2: "WARNING", 3: "DANGER"}
        parts = [f"{names[l]} {series[i][0]} ({peak_i - i}d before peak)"
                 for l, i in sorted(first.items())]
        print(f"{row['community']:<12} peak {qs[peak_i]:>8.0f} on {series[peak_i][0]} | "
              + ("; ".join(parts) if parts else "no alert"), flush=True)
        cell = lambda l: f"{series[first[l]][0][5:]} ({peak_i - first[l]} days)" if l in first else "none"
        table.append(f"| {row['community']} | {row['state']} | {series[peak_i][0][5:]} | "
                     f"{cell(1)} | {cell(2)} | {cell(3)} |")
    out = HERE / f"backtest_{year}.md"
    out.write_text("\n".join(table) + "\n", encoding="utf-8")
    print(f"Results table saved to {out.name}")


def main():
    year = int(sys.argv[sys.argv.index("--year") + 1]) if "--year" in sys.argv else 2022
    with CSV_PATH.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    calibrate(rows, recalibrate_all="--all" in sys.argv)
    save(rows)
    print(f"Thresholds saved to {CSV_PATH.name}")
    backtest(rows, year)


if __name__ == "__main__":
    main()
