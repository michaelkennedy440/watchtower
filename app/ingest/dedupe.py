import hashlib
import json

from app.ingest.normalize import Normalized


def content_hash(raw: dict) -> str:
    """Exact-duplicate key for a raw record, independent of key order."""
    return hashlib.sha256(json.dumps(raw, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def fingerprint(n: Normalized) -> str:
    """Coarse event key: same day, ~11km cell (or city), same shape.
    Used only to *link* probable cross-source duplicates, never to delete."""
    if n.latitude is not None:
        place = f"{round(n.latitude, 1)},{round(n.longitude, 1)}"
    else:
        place = f"{(n.country or '').lower()}|{(n.region or '').lower()}|{(n.city or '').lower()}"
    key = f"{n.observed_at.date().isoformat()}|{place}|{n.shape}"
    return hashlib.sha1(key.encode()).hexdigest()
