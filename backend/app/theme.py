"""Appearance: which look the UI wears (Claude, OpenAI or Custom), light/dark/system, and the custom colours and fonts.

The browser owns the colour maths (frontend lib/theme.ts); this module is the strict gatekeeper and the keeper:
  * `config`   - what the user chose (skin, mode, custom colours/fonts/size/radius). Every field is checked here.
  * `compiled` - the ready-to-apply CSS variables for the custom skin (light and dark), computed by the browser and
                 echoed back verbatim to every page load. Only a fixed list of variable names is accepted and every value
                 must be plain colour/size/font text: no urls, no scripts, nothing that could escape a style attribute.
Nothing here is a secret, so it is part of the settings export. Fonts are only ever NAMES of fonts installed on the PC:
nothing is downloaded from the web.
"""
from __future__ import annotations

import json
import re

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse

KEY = "ui_theme"
SKINS = ("claude", "openai", "custom")
MODES = ("system", "light", "dark")
SIZES = ("s", "m", "l")
RADII = ("sharp", "default", "round")
LOGOS = ("spark", "bolt", "hexagon", "diamond", "orbit", "bubble", "target", "star", "heart", "shield", "leaf", "flame", "cloud", "moon", "crown", "sun")   # drawn by frontend components/Logo.tsx
COLOR_FIELDS = ("bg", "surface", "text", "border", "accent")
STATUS_FIELDS = ("ok", "warn", "bad")
FONT_KEYS = ("ui_font", "heading_font", "code_font")
GENERIC_FONTS = ("serif", "sans-serif", "monospace", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace")

# The only CSS variables a custom theme may set (the page's own tokens, see frontend app/globals.css).
VARS = ("bg", "side", "panel", "panel2", "raise", "line", "line2", "fg", "fg2", "mut", "faint", "acc", "acc-h", "acc-soft", "acc-fg",
        "acc-text", "ok", "ok-soft", "warn", "warn-soft", "bad", "bad-soft", "ok-text", "warn-text", "bad-text", "user", "code",
        "viz-1", "viz-2", "viz-3", "viz-4", "viz-5", "viz-6", "viz-7", "viz-8", "viz-other", "viz-grid", "viz-axis",
        "shadow", "shadow-lg", "scrim", "sans", "serif", "mono", "rk", "fk", "scheme")

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_FONT_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$")
_VALUE = re.compile(r"""^[A-Za-z0-9 #.,()%'"_/*-]{1,400}$""")
_BAD_VALUE = re.compile(r"url\s*\(|expression|@import|javascript:|</|/\*", re.I)
MAX_FONTS = 6
MAX_COMPILED_BYTES = 12000


class ThemeError(ValueError):
    """A theme the server refuses. The message says why and is safe to show."""


DEFAULT_CUSTOM = {
    "light": {"bg": "#f7f7f5", "surface": "#ffffff", "text": "#1c1c1a", "border": "#deddd8", "accent": "#2563eb"},
    "dark": {"bg": "#1b1b1a", "surface": "#242423", "text": "#f1f1ee", "border": "#3a3a37", "accent": "#6ea0ff"},
    "status": None,
    "ui_font": "Segoe UI, system-ui, sans-serif",
    "heading_font": "Georgia, serif",
    "code_font": "Cascadia Code, Consolas, monospace",
    "size": "m",
    "radius": "default",
    "logo": "spark",
}
DEFAULT = {"skin": "claude", "mode": "system", "custom": DEFAULT_CUSTOM, "compiled": None}


def _color(v: object, label: str) -> str:
    if not isinstance(v, str) or not _HEX.match(v):
        raise ThemeError(f"{label} must be a colour like #1a2b3c")
    return v.lower()


def _font_stack(v: object, label: str) -> str:
    """'Segoe UI, system-ui, sans-serif': names of fonts installed on this PC (or a generic family), at most six."""
    if not isinstance(v, str) or not v.strip():
        raise ThemeError(f"{label} must be a font name")
    parts = [p.strip().strip("'\"") for p in v.split(",")]
    if len(parts) > MAX_FONTS or any(not p for p in parts):
        raise ThemeError(f"{label}: give 1 to {MAX_FONTS} font names separated by commas")
    for p in parts:
        if p not in GENERIC_FONTS and not _FONT_NAME.match(p):
            raise ThemeError(f"{label}: '{p[:30]}' is not a plain font name (letters, digits, spaces, dots and dashes only)")
    return ", ".join(parts)


def _palette(d: object, label: str) -> dict:
    if not isinstance(d, dict):
        raise ThemeError(f"{label} colours are missing")
    extra = sorted(set(d) - set(COLOR_FIELDS))
    if extra:
        raise ThemeError(f"{label}: unknown colour {extra[0]}")
    return {k: _color(d.get(k), f"{label} {k}") for k in COLOR_FIELDS}


def validate_custom(c: object) -> dict:
    if not isinstance(c, dict):
        raise ThemeError("the custom theme must be an object")
    extra = sorted(set(c) - set(DEFAULT_CUSTOM))
    if extra:
        raise ThemeError(f"unknown field '{extra[0]}' in the custom theme")
    out: dict = {"light": _palette(c.get("light"), "light"), "dark": _palette(c.get("dark"), "dark")}
    st = c.get("status")
    if st is None:
        out["status"] = None
    elif isinstance(st, dict) and set(st) == set(STATUS_FIELDS):
        out["status"] = {k: _color(st[k], f"status {k}") for k in STATUS_FIELDS}
    else:
        raise ThemeError("status colours must be ok, warn and bad together (or left out)")
    for k in FONT_KEYS:
        out[k] = _font_stack(c.get(k, DEFAULT_CUSTOM[k]), k.replace("_", " "))
    if c.get("size", "m") not in SIZES:
        raise ThemeError("size must be s, m or l")
    if c.get("radius", "default") not in RADII:
        raise ThemeError("radius must be sharp, default or round")
    out["size"], out["radius"] = c.get("size", "m"), c.get("radius", "default")
    if c.get("logo", "spark") not in LOGOS:
        raise ThemeError("logo must be one of: " + ", ".join(LOGOS))
    out["logo"] = c.get("logo", "spark")
    return out


def validate_compiled(c: object) -> dict | None:
    """The ready-made variables for the custom skin: {"light": {var: value}, "dark": {...}}."""
    if c is None:
        return None
    if not isinstance(c, dict) or set(c) != {"light", "dark"}:
        raise ThemeError("compiled theme must have a light and a dark set")
    out: dict = {}
    for mode in ("light", "dark"):
        m = c[mode]
        if not isinstance(m, dict) or not m:
            raise ThemeError(f"compiled {mode} set is empty")
        bad = sorted(set(m) - set(VARS))
        if bad:
            raise ThemeError(f"'{bad[0]}' is not a theme variable")
        for k, v in m.items():
            if not isinstance(v, str) or not _VALUE.match(v) or _BAD_VALUE.search(v):
                raise ThemeError(f"the value of '{k}' is not plain colour, size or font text")
        out[mode] = dict(m)
    if len(json.dumps(out)) > MAX_COMPILED_BYTES:
        raise ThemeError("the compiled theme is too large")
    return out


def validate(cfg: object) -> dict:
    """Everything checked; returns the clean dict to store. Raises ThemeError."""
    if not isinstance(cfg, dict):
        raise ThemeError("the theme must be an object")
    extra = sorted(set(cfg) - set(DEFAULT))
    if extra:
        raise ThemeError(f"unknown field '{extra[0]}'")
    skin, mode = cfg.get("skin", "claude"), cfg.get("mode", "system")
    if skin not in SKINS:
        raise ThemeError(f"skin must be one of: {', '.join(SKINS)}")
    if mode not in MODES:
        raise ThemeError(f"mode must be one of: {', '.join(MODES)}")
    custom = validate_custom(cfg.get("custom") if cfg.get("custom") is not None else DEFAULT_CUSTOM)
    compiled = validate_compiled(cfg.get("compiled"))
    if skin != "custom":
        compiled = None             # the Claude and OpenAI looks live in the stylesheet: nothing to inject
    return {"skin": skin, "mode": mode, "custom": custom, "compiled": compiled}


def get(db) -> dict:
    raw = db.get_setting(KEY)
    if not raw:
        return json.loads(json.dumps(DEFAULT))
    try:
        return validate(json.loads(raw))
    except (ValueError, TypeError):                  # a stored file that no longer validates falls back to the default look
        return json.loads(json.dumps(DEFAULT))


def put(db, cfg: object) -> dict:
    clean = validate(cfg)
    db.set_setting(KEY, json.dumps(clean))
    return clean


def boot_payload(db) -> str:
    """JSON for the script injected into the first bytes of every served page, so the saved look is on screen before the first paint."""
    t = get(db)
    return json.dumps({"mode": t["mode"], "skin": t["skin"], "compiled": t["compiled"]}, separators=(",", ":")).replace("</", "<\\/")


def register(app: FastAPI) -> None:
    r = APIRouter(prefix="/api/theme", tags=["theme"])

    @r.get("")
    def read(request: Request):
        return get(request.app.state.s.db)

    @r.put("")
    async def write(request: Request):
        try:
            body = await request.json()
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "the theme must be JSON"})
        try:
            return put(request.app.state.s.db, body)
        except ThemeError as e:
            return JSONResponse(status_code=400, content={"detail": str(e)})

    @r.post("/validate")
    async def check(request: Request):
        """For importing a theme file: say whether it would be accepted, change nothing."""
        try:
            body = await request.json()
            return {"ok": True, "theme": validate(body)}
        except (ThemeError, ValueError) as e:
            return JSONResponse(status_code=400, content={"detail": str(e)})

    app.include_router(r)
