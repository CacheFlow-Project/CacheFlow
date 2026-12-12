"""Fixture-uri E2E: aplicația pornită pe E2E_BASE_URL, cu Supabase local.

Fiecare test primește un cont nou (creat prin API și șters la final), deci testele
nu depind unul de altul și nici de ordinea în care rulează.
"""

import re
from collections.abc import Callable

import httpx
import pytest
from playwright.sync_api import BrowserContext, Page, Route

from e2e.pages.login_page import LoginPage
from support.env import QaEnv
from support.supabase_api import TEST_PASSWORD, QaUser

DESKTOP = {"width": 1440, "height": 900}
PHONE = {"width": 375, "height": 812}


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    device = config.getoption("--device", default=None)
    for item in items:
        item.add_marker(pytest.mark.e2e)
        # Fără --device, testele `mobile` rulează la 375 px (cea mai mică lățime cerută).
        if item.get_closest_marker("mobile") and not device:
            item.add_marker(pytest.mark.browser_context_args(viewport=PHONE, has_touch=True))


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args: dict, env: QaEnv) -> dict:
    args = {**browser_context_args, "base_url": env.base_url, "locale": "ro-RO"}
    # Un --device (Pixel 7, iPhone 13) își aduce singur dimensiunea ecranului.
    args.setdefault("viewport", DESKTOP)
    return args


@pytest.fixture(scope="session", autouse=True)
def app_is_running(env: QaEnv) -> None:
    try:
        httpx.get(f"{env.base_url}/start", timeout=10).raise_for_status()
    except httpx.HTTPError as error:
        pytest.exit(
            f"Aplicația nu răspunde la {env.base_url}. Pornește-o cu `npm run test:e2e:server`. ({error})",
            returncode=2,
        )


# Playerul YouTube încarcă resurse fără oprire, deci pagina n-ar ajunge niciodată „liniștită”
# și testele ar depinde de internet. În E2E îl înlocuim cu o pagină goală; adresa playerului
# (youtube-nocookie) se verifică în continuare, iar clipurile în testele `network`.
EXTERNAL_VIDEO = re.compile(
    r"^https://([^/]+\.)?(youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com|doubleclick\.net)/"
)


@pytest.fixture(autouse=True)
def no_external_video(request: pytest.FixtureRequest) -> None:
    if "page" not in request.fixturenames:  # testele fără browser (ex. oEmbed) nu deschid unul
        return
    context: BrowserContext = request.getfixturevalue("context")

    def fake_player(route: Route) -> None:
        route.fulfill(status=200, content_type="text/html", body="<p>Clip (înlocuit în teste)</p>")

    context.route(EXTERNAL_VIDEO, fake_player)


@pytest.fixture
def new_user(make_user: Callable[..., QaUser]) -> QaUser:
    """Un cont nou, fără progres."""
    return make_user()


@pytest.fixture
def logged_in_page(page: Page, new_user: QaUser) -> Page:
    """Browserul logat cu un cont nou, pe pagina Acasă."""
    LoginPage(page).open().login(new_user.email, TEST_PASSWORD)
    return page
