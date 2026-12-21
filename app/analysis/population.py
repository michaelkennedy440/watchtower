"""Population-level analyses that are valid at month / state precision. Descriptive, not causal."""
import calendar
import csv
import math
import random
from functools import lru_cache
from pathlib import Path

REF = Path(__file__).resolve().parent.parent / "reference" / "us_state_population.csv"


def chi2_sf(x: float, df: int) -> float:
    """P(chi-square_df >= x) via the regularized upper incomplete gamma Q(df/2, x/2)."""
    a, x = df / 2, x / 2
    if x <= 0:
        return 1.0
    if x < a + 1:  # series for P, then complement
        term = total = 1.0 / a
        n = a
        for _ in range(500):
            n += 1
            term *= x / n
            total += term
            if abs(term) < abs(total) * 1e-14:
                break
        return 1.0 - total * math.exp(-x + a * math.log(x) - math.lgamma(a))
    tiny = 1e-300  # continued fraction (modified Lentz) for Q
    b = x + 1 - a
    c, d = 1 / tiny, 1 / b
    h = d
    for i in range(1, 500):
        an = -i * (i - a)
        b += 2
        d = an * d + b
        d = tiny if abs(d) < tiny else d
        c = b + an / c
        c = tiny if abs(c) < tiny else c
        d = 1 / d
        delta = d * c
        h *= delta
        if abs(delta - 1) < 1e-14:
            break
    return math.exp(-x + a * math.log(x) - math.lgamma(a)) * h


def seasonality(counts: dict[tuple[int, int], int], min_records: int = 100, n_boot: int = 2000) -> dict:
    """counts: {(year, month): n}. Expected per month = each year's total spread by days-in-month, so
    year-to-year volume swings do not masquerade as seasonality."""
    total = sum(counts.values())
    if total < min_records:
        return {"status": "insufficient_data", "total": total, "min_records": min_records}
    observed = [0] * 12
    expected = [0.0] * 12
    years: dict[int, int] = {}
    per_year: dict[int, tuple[list[int], list[float]]] = {}
    for (y, m), n in counts.items():
        observed[m - 1] += n
        years[y] = years.get(y, 0) + n
        per_year.setdefault(y, ([0] * 12, [0.0] * 12))[0][m - 1] += n
    for y, t in years.items():
        ydays = 366 if calendar.isleap(y) else 365
        for m in range(1, 13):
            e = t * calendar.monthrange(y, m)[1] / ydays
            expected[m - 1] += e
            per_year[y][1][m - 1] += e
    # Year-block bootstrap: resample whole years, so wave years that dominate the counts widen the interval.
    rng, ys, boots = random.Random(0), list(per_year), []
    for _ in range(n_boot):
        o, e = [0] * 12, [0.0] * 12
        for y in rng.choices(ys, k=len(ys)):
            for i in range(12):
                o[i] += per_year[y][0][i]
                e[i] += per_year[y][1][i]
        boots.append([o[i] / e[i] if e[i] else 1.0 for i in range(12)])
    cis = []
    for i in range(12):
        col = sorted(b[i] for b in boots)
        cis.append([round(col[int(0.025 * n_boot)], 3), round(col[int(0.975 * n_boot) - 1], 3)])
    chi2 = sum((o - e) ** 2 / e for o, e in zip(observed, expected))
    return {
        "status": "ok", "total": total, "years_used": len(years),
        "months": [
            {"month": m + 1, "name": calendar.month_abbr[m + 1], "observed": observed[m],
             "expected": round(expected[m], 1), "ratio": round(observed[m] / expected[m], 3),
             "ratio_ci95": cis[m]}
            for m in range(12)
        ],
        "chi2": round(chi2, 2), "df": 11, "p_value": chi2_sf(chi2, 11),
        "effect_size": round(math.sqrt(chi2 / (total * 11)), 4),  # Cramer's V-style, 0 = none
    }


@lru_cache
def _population() -> dict[str, dict[int, int]]:
    out: dict[str, dict[int, int]] = {}
    with open(REF, newline="") as fh:
        for r in csv.DictReader(fh):
            out.setdefault(r["state_code"], {})[int(r["year"])] = int(r["resident_population"])
    return out


def population(state: str, year: int) -> float | None:
    """Decennial census counts, linearly interpolated between census years. None outside 1910-2020."""
    pts = _population().get(state)
    if not pts:
        return None
    lo = year - year % 10
    if year not in pts and (lo not in pts or lo + 10 not in pts):
        return None
    if year in pts:
        return float(pts[year])
    return pts[lo] + (pts[lo + 10] - pts[lo]) * (year - lo) / 10


def per_capita(counts: dict[tuple[str, int], int], min_count: int = 20) -> dict:
    """counts: {(state, year): n}. Rate = reports per 100,000 person-years over the years with any records."""
    years = sorted({y for _, y in counts})
    states = sorted({s for s, _ in counts})
    rows, nat_n, nat_py = [], 0, 0.0
    for st in states:
        n = sum(v for (s, _), v in counts.items() if s == st)
        pops = [population(st, y) for y in years]
        if any(p is None for p in pops):
            continue
        py = sum(pops)
        rows.append({"code": st, "count": n, "person_years": round(py), "_n": n, "_py": py})
        nat_n += n
        nat_py += py
    if not rows:
        return {"status": "insufficient_data", "years": years}
    nat_rate = nat_n / nat_py * 1e5
    for r in rows:
        rate = r["_n"] / r["_py"] * 1e5
        r["rate_per_100k_person_years"] = round(rate, 3)
        r["relative_to_national"] = round(rate / nat_rate, 3)
        if r["_n"] >= min_count:  # normal approximation to Poisson; unreliable for small counts
            half = 1.96 * math.sqrt(r["_n"]) / r["_py"] * 1e5
            r["ci95"] = [round(max(rate - half, 0), 3), round(rate + half, 3)]
        else:
            r["ci95"] = None
        del r["_n"], r["_py"]
    rows.sort(key=lambda r: -r["rate_per_100k_person_years"])
    return {
        "status": "ok", "years": years, "national_rate_per_100k_person_years": round(nat_rate, 3),
        "items": rows, "min_count_for_ci": min_count,
    }
