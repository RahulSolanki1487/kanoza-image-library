from datetime import datetime, timedelta, timezone

from .cloud import RawObject, RawPage


class AzureGateway:
    """ObjectGateway over azure-storage-blob. Use a read-only identity (Storage Blob Data Reader or a list+read SAS)."""

    def __init__(self, connection_string: str, container: str) -> None:
        from azure.storage.blob import BlobServiceClient  # imported here so the other stores need no Azure package

        service = BlobServiceClient.from_connection_string(connection_string)
        self._container = service.get_container_client(container)
        self._account_name = service.account_name
        self._account_key = getattr(service.credential, "account_key", None)

    def list(self, prefix: str, cursor: str | None, limit: int) -> RawPage:
        pager = self._container.walk_blobs(name_starts_with=prefix or None, delimiter="/", results_per_page=limit).by_page(
            continuation_token=cursor
        )
        page = next(pager)
        prefixes, objects = [], []
        for item in page:
            if hasattr(item, "size"):
                objects.append(self._raw(item))
            else:
                prefixes.append(item.name)
        return RawPage(prefixes, objects, getattr(pager, "continuation_token", None) or None)

    def head(self, path: str) -> RawObject | None:
        from azure.core.exceptions import ResourceNotFoundError

        try:
            return self._raw(self._container.get_blob_client(path).get_blob_properties(), path)
        except ResourceNotFoundError:
            return None

    def url(self, path: str, expires_in: timedelta | None) -> str:
        client = self._container.get_blob_client(path)
        if expires_in is None:
            return client.url
        from azure.storage.blob import BlobSasPermissions, generate_blob_sas

        token = generate_blob_sas(
            account_name=self._account_name,
            container_name=self._container.container_name,
            blob_name=path,
            account_key=self._account_key,
            permission=BlobSasPermissions(read=True),
            expiry=datetime.now(timezone.utc) + expires_in,
        )
        return f"{client.url}?{token}"

    @staticmethod
    def _raw(item, name: str | None = None) -> RawObject:
        metadata = {}
        tier = getattr(item, "blob_tier", None)
        if tier:
            metadata["accessTier"] = str(tier)
        etag = getattr(item, "etag", None)
        if etag:
            metadata["etag"] = str(etag).strip('"')
        settings = getattr(item, "content_settings", None)
        return RawObject(
            path=name or item.name,
            size=getattr(item, "size", None),
            modified=getattr(item, "last_modified", None),
            content_type=getattr(settings, "content_type", None),
            metadata=metadata,
        )


