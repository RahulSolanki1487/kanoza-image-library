"""Chooses the storage provider from settings. A new store is a new entry here, nothing else changes."""
from collections.abc import Callable

from .config import Settings
from .images import ImageFilter
from .stores.base import ImageStore
from .stores.cloud import CloudImageStore
from .stores.local import LocalImageStore


def _local(settings: Settings, image_filter: ImageFilter) -> ImageStore:
    return LocalImageStore(settings.local_root, image_filter)


def _azure(settings: Settings, image_filter: ImageFilter) -> ImageStore:
    from .stores.azure_gateway import AzureGateway

    if not settings.azure_connection_string:
        raise ValueError("STORAGE_PROVIDER=azure needs AZURE_STORAGE_CONNECTION_STRING.")
    gateway = AzureGateway(settings.azure_connection_string, settings.azure_container)
    return CloudImageStore(gateway, image_filter, signed=settings.signed)


def _s3(settings: Settings, image_filter: ImageFilter) -> ImageStore:
    from .stores.s3_gateway import S3Gateway

    if not settings.s3_bucket:
        raise ValueError("STORAGE_PROVIDER=s3 needs S3_BUCKET.")
    gateway = S3Gateway(settings.s3_bucket, settings.s3_region, settings.s3_endpoint_url)
    return CloudImageStore(gateway, image_filter, signed=settings.signed)


PROVIDERS: dict[str, Callable[[Settings, ImageFilter], ImageStore]] = {"local": _local, "azure": _azure, "s3": _s3}


def build_store(settings: Settings) -> ImageStore:
    try:
        factory = PROVIDERS[settings.provider]
    except KeyError:
        raise ValueError(f"Unknown STORAGE_PROVIDER '{settings.provider}'. Use one of: {', '.join(PROVIDERS)}.") from None
    return factory(settings, ImageFilter(settings.image_types))
