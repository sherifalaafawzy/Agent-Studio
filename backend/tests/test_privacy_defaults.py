"""Starting the app must not contact third parties, and ambient sign-in must not be used for a provider that is switched off.
No network: LiteLLM's remote lists are switched to their bundled copies by environment defaults, and the model list for a
disabled provider that would sign in with credentials from this PC (gcloud, AWS, an env var) comes from the catalog only."""
import asyncio
import os
import subprocess
import sys

import pytest

from app import models as M
from app.providers import CATALOG, Provider

NAMES = ("LITELLM_LOCAL_MODEL_COST_MAP", "LITELLM_LOCAL_ANTHROPIC_BETA_HEADERS", "LITELLM_LOCAL_BLOG_POSTS")
BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _env_after_import(extra: dict | None = None) -> dict:
    env = {k: v for k, v in os.environ.items() if k not in NAMES}
    env.update(extra or {})
    code = "import os, app; print(*[os.environ.get(n, '-') for n in %r])" % (NAMES,)
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60, check=True)
    return dict(zip(NAMES, out.stdout.split()))


def test_litellm_remote_lists_are_off_by_default():
    assert _env_after_import() == {n: "True" for n in NAMES}


def test_someone_can_still_opt_in_to_the_live_lists():
    got = _env_after_import({"LITELLM_LOCAL_MODEL_COST_MAP": "False"})
    assert got["LITELLM_LOCAL_MODEL_COST_MAP"] == "False" and got["LITELLM_LOCAL_BLOG_POSTS"] == "True"


@pytest.fixture(autouse=True)
def _fresh_cache():
    M._cache.clear()
    yield
    M._cache.clear()


def _provider(kind, enabled, mode):
    return Provider(id=kind, kind=kind, label=CATALOG[kind]["label"], enabled=enabled, api_key=None, api_base=None, vertex_project=None,
                    vertex_location=None, vertex_credentials_path=None, default_model=None, cap_usd=0.0, cap_period="monthly",
                    max_output_tokens=64, auth_mode=mode)


@pytest.mark.parametrize("kind,mode", [("vertex_ai", "adc"), ("vertex_ai", "env"), ("bedrock", "aws_default"), ("bedrock", "aws_profile")])
def test_disabled_provider_with_ambient_sign_in_never_goes_live(monkeypatch, kind, mode):
    async def boom(p):
        raise AssertionError("a disabled provider must not use sign-in from this PC")
    monkeypatch.setattr(M, "_live", boom)
    res = asyncio.run(M.list_models(_provider(kind, False, mode)))
    assert res["source"] == "catalog" and res["error"] is None and res["models"] and res["cached"] is False


def test_enabled_provider_with_ambient_sign_in_still_goes_live(monkeypatch):
    async def live(p):
        return [{"id": "gemini-live-1"}]
    monkeypatch.setattr(M, "_live", live)
    res = asyncio.run(M.list_models(_provider("vertex_ai", True, "adc")))
    assert res["source"] == "live"


def test_enabling_a_provider_is_not_hidden_by_the_cached_catalog_answer(monkeypatch):
    async def live(p):
        return [{"id": "gemini-live-1"}]
    monkeypatch.setattr(M, "_live", live)
    assert asyncio.run(M.list_models(_provider("vertex_ai", False, "adc")))["source"] == "catalog"
    assert asyncio.run(M.list_models(_provider("vertex_ai", True, "adc")))["source"] == "live"
