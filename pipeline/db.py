"""A small client for the Supabase REST API (PostgREST), used by the pipeline jobs.

Requests use the secret key, which bypasses row level security, so this module only runs in
the pipeline. Errors include the HTTP status and the response body but never the key.
"""

from __future__ import annotations

from typing import Any

import requests

from pipeline.config import Settings


class DatabaseError(RuntimeError):
    pass


class Supabase:
    def __init__(self, settings: Settings, timeout: float = 30, *, public: bool = False) -> None:
        """public=True uses the publishable key (the anon role) instead of the secret key, for
        callers that may only use functions open to visitors, such as the update reviewer."""
        key = settings.supabase_publishable_key if public else settings.supabase_secret_key
        if not settings.supabase_url or not key:
            name = "SUPABASE_PUBLISHABLE_KEY" if public else "SUPABASE_SECRET_KEY"
            raise DatabaseError(f"SUPABASE_URL and {name} are required")
        self.base = settings.supabase_url.rstrip("/") + "/rest/v1"
        self.timeout = timeout
        self.session = requests.Session()
        headers = {"apikey": key, "Content-Type": "application/json"}
        if not public:
            headers["Authorization"] = f"Bearer {key}"
        self.session.headers.update(headers)

    def _call(self, method: str, path: str, *, params=None, json=None, prefer=None) -> Any:
        headers = {"Prefer": prefer} if prefer else {}
        r = self.session.request(
            method,
            f"{self.base}/{path}",
            params=params,
            json=json,
            headers=headers,
            timeout=self.timeout,
        )
        if r.status_code >= 400:
            raise DatabaseError(f"{method} {path} failed with {r.status_code}: {r.text[:300]}")
        return r.json() if r.content else None

    def select(self, table: str, **params: str) -> list[dict]:
        return self._call("GET", table, params=params)

    def insert(
        self,
        table: str,
        rows: list[dict] | dict,
        *,
        on_conflict: str | None = None,
        ignore_duplicates: bool = False,
        returning: bool = True,
    ) -> list[dict]:
        prefer = ["return=representation" if returning else "return=minimal"]
        params = {}
        if on_conflict:
            params["on_conflict"] = on_conflict
            prefer.append(
                "resolution=ignore-duplicates"
                if ignore_duplicates
                else "resolution=merge-duplicates"
            )
        return self._call("POST", table, params=params, json=rows, prefer=",".join(prefer)) or []

    def update(self, table: str, values: dict, **filters: str) -> list[dict]:
        return (
            self._call("PATCH", table, params=filters, json=values, prefer="return=representation")
            or []
        )

    def rpc(self, name: str, **args: Any) -> Any:
        return self._call("POST", f"rpc/{name}", json=args)


def vector_text(v) -> str:
    """pgvector's text form, rounded: halfvec keeps about three significant digits."""
    return "[" + ",".join(f"{float(x):.5f}" for x in v) + "]"


def parse_vector(text: str) -> list[float]:
    return [float(x) for x in text.strip("[]").split(",")]
