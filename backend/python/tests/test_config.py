from pathlib import Path

import pytest

from app.config import Settings
from app.stores.local import LocalImageStore
from app.wiring import PROVIDERS, build_store


def test_defaults():
    s = Settings.from_env({})
    assert (s.provider, s.page_size, s.access_mode, s.signed) == ("local", 24, "public", False)


def test_reads_the_environment():
    s = Settings.from_env({
        "STORAGE_PROVIDER": "S3", "S3_BUCKET": "b", "S3_REGION": "eu-west-1", "S3_ENDPOINT_URL": "http://minio:9000",
        "PAGE_SIZE": "50", "CORS_ORIGINS": "http://a.test, http://b.test", "ACCESS_MODE": "Signed", "LOCAL_ROOT": "/data",
    })
    assert (s.provider, s.s3_bucket, s.s3_region, s.s3_endpoint_url, s.page_size) == ("s3", "b", "eu-west-1", "http://minio:9000", 50)
    assert s.cors_origins == ("http://a.test", "http://b.test") and s.signed and s.local_root == Path("/data")


def test_builds_the_local_store():
    assert isinstance(build_store(Settings(local_root=Path("."))), LocalImageStore)


def test_unknown_provider_says_what_is_available():
    with pytest.raises(ValueError, match="Unknown STORAGE_PROVIDER 'ftp'.*local"):
        build_store(Settings(provider="ftp"))


@pytest.mark.parametrize("provider, variable", [("azure", "AZURE_STORAGE_CONNECTION_STRING"), ("s3", "S3_BUCKET")])
def test_cloud_providers_name_the_missing_setting(provider, variable):
    with pytest.raises(ValueError, match=variable):
        build_store(Settings(provider=provider))


def test_every_documented_provider_is_registered():
    assert set(PROVIDERS) == {"local", "azure", "s3"}
