"""Accounts: username + password, sessions, and each user's saved app state.

Storage is Postgres when DATABASE_URL is set (use this on a host whose disk is
wiped on restart, like Render's free plan), else a local SQLite file.

Passwords are hashed with scrypt and a random salt; only a hash of each
session token is stored, so a leaked database can't be used to log in.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from pathlib import Path

USERNAME_RE = re.compile(r"^[a-z0-9_.]{3,20}$")
RESERVED = {"admin", "root", "akhada", "support", "system", "null", "undefined", "me", "api", "guest"}
COMMON_PASSWORDS = {"password", "password1", "password123", "12345678", "123456789", "qwerty123", "iloveyou",
                    "admin123", "welcome1", "letmein1", "akhada123", "india123", "qwertyuiop", "11111111"}
SESSION_DAYS = 30
MAX_STATE_BYTES = 256 * 1024

_SCHEMA = [
    """CREATE TABLE IF NOT EXISTS users (
         id INTEGER PRIMARY KEY {auto}, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE,
         pw_hash TEXT NOT NULL, created REAL NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS sessions (
         token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires REAL NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS states (
         user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated REAL NOT NULL)""",
]


# ---------- rules ----------

def username_problems(username: str) -> list[str]:
    u = username.strip()
    if not 3 <= len(u) <= 20:
        return ["Use 3 to 20 characters."]
    if not USERNAME_RE.match(u.lower()):
        return ["Use only letters, numbers, _ and ."]
    if u.startswith(".") or u.endswith(".") or ".." in u:
        return ["A dot can't be first, last or doubled."]
    if u.lower() in RESERVED:
        return ["That name is reserved."]
    return []


def password_problems(password: str, username: str = "") -> list[str]:
    """Every rule the password breaks (an empty list means it is fine)."""
    p = password
    out = []
    if len(p) < 8:
        out.append("At least 8 characters")
    if len(p) > 64:
        out.append("At most 64 characters")
    if not re.search(r"[a-z]", p):
        out.append("A lowercase letter")
    if not re.search(r"[A-Z]", p):
        out.append("An uppercase letter")
    if not re.search(r"\d", p):
        out.append("A number")
    if not re.search(r"[^A-Za-z0-9]", p):
        out.append("A symbol, like ! @ # or -")
    if username and len(username) >= 3 and username.lower() in p.lower():
        out.append("Must not contain your username")
    if p.lower() in COMMON_PASSWORDS:
        out.append("Too common")
    return out


# ---------- hashing ----------

def hash_password(password: str) -> str:
    salt = os.urandom(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def check_password(password: str, stored: str) -> bool:
    try:
        _, salt_b64, h_b64 = stored.split("$")
        h = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt_b64), n=2**14, r=8, p=1, dklen=32)
        return hmac.compare_digest(h, base64.b64decode(h_b64))
    except (ValueError, TypeError):
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# A real hash to check against when the username doesn't exist, so a wrong
# username takes as long as a wrong password (no username probing by timing).
_DUMMY_HASH = hash_password(secrets.token_hex(8))


# ---------- storage ----------

class AuthError(ValueError):
    """A problem the user can fix (shown to them)."""


class Store:
    def __init__(self, url: str | None = None, path: str | None = None):
        self.url = url
        self.lock = threading.Lock()
        if url:
            import psycopg  # only needed for Postgres
            self.conn = psycopg.connect(url, autocommit=True)
            self.ph, auto = "%s", "GENERATED ALWAYS AS IDENTITY"
            self.schema = [s.replace("INTEGER PRIMARY KEY {auto}", f"INTEGER {auto} PRIMARY KEY") for s in _SCHEMA]
        else:
            path = path or os.environ.get("AKHADA_DB", str(Path(__file__).resolve().parents[2] / "data" / "akhada.db"))
            if path != ":memory:":
                Path(path).parent.mkdir(parents=True, exist_ok=True)
            self.conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
            self.ph = "?"
            self.schema = [s.format(auto="AUTOINCREMENT") for s in _SCHEMA]
        for s in self.schema:
            self._run(s)

    def _run(self, sql: str, args: tuple = (), fetch: bool = False):
        sql = sql.replace("?", self.ph)
        with self.lock:
            if self.url:
                try:
                    cur = self.conn.execute(sql, args)
                except Exception:   # connection dropped (server restart, idle timeout): reconnect once
                    import psycopg
                    self.conn = psycopg.connect(self.url, autocommit=True)
                    cur = self.conn.execute(sql, args)
            else:
                cur = self.conn.execute(sql, args)
            return cur.fetchall() if fetch else None

    # users
    def username_taken(self, username: str) -> bool:
        return bool(self._run("SELECT 1 FROM users WHERE username_key = ?", (username.strip().lower(),), fetch=True))

    def register(self, username: str, password: str) -> int:
        username = username.strip()
        problems = username_problems(username)
        if problems:
            raise AuthError(problems[0])
        bad = password_problems(password, username)
        if bad:
            raise AuthError("Password needs: " + ", ".join(bad).lower() + ".")
        if self.username_taken(username):
            raise AuthError("That username is taken. Try another one.")
        try:
            self._run("INSERT INTO users (username, username_key, pw_hash, created) VALUES (?, ?, ?, ?)",
                      (username, username.lower(), hash_password(password), time.time()))
        except Exception as e:   # two sign-ups racing for the same name: the UNIQUE index decides
            if "unique" in str(e).lower():
                raise AuthError("That username is taken. Try another one.") from None
            raise
        return self._run("SELECT id FROM users WHERE username_key = ?", (username.lower(),), fetch=True)[0][0]

    def login(self, username: str, password: str) -> int:
        rows = self._run("SELECT id, pw_hash FROM users WHERE username_key = ?", (username.strip().lower(),), fetch=True)
        if not rows:
            check_password(password, _DUMMY_HASH)
            raise AuthError("Wrong username or password.")
        uid, stored = rows[0]
        if not check_password(password, stored):
            raise AuthError("Wrong username or password.")
        return uid

    def user(self, uid: int) -> dict | None:
        rows = self._run("SELECT username, created FROM users WHERE id = ?", (uid,), fetch=True)
        return {"username": rows[0][0], "created": rows[0][1]} if rows else None

    # sessions
    def new_session(self, uid: int) -> str:
        token = secrets.token_urlsafe(32)
        self._run("DELETE FROM sessions WHERE expires < ?", (time.time(),))
        self._run("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)",
                  (_token_hash(token), uid, time.time() + SESSION_DAYS * 86400))
        return token

    def session_user(self, token: str | None) -> int | None:
        if not token:
            return None
        rows = self._run("SELECT user_id, expires FROM sessions WHERE token_hash = ?", (_token_hash(token),), fetch=True)
        if not rows or rows[0][1] < time.time():
            return None
        return rows[0][0]

    def end_session(self, token: str | None) -> None:
        if token:
            self._run("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))

    # saved app state (profile, history, coaches, settings)
    def get_state(self, uid: int) -> dict | None:
        rows = self._run("SELECT data FROM states WHERE user_id = ?", (uid,), fetch=True)
        return json.loads(rows[0][0]) if rows else None

    def put_state(self, uid: int, state: dict) -> None:
        data = json.dumps(state, ensure_ascii=False)
        if len(data.encode()) > MAX_STATE_BYTES:
            raise AuthError("Your saved data is too large.")
        self._run("DELETE FROM states WHERE user_id = ?", (uid,))
        self._run("INSERT INTO states (user_id, data, updated) VALUES (?, ?, ?)", (uid, data, time.time()))


# ---------- login attempt limiter ----------

class Throttle:
    """At most `limit` failed logins per username+IP in `window` seconds."""

    def __init__(self, limit: int = 5, window: float = 600):
        self.limit, self.window = limit, window
        self.fails: dict[str, list[float]] = {}

    def blocked(self, key: str) -> bool:
        now = time.monotonic()
        hits = [t for t in self.fails.get(key, []) if now - t < self.window]
        self.fails[key] = hits
        return len(hits) >= self.limit

    def fail(self, key: str) -> None:
        self.fails.setdefault(key, []).append(time.monotonic())

    def clear(self, key: str) -> None:
        self.fails.pop(key, None)
