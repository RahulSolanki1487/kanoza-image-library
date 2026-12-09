from fastapi import FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings
from .files import file_response
from .paths import BadPath, normalize
from .service import ImageService
from .stores.base import FileSource, ImageStore, NotFound
from .wiring import build_store


def _number(value: str | None) -> int | None:
    """Leniently reads a query number: junk means "not given", never an error page."""
    try:
        return int(value) if value is not None else None
    except ValueError:
        return None


def create_app(settings: Settings | None = None, store: ImageStore | None = None) -> FastAPI:
    """Builds the app. Handlers parse input, call one service and return; the rules live in the service and stores."""
    settings = settings or Settings.from_env()
    store = store or build_store(settings)
    service = ImageService(store, settings.page_size)
    app = FastAPI(title="Kanoza Image Library API", docs_url=None, redoc_url=None)
    app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins), allow_methods=["GET", "OPTIONS"], allow_headers=["*"], allow_credentials=True)

    @app.exception_handler(BadPath)
    async def bad_path(_: Request, error: BadPath) -> JSONResponse:
        return JSONResponse({"error": str(error)}, status_code=400)

    @app.exception_handler(NotFound)
    async def not_found(_: Request, error: NotFound) -> JSONResponse:
        return JSONResponse({"error": str(error)}, status_code=404)

    @app.get("/api/images")
    def list_images(path: str = "", page: str | None = None, pageSize: str | None = None, token: str | None = None, q: str | None = None):
        return service.list(path, _number(page), _number(pageSize), token, q)

    @app.get("/api/images/item")
    def image_item(id: str = ""):
        return service.item(id)

    @app.get("/api/images/file")
    def image_file(path: str = "", range: str | None = Header(default=None), if_none_match: str | None = Header(default=None)):
        if not isinstance(store, FileSource):
            raise NotFound("This storage provider hands out direct URLs instead.")
        return file_response(store.open(normalize(path)), range, if_none_match)

    return app


def app_factory() -> FastAPI:
    return create_app()
