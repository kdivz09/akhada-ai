"""The public deploy must not let one visitor burn the owner's Sarvam credits."""
import sys
import warnings
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore", category=DeprecationWarning)

import backend.app as appmod  # noqa: E402


def test_rate_limit_blocks_after_limit(monkeypatch):
    monkeypatch.setattr(appmod, "RATE_LIMIT", 3)
    appmod._hits.clear()
    client = TestClient(appmod.app)
    bad = {"language": "xx-IN"}   # rejected locally, never reaches Sarvam
    codes = [client.post("/api/coach", json=bad, headers={"x-forwarded-for": "1.2.3.4"}).status_code for _ in range(4)]
    assert codes == [400, 400, 400, 429]
    # a different visitor is not affected, and GET requests are never limited
    assert client.post("/api/coach", json=bad, headers={"x-forwarded-for": "5.6.7.8"}).status_code == 400
    assert client.get("/api/options", headers={"x-forwarded-for": "1.2.3.4"}).status_code == 200
    appmod._hits.clear()
