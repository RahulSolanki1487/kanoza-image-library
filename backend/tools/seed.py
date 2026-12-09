"""Uploads backend/sample-images to a storage emulator (or a real account you own) so the cloud providers have something to list.

    python backend/tools/seed.py azure   # AZURE_STORAGE_CONNECTION_STRING, AZURE_CONTAINER (default "images"); Azurite works
    python backend/tools/seed.py s3      # S3_BUCKET, S3_REGION, S3_ENDPOINT_URL (MinIO); AWS credentials from the usual places

Needs the matching package (`pip install azure-storage-blob` or `pip install boto3`). This is the only write path in the
repo, kept out of the backends on purpose: they stay read-only.
"""
import mimetypes
import os
import sys
from pathlib import Path

SAMPLES = Path(__file__).resolve().parent.parent / "sample-images"


def files():
    for path in sorted(p for p in SAMPLES.rglob("*") if p.is_file()):
        yield path, path.relative_to(SAMPLES).as_posix(), mimetypes.guess_type(path.name)[0] or "application/octet-stream"


def seed_azure() -> None:
    from azure.core.exceptions import ResourceExistsError
    from azure.storage.blob import BlobServiceClient, ContentSettings

    service = BlobServiceClient.from_connection_string(os.environ["AZURE_STORAGE_CONNECTION_STRING"])
    container = service.get_container_client(os.environ.get("AZURE_CONTAINER", "images"))
    try:
        container.create_container()
    except ResourceExistsError:
        pass
    for path, key, content_type in files():
        container.upload_blob(key, path.read_bytes(), overwrite=True, content_settings=ContentSettings(content_type=content_type))
        print("uploaded", key)


def seed_s3() -> None:
    import boto3
    from botocore.exceptions import ClientError

    bucket = os.environ["S3_BUCKET"]
    client = boto3.client("s3", region_name=os.environ.get("S3_REGION"), endpoint_url=os.environ.get("S3_ENDPOINT_URL") or None)
    try:
        client.head_bucket(Bucket=bucket)
    except ClientError:
        client.create_bucket(Bucket=bucket)
    for path, key, content_type in files():
        client.put_object(Bucket=bucket, Key=key, Body=path.read_bytes(), ContentType=content_type)
        print("uploaded", key)


if __name__ == "__main__":
    targets = {"azure": seed_azure, "s3": seed_s3}
    if len(sys.argv) != 2 or sys.argv[1] not in targets:
        sys.exit(__doc__)
    targets[sys.argv[1]]()
