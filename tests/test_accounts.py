"""Accounts: unique usernames, password rules, sessions and saved state (local SQLite)."""
import sys
from collections import defaultdict, deque
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import backend.app as server  # noqa: E402
from akhada.accounts import Store, Throttle, check_password, hash_password, password_problems, username_problems


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "_store", Store(path=str(tmp_path / "t.db")))
    monkeypatch.setattr(server, "_login_throttle", Throttle())
    monkeypatch.setattr(server, "_hits", defaultdict(deque))   # own rate-limit window
    return TestClient(server.app)


GOOD = "Strong#Pass9"


def test_password_rules():
    assert password_problems(GOOD, "divija") == []
    missing = password_problems("abc", "")
    assert "At least 8 characters" in missing and "An uppercase letter" in missing and "A number" in missing
    assert "Must not contain your username" in password_problems("Divija#2026", "divija")
    assert "Too common" in password_problems("password123", "x")


def test_username_rules():
    assert username_problems("divija_09") == []
    assert username_problems("ab") and username_problems("bad name") and username_problems("admin")
    assert username_problems(".dot") and username_problems("a..b")


def test_passwords_are_salted_hashes():
    a, b = hash_password(GOOD), hash_password(GOOD)
    assert a != b and GOOD not in a
    assert check_password(GOOD, a) and not check_password("Wrong#Pass9", a)


def test_register_login_state_logout(client):
    r = client.post("/api/auth/register", json={"username": "Divija", "password": GOOD})
    assert r.status_code == 200 and r.json()["new"]
    assert client.get("/api/auth/me").json()["username"] == "Divija"
    assert client.put("/api/me/state", json={"state": {"history": [1, 2]}}).status_code == 200
    assert client.get("/api/me/state").json()["state"] == {"history": [1, 2]}
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/me/state").status_code == 401
    r = client.post("/api/auth/login", json={"username": "divija", "password": GOOD})   # any case
    assert r.status_code == 200 and client.get("/api/me/state").json()["state"]["history"] == [1, 2]


def test_usernames_are_unique_ignoring_case(client):
    assert client.post("/api/auth/register", json={"username": "riya", "password": GOOD}).status_code == 200
    r = client.post("/api/auth/register", json={"username": "RIYA", "password": GOOD})
    assert r.status_code == 400 and "taken" in r.json()["detail"]
    assert client.get("/api/auth/check", params={"username": "Riya"}).json()["ok"] is False
    assert client.get("/api/auth/check", params={"username": "riya2"}).json()["ok"] is True


def test_weak_password_is_refused(client):
    r = client.post("/api/auth/register", json={"username": "riya", "password": "riya1234"})
    assert r.status_code == 400 and "uppercase" in r.json()["detail"]


def test_wrong_password_is_throttled(client):
    client.post("/api/auth/register", json={"username": "riya", "password": GOOD})
    for _ in range(5):
        assert client.post("/api/auth/login", json={"username": "riya", "password": "Nope#1234"}).status_code == 400
    assert client.post("/api/auth/login", json={"username": "riya", "password": GOOD}).status_code == 429


def test_one_user_cannot_read_another(client):
    client.post("/api/auth/register", json={"username": "riya", "password": GOOD})
    client.put("/api/me/state", json={"state": {"secret": "riya"}})
    client.post("/api/auth/logout")
    client.post("/api/auth/register", json={"username": "arjun", "password": GOOD})
    assert client.get("/api/me/state").json()["state"] is None
