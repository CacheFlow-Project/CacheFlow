"""Configurarea testelor, citită din .env.test (Supabase LOCAL, generat de `npx supabase status`)."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class QaEnv:
    supabase_url: str
    anon_key: str
    service_role_key: str
    base_url: str


def load_env() -> QaEnv:
    load_dotenv(ROOT / ".env.test")
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "")
    # Siguranță: testele creează și șterg utilizatori, deci rulează doar pe Supabase local.
    if not url.startswith(("http://127.0.0.1", "http://localhost")):
        raise RuntimeError(
            "Testele rulează doar pe Supabase local. Generează .env.test din `npx supabase status -o env`."
        )
    return QaEnv(
        supabase_url=url.rstrip("/"),
        anon_key=os.environ["NEXT_PUBLIC_SUPABASE_ANON_KEY"],
        service_role_key=os.environ["SUPABASE_SERVICE_ROLE_KEY"],
        base_url=os.environ.get("E2E_BASE_URL", "http://localhost:3100").rstrip("/"),
    )
