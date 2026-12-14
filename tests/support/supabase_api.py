"""Acces la Supabase local prin API, ca serverul (cheia service_role) sau ca un browser (anon + token)."""

import uuid
from dataclasses import dataclass

import httpx

from support.env import QaEnv

TEST_PASSWORD = "parola-de-test-123"


@dataclass
class QaUser:
    id: str
    email: str
    username: str
    token: str


class SupabaseApi:
    def __init__(self, env: QaEnv):
        self.env = env
        self.http = httpx.Client(base_url=env.supabase_url, timeout=30)

    # ---- antete ----
    def _headers(self, key: str, token: str | None = None) -> dict[str, str]:
        return {"apikey": key, "Authorization": f"Bearer {token or key}"}

    def admin_headers(self) -> dict[str, str]:
        return self._headers(self.env.service_role_key)

    def user_headers(self, user: QaUser) -> dict[str, str]:
        return self._headers(self.env.anon_key, user.token)

    def anon_headers(self) -> dict[str, str]:
        return self._headers(self.env.anon_key)

    # ---- utilizatori ----
    def create_user(self, username: str | None = None) -> QaUser:
        suffix = uuid.uuid4().hex[:10]
        email = f"qa+{suffix}@example.test"
        username = username or f"qa_{suffix}"
        response = self.http.post(
            "/auth/v1/admin/users",
            headers=self.admin_headers(),
            json={
                "email": email,
                "password": TEST_PASSWORD,
                "email_confirm": True,
                "user_metadata": {"username": username},
            },
        )
        response.raise_for_status()
        user_id = response.json()["id"]
        return QaUser(user_id, email, username, self.sign_in(email))

    def sign_in(self, email: str, password: str = TEST_PASSWORD) -> str:
        response = self.http.post(
            "/auth/v1/token",
            params={"grant_type": "password"},
            headers=self.anon_headers(),
            json={"email": email, "password": password},
        )
        response.raise_for_status()
        return response.json()["access_token"]

    def user_id(self, email: str, password: str = TEST_PASSWORD) -> str:
        """Id-ul unui cont creat din aplicație (de exemplu prin ecranul de înregistrare)."""
        token = self.sign_in(email, password)
        response = self.http.get("/auth/v1/user", headers=self._headers(self.env.anon_key, token))
        response.raise_for_status()
        return response.json()["id"]

    def delete_user(self, user_id: str) -> None:
        self.http.delete(f"/auth/v1/admin/users/{user_id}", headers=self.admin_headers())

    # ---- tabele (REST) ----
    def select(self, table: str, headers: dict[str, str], query: str = "select=*") -> httpx.Response:
        return self.http.get(f"/rest/v1/{table}?{query}", headers=headers)

    def admin_rows(self, table: str, query: str = "select=*") -> list[dict]:
        response = self.select(table, self.admin_headers(), query)
        response.raise_for_status()
        return response.json()

    def write(
        self, method: str, table: str, headers: dict[str, str], body: dict | None = None, query: str = ""
    ) -> httpx.Response:
        return self.http.request(
            method,
            f"/rest/v1/{table}{'?' + query if query else ''}",
            headers={**headers, "Prefer": "return=representation"},
            json=body,
        )

    def admin_insert(self, table: str, body: dict) -> dict:
        response = self.write("POST", table, self.admin_headers(), body)
        response.raise_for_status()
        return response.json()[0]

    def rpc(self, name: str, headers: dict[str, str], body: dict) -> httpx.Response:
        return self.http.post(f"/rest/v1/rpc/{name}", headers=headers, json=body)
