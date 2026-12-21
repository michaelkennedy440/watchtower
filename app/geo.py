"""US state resolution. Reference data only; unresolvable or ambiguous text yields None, never a guess."""
import re

STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
    "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts",
    "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana",
    "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico",
    "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma",
    "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
    "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington",
    "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming",
}
_NAME_TO_CODE = {v.lower(): k for k, v in STATES.items()}
# Whole-string spellings only (short forms are too ambiguous inside free text).
_WHOLE = {
    **{c.lower(): c for c in STATES},
    "d c": "DC", "washington d c": "DC", "washington dc": "DC", "dc": "DC",
    "ariz": "AZ", "colo": "CO", "tenn": "TN", "mass": "MA", "okla": "OK", "oklahom": "OK", "wash": "WA",
    "n m": "NM", "n y": "NY", "n j": "NJ", "s c": "SC", "w virginia": "WV", "t h": "HI",
}
# Abbreviations safe to recognise inside longer text.
_TOKEN_ABBREV = {"ariz": "AZ", "colo": "CO", "tenn": "TN", "okla": "OK", "mass": "MA"}
# 2-letter codes that are not common English words: safe to recognise inside longer text.
_SAFE_CODES = {c.lower(): c for c in STATES} | {}
for _w in ("in", "or", "me", "ok", "hi", "la", "de", "pa", "ma", "id", "al", "as", "dc"):
    _SAFE_CODES.pop(_w, None)
_PHRASES = sorted(_NAME_TO_CODE, key=len, reverse=True)  # longest first: "west virginia" before "virginia"


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", s.lower())).strip()


def resolve_us_state(*texts: str | None) -> str | None:
    """Return a USPS code if the first text that mentions exactly one state does so unambiguously."""
    for t in texts:
        if not t:
            continue
        s = _norm(t)
        if s in _WHOLE:
            return _WHOLE[s]
        if s.startswith("washington d c") or s.startswith("washington dc"):
            return "DC"
        found: set[str] = set()
        rest = f" {s} "
        for p in _PHRASES:
            if f" {p} " in rest:
                found.add(_NAME_TO_CODE[p])
                rest = rest.replace(f" {p} ", " ")
        for tok in rest.split():
            if tok in _TOKEN_ABBREV:
                found.add(_TOKEN_ABBREV[tok])
            elif tok in _SAFE_CODES:
                found.add(_SAFE_CODES[tok])
        if len(found) == 1:
            return found.pop()
        if len(found) > 1:
            return None  # ambiguous: do not fall back to another field
    return None
