from datetime import timedelta

from .cloud import RawObject, RawPage


class S3Gateway:
    """ObjectGateway over boto3. Grant only s3:ListBucket and s3:GetObject. Set endpoint_url for MinIO and friends."""

    def __init__(self, bucket: str, region: str | None = None, endpoint_url: str | None = None) -> None:
        import boto3  # imported here so the other stores need no AWS package

        self._bucket = bucket
        self._client = boto3.client("s3", region_name=region, endpoint_url=endpoint_url)

    def list(self, prefix: str, cursor: str | None, limit: int) -> RawPage:
        args = {"Bucket": self._bucket, "Prefix": prefix, "Delimiter": "/", "MaxKeys": limit}
        if cursor:
            args["ContinuationToken"] = cursor
        response = self._client.list_objects_v2(**args)
        return RawPage(
            [p["Prefix"] for p in response.get("CommonPrefixes", [])],
            [
                RawObject(
                    path=o["Key"],
                    size=o.get("Size"),
                    modified=o.get("LastModified"),
                    metadata={k: v for k, v in {"storageClass": o.get("StorageClass"), "etag": o.get("ETag", "").strip('"')}.items() if v},
                )
                for o in response.get("Contents", [])
            ],
            response.get("NextContinuationToken"),
        )

    def head(self, path: str) -> RawObject | None:
        from botocore.exceptions import ClientError

        try:
            meta = self._client.head_object(Bucket=self._bucket, Key=path)
        except ClientError:
            return None
        return RawObject(
            path=path,
            size=meta.get("ContentLength"),
            modified=meta.get("LastModified"),
            content_type=meta.get("ContentType"),
            metadata={k: v for k, v in {"storageClass": meta.get("StorageClass"), "etag": meta.get("ETag", "").strip('"')}.items() if v},
        )

    def url(self, path: str, expires_in: timedelta | None) -> str:
        if expires_in is None:
            base = self._client.meta.endpoint_url.rstrip("/")
            return f"{base}/{self._bucket}/{path}" if "amazonaws.com" not in base else f"https://{self._bucket}.s3.amazonaws.com/{path}"
        return self._client.generate_presigned_url(
            "get_object", Params={"Bucket": self._bucket, "Key": path}, ExpiresIn=int(expires_in.total_seconds())
        )
