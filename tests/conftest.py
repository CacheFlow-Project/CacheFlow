"""Fixture-uri comune pentru testele de integrare și E2E."""

from collections.abc import Callable, Iterator

import pytest

from support.env import QaEnv, load_env
from support.supabase_api import SupabaseApi, QaUser


@pytest.fixture(scope="session")
def env() -> QaEnv:
    return load_env()


@pytest.fixture(scope="session")
def api(env: QaEnv) -> SupabaseApi:
    return SupabaseApi(env)


@pytest.fixture
def make_user(api: SupabaseApi) -> Iterator[Callable[..., QaUser]]:
    """Creează utilizatori de test noi și îi șterge (cu tot progresul lor) la final."""
    created: list[QaUser] = []

    def factory(**kwargs) -> QaUser:
        user = api.create_user(**kwargs)
        created.append(user)
        return user

    yield factory
    for user in created:
        api.delete_user(user.id)
