from app.ingest.base import SourceAdapter
from app.ingest.sources.uapdrop import UAPDropAdapter

# Real adapters are registered here only after their license_status is "verified".
REGISTRY: dict[str, type[SourceAdapter]] = {"uapdrop": UAPDropAdapter}
