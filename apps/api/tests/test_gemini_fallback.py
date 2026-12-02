"""gemini_generate moves to the next model when one is overloaded, with the SDK replaced."""
from types import SimpleNamespace

import pytest

from app.core.config import settings
from app.services import gemini_client


class ApiError(Exception):
    def __init__(self, code):
        super().__init__(f"status {code}")
        self.code = code


@pytest.fixture
def models(monkeypatch):
    """Installs a fake client. `outcomes` maps a model name to an error code, or to the reply text."""
    tried = []

    def install(outcomes, main="main", fallbacks="spare,last"):
        monkeypatch.setattr(settings, "GEMINI_MODEL", main)
        monkeypatch.setattr(settings, "GEMINI_FALLBACK_MODELS", fallbacks)

        async def generate_content(*, model, contents, config):
            tried.append(model)
            outcome = outcomes.get(model, f"answer from {model}")
            if isinstance(outcome, int):
                raise ApiError(outcome)
            return SimpleNamespace(text=outcome)

        client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)))
        monkeypatch.setattr(gemini_client, "_get_client", lambda: client)
        return tried

    return install


def test_the_list_has_the_main_model_first_and_no_repeats(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_MODEL", "a")
    monkeypatch.setattr(settings, "GEMINI_FALLBACK_MODELS", " b, a ,, c ")
    assert gemini_client.gemini_models() == ["a", "b", "c"]


async def test_the_main_model_answers_alone_when_it_can(models):
    tried = models({})
    assert await gemini_client.gemini_generate("hi") == "answer from main"
    assert tried == ["main"]


@pytest.mark.parametrize("code", [404, 429, 500, 503])
async def test_an_overloaded_or_unavailable_model_moves_to_the_next(models, code):
    tried = models({"main": code})
    assert await gemini_client.gemini_generate("hi") == "answer from spare"
    assert tried == ["main", "spare"]


async def test_a_bad_request_is_raised_straight_away(models):
    tried = models({"main": 400})
    with pytest.raises(ApiError):
        await gemini_client.gemini_generate("hi")
    assert tried == ["main"]


async def test_when_every_model_is_busy_the_last_error_is_raised(models):
    tried = models({"main": 503, "spare": 503, "last": 429})
    with pytest.raises(ApiError) as raised:
        await gemini_client.gemini_generate("hi")
    assert raised.value.code == 429
    assert tried == ["main", "spare", "last"]


async def test_no_fallbacks_means_only_the_main_model_is_tried(models):
    tried = models({"main": 503}, fallbacks="")
    with pytest.raises(ApiError):
        await gemini_client.gemini_generate("hi")
    assert tried == ["main"]
