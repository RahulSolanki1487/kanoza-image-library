import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

BACKEND = Path(__file__).resolve().parents[2]
SAMPLES = BACKEND / "sample-images"
FIXTURES = BACKEND / "contract-fixtures"


def load_fixtures() -> list[dict]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(FIXTURES.glob("*.json"))]


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(Settings(local_root=SAMPLES, cors_origins=("http://site.test",))))
