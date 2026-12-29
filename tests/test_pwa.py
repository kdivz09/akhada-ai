"""The app can be installed: manifest, root service worker and icons are served."""
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import backend.app as server  # noqa: E402

client = TestClient(server.app)


def test_manifest_is_served_with_icons():
    r = client.get("/manifest.webmanifest")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/manifest+json")
    m = json.loads(r.text)
    assert m["display"] == "standalone" and m["start_url"].startswith("/")
    sizes = {i["sizes"] for i in m["icons"]}
    assert {"192x192", "512x512"} <= sizes
    for i in m["icons"]:
        assert client.get(i["src"]).status_code == 200


def test_service_worker_is_served_from_root_and_skips_api():
    r = client.get("/sw.js")
    assert r.status_code == 200
    assert "javascript" in r.headers["content-type"]
    assert r.headers.get("cache-control") == "no-cache"
    assert '"/api/"' in r.text   # API calls are never cached
    for path in json.loads(r.text.split("const SHELL = ", 1)[1].split(";", 1)[0]):
        assert client.get(path).status_code == 200, path


def test_app_files_are_revalidated_each_load():
    for path in ("/", "/static/app.js", "/static/demos.js"):
        assert client.get(path).headers.get("cache-control") == "no-cache", path


def test_desktop_phone_frame_runs_the_app_in_an_iframe():
    r = client.get("/phone")
    assert r.status_code == 200 and r.headers.get("cache-control") == "no-cache"
    assert '<iframe id="app"' in r.text and "camera" in r.text and "microphone" in r.text
    js = client.get("/static/frame.js").text
    assert 'q.set("embed", "1")' in js          # the app inside the frame runs in embed mode
