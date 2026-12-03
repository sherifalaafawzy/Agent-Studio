"""Appearance: the strict validator, the /api/theme routes, export/import/reset, and the look injected into served pages."""
from __future__ import annotations

import copy
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import desktop, theme
from app.theme import DEFAULT, DEFAULT_CUSTOM, ThemeError


def _compiled(extra: dict | None = None) -> dict:
    one = {"bg": "#101010", "fg": "#f0f0f0", "acc": "#6ea0ff", "sans": "Segoe UI, sans-serif", "rk": "1", "fk": "1.12", "shadow": "0 1px 2px rgba(0,0,0,.25),0 4px 16px rgba(0,0,0,.25)", "scheme": "dark"}
    return {"light": {**one, **(extra or {})}, "dark": dict(one)}


def _custom() -> dict:
    return copy.deepcopy(DEFAULT_CUSTOM)


def test_default_is_the_current_claude_look():
    assert DEFAULT["skin"] == "claude" and DEFAULT["mode"] == "system" and DEFAULT["compiled"] is None
    assert theme.validate(DEFAULT) == DEFAULT                           # the default is itself valid


def test_a_valid_custom_theme_is_kept_and_normalised():
    c = _custom()
    c["light"]["accent"] = "#AA3300"
    c["ui_font"] = "'Segoe UI', Inter ,  system-ui"
    c["status"] = {"ok": "#00aa00", "warn": "#ccaa00", "bad": "#cc0000"}
    out = theme.validate({"skin": "custom", "mode": "dark", "custom": c, "compiled": _compiled()})
    assert out["skin"] == "custom" and out["mode"] == "dark"
    assert out["custom"]["light"]["accent"] == "#aa3300" and out["custom"]["ui_font"] == "Segoe UI, Inter, system-ui"
    assert out["custom"]["status"]["ok"] == "#00aa00" and out["compiled"]["dark"]["scheme"] == "dark"


def test_compiled_is_dropped_unless_the_skin_is_custom():
    out = theme.validate({"skin": "openai", "custom": _custom(), "compiled": _compiled()})
    assert out["skin"] == "openai" and out["compiled"] is None


def test_missing_fields_use_defaults():
    out = theme.validate({"skin": "openai"})
    assert out["mode"] == "system" and out["custom"] == DEFAULT_CUSTOM
    out = theme.validate({"custom": {**_custom(), "ui_font": "Georgia"}})
    assert out["skin"] == "claude" and out["custom"]["ui_font"] == "Georgia"
    partial = {k: v for k, v in _custom().items() if k not in ("size", "radius", "ui_font", "heading_font", "code_font", "status")}
    out = theme.validate_custom(partial)
    assert out["size"] == "m" and out["radius"] == "default" and out["status"] is None and out["ui_font"] == DEFAULT_CUSTOM["ui_font"]
    assert out["logo"] == "spark"                                       # an older saved theme with no logo gets the default mark


@pytest.mark.parametrize("logo", theme.LOGOS)
def test_every_listed_logo_is_accepted_and_kept(logo):
    out = theme.validate_custom({**_custom(), "logo": logo})
    assert out["logo"] == logo


@pytest.mark.parametrize("cfg,msg", [
    ("nope", "must be an object"),
    ({"skin": "neon"}, "skin must be"),
    ({"mode": "auto"}, "mode must be"),
    ({"bogus": 1}, "unknown field"),
    ({"custom": "x"}, "must be an object"),
    ({"compiled": "x"}, "light and a dark"),
    ({"compiled": {"light": {"bg": "#000000"}}}, "light and a dark"),
])
def test_the_validator_refuses_bad_shapes(cfg, msg):
    with pytest.raises(ThemeError, match=msg):
        theme.validate(cfg)


def _bad_custom(**over):
    c = _custom()
    c.update(over)
    return c


@pytest.mark.parametrize("custom,msg", [
    (_bad_custom(extra=1), "unknown field 'extra'"),
    (_bad_custom(light=None), "colours are missing"),
    (_bad_custom(light={"bg": "#fff", "surface": "#ffffff", "text": "#000000", "border": "#cccccc", "accent": "#2563eb"}), "colour like"),
    (_bad_custom(light={**DEFAULT_CUSTOM["light"], "glow": "#ffffff"}), "unknown colour glow"),
    (_bad_custom(dark={**DEFAULT_CUSTOM["dark"], "text": "red"}), "colour like"),
    (_bad_custom(status={"ok": "#00aa00"}), "ok, warn and bad together"),
    (_bad_custom(status={"ok": "#00aa00", "warn": "#cccc00", "bad": "nope"}), "colour like"),
    (_bad_custom(ui_font=""), "must be a font name"),
    (_bad_custom(ui_font=5), "must be a font name"),
    (_bad_custom(ui_font="A, B, C, D, E, F, G"), "1 to 6"),
    (_bad_custom(ui_font="A,,B"), "1 to 6"),
    (_bad_custom(heading_font="Evil; } body { x"), "plain font name"),
    (_bad_custom(code_font="url(http://x/y.woff)"), "plain font name"),
    (_bad_custom(size="xl"), "size must be"),
    (_bad_custom(radius="blob"), "radius must be"),
    (_bad_custom(logo="<script>"), "logo must be one of"),
    (_bad_custom(logo=5), "logo must be one of"),
])
def test_the_validator_refuses_unsafe_or_wrong_custom_values(custom, msg):
    with pytest.raises(ThemeError, match=msg):
        theme.validate({"skin": "custom", "custom": custom})


@pytest.mark.parametrize("compiled,msg", [
    ({"light": {"bg": "#000000"}, "dark": {}}, "empty"),
    ({"light": {"bg": "#000000"}, "dark": "x"}, "empty"),
    ({"light": {"bg": "#000000"}, "dark": {"background-image": "red"}}, "not a theme variable"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": "url(http://evil/x.png)"}}, "plain colour"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": "red; } body { display:none"}}, "plain colour"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": "</style><script>"}}, "plain colour"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": "javascript:alert(1)"}}, "plain colour"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": 5}}, "plain colour"),
    ({"light": {"bg": "#000000"}, "dark": {"bg": "a/*c*/b"}}, "plain colour"),
])
def test_compiled_variables_are_whitelisted_and_plain(compiled, msg):
    with pytest.raises(ThemeError, match=msg):
        theme.validate({"skin": "custom", "compiled": compiled})


def test_compiled_size_is_capped():
    huge = {"light": {"sans": "A" * 390}, "dark": {"sans": "B" * 390}}
    many = {"light": {k: "A" * 390 for k in theme.VARS}, "dark": {k: "B" * 390 for k in theme.VARS}}
    assert theme.validate_compiled(huge)
    with pytest.raises(ThemeError, match="too large"):
        theme.validate_compiled(many)
    assert theme.validate_compiled(None) is None


def test_get_put_roundtrip_and_a_broken_stored_value_falls_back(state):
    assert theme.get(state.db) == DEFAULT
    put = theme.put(state.db, {"skin": "custom", "mode": "light", "custom": _custom(), "compiled": _compiled()})
    assert theme.get(state.db) == put and put["compiled"]["light"]["fk"] == "1.12"
    state.db.set_setting(theme.KEY, "{not json")
    assert theme.get(state.db) == DEFAULT
    state.db.set_setting(theme.KEY, json.dumps({"skin": "neon"}))
    assert theme.get(state.db) == DEFAULT
    with pytest.raises(ThemeError):
        theme.put(state.db, {"skin": "neon"})


def test_routes(client, state):
    assert client.get("/api/theme").json() == DEFAULT
    ok = client.put("/api/theme", json={"skin": "openai", "mode": "dark"})
    assert ok.status_code == 200 and ok.json()["skin"] == "openai"
    assert client.get("/api/theme").json()["mode"] == "dark"
    bad = client.put("/api/theme", json={"skin": "neon"})
    assert bad.status_code == 400 and "skin must be" in bad.json()["detail"]
    assert client.get("/api/theme").json()["skin"] == "openai"                 # a refused save changes nothing
    notjson = client.put("/api/theme", content=b"{oops", headers={"content-type": "application/json"})
    assert notjson.status_code == 400 and "JSON" in notjson.json()["detail"]
    v = client.post("/api/theme/validate", json={"skin": "custom", "custom": _custom()})
    assert v.status_code == 200 and v.json()["theme"]["skin"] == "custom"
    assert client.get("/api/theme").json()["skin"] == "openai"                 # validating saves nothing
    assert client.post("/api/theme/validate", json={"skin": 5}).status_code == 400
    assert client.post("/api/theme/validate", content=b"{oops", headers={"content-type": "application/json"}).status_code == 400


def test_appearance_is_in_the_settings_registry_export_import_and_reset(client, state):
    client.put("/api/theme", json={"skin": "custom", "mode": "light", "custom": _custom(), "compiled": _compiled()})
    exp = client.get("/api/settings/export").json()
    assert exp["settings"]["ui_theme"]["skin"] == "custom"                     # the look travels with a settings file
    assert "secret" not in json.dumps(exp["settings"]["ui_theme"]).lower()
    assert client.post("/api/settings/reset", json={"keys": ["ui_theme"]}).status_code >= 400       # like every feature-owned setting: reset on its own page
    client.put("/api/theme", json=DEFAULT)
    assert client.get("/api/theme").json() == DEFAULT
    done = client.post("/api/settings/import", json={"data": exp, "dry_run": False}).json()
    assert not [e for e in done["errors"] if e["key"] == "ui_theme"]
    assert client.get("/api/theme").json()["skin"] == "custom"
    bad = {"format": "agent-studio-settings", "settings": {"ui_theme": {"skin": "neon"}}}
    r = client.post("/api/settings/import", json={"data": bad, "dry_run": False}).json()
    assert r["errors"][0]["key"] == "ui_theme" and "skin must be" in r["errors"][0]["error"]


def test_boot_payload_is_script_safe(state):
    theme.put(state.db, {"skin": "custom", "custom": _custom(), "compiled": _compiled()})
    text = theme.boot_payload(state.db)
    payload = json.loads(text.replace("<\\/", "</"))
    assert payload["skin"] == "custom" and payload["compiled"]["dark"]["bg"] == "#101010" and "custom" not in payload["compiled"]
    assert "</" not in text


def _site(tmp_path):
    (tmp_path / "index.html").write_text('<!DOCTYPE html><html><head><meta charset="utf-8"/><title>x</title></head><body>home</body></html>', "utf-8")
    (tmp_path / "404.html").write_text("<html><head></head><body>nope</body></html>", "utf-8")
    (tmp_path / "nohead.html").write_text("<p>no head</p>", "utf-8")
    (tmp_path / "data.json").write_text("{}", "utf-8")
    return tmp_path


def test_served_pages_carry_the_saved_look_before_the_first_paint(tmp_path, state):
    app = FastAPI()
    app.state.s = state
    assert desktop.mount_web(app, {"AGENT_STUDIO_WEB_DIR": str(_site(tmp_path))}) is True
    c = TestClient(app)
    first = c.get("/").text
    assert first.index("window.__AS_THEME__=") < first.index("<title>")          # in the head, ahead of the page's own scripts
    assert '"skin":"claude"' in first
    theme.put(state.db, {"skin": "openai", "mode": "dark"})
    r = c.get("/")
    assert '"skin":"openai"' in r.text and '"mode":"dark"' in r.text and r.headers["cache-control"] == "no-store"
    nf = c.get("/missing/")
    assert nf.status_code == 404 and "window.__AS_THEME__=" in nf.text and "nope" in nf.text      # the 404 page keeps its status
    assert "__AS_THEME__" not in c.get("/nohead.html").text                       # no <head>: served untouched
    assert c.get("/data.json").text == "{}"                                        # only .html pages are touched


def test_pages_are_untouched_when_no_look_is_wired(tmp_path):
    files = desktop.WebFiles(directory=str(_site(tmp_path)), html=True)
    app = FastAPI()
    app.mount("/", files)
    assert "__AS_THEME__" not in TestClient(app).get("/").text
