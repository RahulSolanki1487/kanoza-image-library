import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from .images import DEFAULT_TYPES


@dataclass(frozen=True)
class Settings:
    provider: str = "local"
    local_root: Path = Path("../sample-images")
    azure_connection_string: str = ""
    azure_container: str = "images"
    s3_bucket: str = ""
    s3_region: str | None = None
    s3_endpoint_url: str | None = None
    page_size: int = 24
    cors_origins: tuple[str, ...] = ("http://localhost:5173",)
    access_mode: str = "public"  # "signed" makes cloud URLs time-limited
    image_types: str = DEFAULT_TYPES

    @property
    def signed(self) -> bool:
        return self.access_mode == "signed"

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Settings":
        e = os.environ if env is None else env
        defaults = cls()
        origins = tuple(o.strip() for o in e.get("CORS_ORIGINS", "").split(",") if o.strip())
        return cls(
            provider=e.get("STORAGE_PROVIDER", defaults.provider).lower(),
            local_root=Path(e.get("LOCAL_ROOT", str(defaults.local_root))),
            azure_connection_string=e.get("AZURE_STORAGE_CONNECTION_STRING", ""),
            azure_container=e.get("AZURE_CONTAINER", defaults.azure_container),
            s3_bucket=e.get("S3_BUCKET", ""),
            s3_region=e.get("S3_REGION") or None,
            s3_endpoint_url=e.get("S3_ENDPOINT_URL") or None,
            page_size=int(e.get("PAGE_SIZE", defaults.page_size)),
            cors_origins=origins or defaults.cors_origins,
            access_mode=e.get("ACCESS_MODE", defaults.access_mode).lower(),
            image_types=e.get("IMAGE_TYPES", defaults.image_types),
        )
