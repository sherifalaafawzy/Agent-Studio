"""MCP bundles (.mcpb, formerly .dxt): a zip with a manifest.json and a local MCP server inside.

Spec: https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md (manifest_version 0.1 - 0.4).

Two steps, so the user sees what a bundle is before it can run:
  stage()    unpack an uploaded file into <data>/mcpb/<token>/ and describe it. Nothing in it is executed.
  install()  turn a staged bundle into an MCP server row (or upgrade the one installed from the same bundle).

The row keeps the manifest's command and args with their ${...} placeholders; launch() fills them in when the server starts. The user's
values live in the row's env column (write-only secrets), so a secret never appears in the command shown in the UI, the AI-BOM or an issue.

Where the spec is silent: a platform override replaces command and args and adds to env; an option with no value and no default
becomes "" inside a longer text, drops the env variable that consists of it alone, and (multiple) adds no arguments.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import shutil
import stat
import sys
import time
import uuid
import zipfile
from pathlib import Path, PurePosixPath

from .db import data_dir

MAX_UPLOAD = 512 << 20
MAX_UNPACKED = 2 << 30
MAX_FILES = 100_000
MAX_MANIFEST = 2 << 20
STAGED_SECONDS = 3600
TYPES = ("node", "python", "binary", "uv")
OPTION_TYPES = ("string", "number", "boolean", "directory", "file")
PLATFORM = "win32" if sys.platform == "win32" else "darwin" if sys.platform == "darwin" else "linux"
PLATFORM_LABEL = {"win32": "Windows", "darwin": "macOS", "linux": "Linux"}
_VAR = re.compile(r"\$\{([^${}]+)\}")
_TOKEN = re.compile(r"^[0-9a-f]{32}$")
_RESERVED = re.compile(r"^(con|prn|aux|nul|com\d|lpt\d)(\.|$)", re.I)
_SIGNATURE = b"MCPB_SIG_END"


def root() -> Path:
    d = data_dir() / "mcpb"
    d.mkdir(parents=True, exist_ok=True)
    return d


def bundle_dir(token: str) -> Path:
    if not _TOKEN.match(token or ""):
        raise ValueError("not a bundle id")
    return root() / token


def _long(p: Path) -> str:
    """node_modules trees pass Windows' 260 character limit; the \\\\?\\ prefix lifts it."""
    s = str(p.resolve())
    return "\\\\?\\" + s if sys.platform == "win32" and not s.startswith("\\\\") else s


def remove(token: str) -> None:
    """Delete a bundle's files. A file still in use (Windows) is left for the next sweep()."""
    try:
        d = bundle_dir(token)
    except ValueError:
        return
    if d.exists():
        shutil.rmtree(_long(d), ignore_errors=True)
    if not d.exists():
        (root() / f"{token}.json").unlink(missing_ok=True)


def sweep(in_use: set[str]) -> None:
    """Remove bundles that were staged but never installed, and leftovers of deleted or upgraded ones."""
    for p in root().iterdir():
        token = p.name.removesuffix(".json")
        if _TOKEN.match(token) and token not in in_use:
            try:
                old = time.time() - p.stat().st_mtime > STAGED_SECONDS
            except OSError:
                continue
            if old:
                remove(token)


# ------------------------------------------------------------------------------------------------------------- the archive
def _members(z: zipfile.ZipFile) -> tuple[list[tuple[zipfile.ZipInfo, PurePosixPath]], int]:
    """(files to unpack with their checked relative path, number of links skipped)."""
    infos = z.infolist()
    if len(infos) > MAX_FILES:
        raise ValueError(f"the bundle holds more than {MAX_FILES:,} files")
    if sum(i.file_size for i in infos) > MAX_UNPACKED:
        raise ValueError(f"the bundle unpacks to more than {MAX_UNPACKED >> 30} GB")
    out, links = [], 0
    for i in infos:
        if i.is_dir():
            continue
        name = i.filename.replace("\\", "/")
        parts = name.split("/")
        if name.startswith("/") or ".." in parts or re.search(r'[\x00-\x1f:*?"<>|]', name) or any(_RESERVED.match(p) for p in parts):
            raise ValueError(f"unsafe path in the bundle: {i.filename[:120]!r}")
        if stat.S_ISLNK(i.external_attr >> 16):
            links += 1
            continue
        if i.flag_bits & 1:
            raise ValueError("the bundle is password-protected")
        out.append((i, PurePosixPath(name)))
    return out, links


def _unpack(z: zipfile.ZipFile, members: list, dest: Path) -> None:
    base = _long(dest)
    for info, rel in members:
        target = os.path.join(base, *rel.parts)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with z.open(info) as src, open(target, "wb") as out:
            shutil.copyfileobj(src, out, 1 << 20)
        if sys.platform != "win32" and (info.external_attr >> 16) & 0o111:
            os.chmod(target, 0o755)


# ------------------------------------------------------------------------------------------------------------- the manifest
def _text(v, limit: int = 4000) -> str:
    return v.strip()[:limit] if isinstance(v, str) else ""


def _link(v) -> str:
    v = _text(v, 500)
    return v if v.startswith(("https://", "http://")) else ""


def _inside(d: Path, rel: str) -> Path | None:
    """The file `rel` inside the bundle, or None when it is missing or points outside."""
    p = (d / rel).resolve()
    return p if d.resolve() in p.parents and p.is_file() else None


def _options(raw) -> list[dict]:
    if raw is None:
        return []
    if not isinstance(raw, dict):
        raise ValueError("manifest.json: user_config must be an object")
    out = []
    for key, o in raw.items():
        if not isinstance(o, dict) or not re.match(r"^[A-Za-z0-9_.-]{1,80}$", key):
            raise ValueError(f"manifest.json: bad user_config entry {key[:80]!r}")
        kind = o.get("type", "string")
        if kind not in OPTION_TYPES:
            raise ValueError(f"manifest.json: user_config '{key}' has an unknown type {str(kind)[:40]!r}")
        d = o.get("default")
        default = "\n".join(_plain(x) for x in d) if isinstance(d, list) else "" if d is None else _plain(d)
        num = {k: o[k] if isinstance(o.get(k), (int, float)) and not isinstance(o.get(k), bool) else None for k in ("min", "max")}
        out.append(dict(key=key, type=kind, title=_text(o.get("title"), 200) or key, description=_text(o.get("description"), 1000),
                        required=o.get("required") is True, sensitive=o.get("sensitive") is True, multiple=o.get("multiple") is True, default=default, **num))
    return out


def _plain(v) -> str:
    return ("true" if v else "false") if isinstance(v, bool) else str(v)


def read_manifest(d: Path) -> dict:
    """The parts of an unpacked bundle's manifest that Agent Studio uses, checked. ValueError says what is wrong with it."""
    f = d / "manifest.json"
    if f.stat().st_size > MAX_MANIFEST:
        raise ValueError("manifest.json is too large")
    try:
        m = json.loads(f.read_text(encoding="utf-8-sig"))
    except (ValueError, RecursionError):
        raise ValueError("manifest.json is not valid JSON")
    if not isinstance(m, dict):
        raise ValueError("manifest.json must be an object")
    ver = str(m.get("manifest_version") or m.get("dxt_version") or "")
    if not re.match(r"^0\.\d+(\.\d+)?$", ver):
        raise ValueError(f"manifest version {ver[:20]!r} is not supported (0.x is)")
    name, server = _text(m.get("name"), 200), m.get("server")
    if not name or not _text(m.get("version"), 60):
        raise ValueError("manifest.json needs a name and a version")
    if not isinstance(server, dict) or server.get("type") not in TYPES:
        raise ValueError(f"manifest.json: server.type must be one of {', '.join(TYPES)}")
    kind, entry, cfg = server["type"], _text(server.get("entry_point"), 500), server.get("mcp_config")
    if entry and _inside(d, entry) is None and not (kind == "binary" and _inside(d, entry + ".exe")):
        raise ValueError(f"the bundle's entry point '{entry[:120]}' is not in the bundle")
    if kind == "uv" and _inside(d, "pyproject.toml") is None:
        raise ValueError("a uv bundle needs a pyproject.toml")
    if cfg is None:
        if not entry:
            raise ValueError("manifest.json: server needs an entry_point or an mcp_config")
        path = "${__dirname}/" + entry
        cfg = {"node": dict(command="node", args=[path]), "python": dict(command="python", args=[path]), "binary": dict(command=path),
               "uv": dict(command="uv", args=["run", "--directory", "${__dirname}", entry])}[kind]
    if not isinstance(cfg, dict):
        raise ValueError("manifest.json: server.mcp_config must be an object")
    over = cfg.get("platform_overrides")
    over = over.get(PLATFORM) if isinstance(over, dict) else None
    over = over if isinstance(over, dict) else {}
    command, args = over.get("command") or cfg.get("command"), over["args"] if over.get("args") is not None else cfg.get("args") or []
    env = {**(cfg.get("env") or {}), **(over.get("env") or {})} if isinstance(cfg.get("env") or {}, dict) and isinstance(over.get("env") or {}, dict) else None
    if not isinstance(command, str) or not command.strip() or not isinstance(args, list) or env is None or any(isinstance(x, (dict, list)) for x in [*args, *env.values()]):
        raise ValueError("manifest.json: mcp_config needs a command, a list of args and an env object")
    author, compat = m.get("author"), m.get("compatibility") if isinstance(m.get("compatibility"), dict) else {}
    platforms = compat.get("platforms") if isinstance(compat.get("platforms"), list) else []
    if platforms and PLATFORM not in platforms:
        raise ValueError(f"this bundle does not support {PLATFORM_LABEL[PLATFORM]} (only {', '.join(PLATFORM_LABEL.get(str(p), str(p)[:20]) for p in platforms)})")
    runtimes = compat.get("runtimes") if isinstance(compat.get("runtimes"), dict) else {}
    tools = m.get("tools") if isinstance(m.get("tools"), list) else []
    return dict(name=name, label=_text(m.get("display_name"), 120) or name, version=_text(m.get("version"), 60), description=_text(m.get("description"), 1000),
                author=_text(author.get("name") if isinstance(author, dict) else author, 200), license=_text(m.get("license"), 100),
                homepage=_link(m.get("homepage")) or _link(m.get("documentation")) or _link((m.get("repository") or {}).get("url") if isinstance(m.get("repository"), dict) else ""),
                privacy=[u for u in (_link(x) for x in (m.get("privacy_policies") if isinstance(m.get("privacy_policies"), list) else [])) if u],
                type=kind, command=command.strip(), args=[_plain(a) for a in args], env={str(k): _plain(v) for k, v in env.items() if v is not None},
                options=_options(m.get("user_config")), runtimes={str(k): str(v)[:60] for k, v in runtimes.items() if k in ("node", "python")},
                tools=[dict(name=_text(t.get("name"), 200), description=_text(t.get("description"), 1000)) for t in tools if isinstance(t, dict) and t.get("name")])


# ------------------------------------------------------------------------------------------------------------- values
def clean_values(options: list[dict], values: dict) -> dict[str, str]:
    """The user's settings, checked against the manifest. Everything is text; a `multiple` option holds one value per line; "" clears it."""
    known = {o["key"]: o for o in options}
    bad = sorted(set(values) - set(known))
    if bad:
        raise ValueError(f"unknown setting(s): {', '.join(bad)}")
    out = {}
    for k, raw in values.items():
        o, lines = known[k], [x.strip() for x in str(raw).splitlines() if x.strip()]
        if len(lines) > 1 and not o["multiple"]:
            raise ValueError(f"{o['title']}: enter a single line")
        for v in lines:
            if o["type"] == "number":
                try:
                    n = float(v)
                except ValueError:
                    n = math.nan
                if not math.isfinite(n):
                    raise ValueError(f"{o['title']}: enter a number")
                if (o["min"] is not None and n < o["min"]) or (o["max"] is not None and n > o["max"]):
                    raise ValueError(f"{o['title']}: must be {'at least ' + str(o['min']) if o['max'] is None else 'at most ' + str(o['max']) if o['min'] is None else str(o['min']) + ' to ' + str(o['max'])}")
            elif o["type"] == "boolean" and v not in ("true", "false"):
                raise ValueError(f"{o['title']}: must be true or false")
            elif o["type"] in ("directory", "file") and not Path(v).expanduser().is_absolute():
                raise ValueError(f"{o['title']}: use a full path")
        out[k] = "\n".join(lines)
    return out


def _paths(d: Path | None = None) -> dict[str, str]:
    home = Path.home()
    v = {"HOME": str(home), "DESKTOP": str(home / "Desktop"), "DOCUMENTS": str(home / "Documents"), "DOWNLOADS": str(home / "Downloads"),
         "/": os.sep, "pathSeparator": os.sep}
    return {**v, "__dirname": str(d)} if d else v


def _fill(text: str, table: dict[str, str]) -> str:
    """One pass, so a value that itself looks like ${...} is passed on as it is. Unknown placeholders stay."""
    return _VAR.sub(lambda m: table.get(m.group(1), m.group(0)), text)


def launch(bundle: dict, command: str, args: list[str], values: dict) -> tuple[str, list[str], dict[str, str], str]:
    """(command, args, env, working folder) with every placeholder filled in."""
    d = bundle_dir(bundle["dir"]).resolve()
    if not d.is_dir():
        raise ValueError("the bundle's files are missing - install the .mcpb file again")
    table, many = _paths(d), {}
    for o in bundle["options"]:
        v = str(values.get(o["key"]) or "") or _fill(o["default"], _paths(d))
        lines = v.splitlines()
        if o["type"] in ("directory", "file"):
            lines = [str(Path(x).expanduser()) for x in lines]
        table[f"user_config.{o['key']}"] = ",".join(lines) if o["multiple"] else "\n".join(lines)
        if o["multiple"]:
            many["${user_config.%s}" % o["key"]] = lines
    out_args = [x for a in args for x in (many[a] if a in many else [_fill(a, table)])]
    env = {}
    for k, v in bundle["env"].items():
        filled = _fill(v, table)
        if filled or not _VAR.fullmatch(v):
            env[k] = filled
    cmd = _fill(command, table)
    here = d / cmd                                       # an absolute command wins over d; a bare "node" is no file in the bundle's top folder
    if "/" in cmd or "\\" in cmd:
        exe = here.with_name(here.name + ".exe")
        cmd = str(exe) if sys.platform == "win32" and not here.is_file() and exe.is_file() else str(here) if here.is_file() else cmd
    elif cmd in ("python", "python3"):
        found = shutil.which(cmd) or shutil.which("python" if cmd == "python3" else "python3")
        cmd = found or sys.executable
    return cmd, out_args, env, str(d)


def public(bundle: dict, values: dict) -> dict:
    """What the UI may know about an installed bundle: its options and whether each is set, never a sensitive value."""
    table = _paths(bundle_dir(bundle["dir"]))
    return dict(name=bundle["name"], version=bundle["version"], author=bundle["author"], homepage=bundle["homepage"], type=bundle["type"],
                options=[{**o, "default": _fill(o["default"], table), "set": bool(values.get(o["key"])), "value": "" if o["sensitive"] else values.get(o["key"], "")} for o in bundle["options"]])


# ------------------------------------------------------------------------------------------------------------- stage and install
def _installed(store) -> dict[str, dict]:
    return {m.id: m.bundle for m in store.list() if m.bundle}


def _reserved(store, sid: str) -> bool:
    from . import mcp_catalog
    return store.get(sid) is not None or mcp_catalog.get(sid) is not None


def _suggest_id(store, name: str) -> str:
    base = re.sub(r"[^a-z0-9_-]+", "-", name.lower()).strip("-_")[:26].rstrip("-_")
    base = base if len(base) > 1 else "bundle"
    sid, n = base, 2
    while _reserved(store, sid):
        sid, n = f"{base}-{n}", n + 1
    return sid


def stage(store, file) -> dict:
    """Unpack an uploaded bundle (a seekable binary file) and describe it. Runs nothing from it."""
    from .mcp_registry import missing_tool
    in_use = {b["dir"] for b in _installed(store).values()}
    sweep(in_use)
    size = file.seek(0, os.SEEK_END)
    if size > MAX_UPLOAD:
        raise ValueError(f"the file is larger than {MAX_UPLOAD >> 20} MB")
    file.seek(max(0, size - 64))
    signed = _SIGNATURE in file.read()
    file.seek(0)
    sha = hashlib.file_digest(file, "sha256").hexdigest()
    file.seek(0)
    token = uuid.uuid4().hex
    d = bundle_dir(token)
    try:
        with zipfile.ZipFile(file) as z:
            members, links = _members(z)
            if not any(str(rel) == "manifest.json" for _, rel in members):
                raise ValueError("this is not an MCP bundle: it has no manifest.json at its top level")
            d.mkdir()
            _unpack(z, members, d)
        m = read_manifest(d)
        (root() / f"{token}.json").write_text(json.dumps(dict(sha256=sha)), encoding="utf-8")
    except (zipfile.BadZipFile, NotImplementedError, EOFError, zipfile.zlib.error):
        remove(token)
        raise ValueError("the file is damaged or is not an MCP bundle (.mcpb)")
    except BaseException:
        remove(token)
        raise
    old = next(((i, b) for i, b in _installed(store).items() if b["name"] == m["name"]), None)
    defaults = _paths(d)
    return dict(token=token, id=old[0] if old else _suggest_id(store, m["name"]), replaces=dict(id=old[0], version=old[1]["version"]) if old else None,
                label=m["label"], name=m["name"], version=m["version"], description=m["description"], author=m["author"], license=m["license"], homepage=m["homepage"],
                privacy=m["privacy"], type=m["type"], command=" ".join([m["command"], *m["args"]]), env_names=sorted(m["env"]), runtimes=m["runtimes"], tools=m["tools"],
                needs=missing_tool(m["command"]), signed=signed, sha256=sha, files=len(members), bytes=sum(i.file_size for i, _ in members), links_skipped=links,
                options=[{**o, "default": _fill(o["default"], defaults), "set": bool(old and store.get(old[0]).env.get(o["key"])), "value": ""} for o in m["options"]])


def discard(store, token: str) -> None:
    if token not in {b["dir"] for b in _installed(store).values()}:
        remove(token)


def install(store, token: str, sid: str, label: str = "", values: dict | None = None):
    """Make a staged bundle an MCP server. The same bundle under the same id is an upgrade: its settings, on/off state and agents stay."""
    d = bundle_dir(token)
    meta = root() / f"{token}.json"
    if not meta.is_file() or not d.is_dir() or token in {b["dir"] for b in _installed(store).values()}:
        raise KeyError(token)
    m = read_manifest(d)
    new = clean_values(m["options"], values or {})
    bundle = dict(dir=token, sha256=json.loads(meta.read_text(encoding="utf-8"))["sha256"],
                  **{k: m[k] for k in ("name", "version", "author", "homepage", "type", "env", "options")})
    requires = [o["key"] for o in m["options"] if o["required"] and not o["default"]]
    old = store.get(sid)
    if old is not None and not (old.bundle and old.bundle["name"] == m["name"]):
        raise ValueError(f"MCP server '{sid}' already exists")
    if old is None:
        if _reserved(store, sid):
            raise ValueError(f"'{sid}' is the id of a server in the catalog - choose another one")
        srv = store.add(sid, label.strip() or m["label"], m["description"], "stdio", m["command"], m["args"], None, {k: v for k, v in new.items() if v})
        store.set_bundle(sid, bundle, requires)
        return store.get(srv.id)
    keep = {o["key"] for o in m["options"]}
    env = {k: v for k, v in {**old.env, **new}.items() if k in keep and v}
    store.set_bundle(sid, bundle, requires, label=label.strip() or old.label, description=m["description"], command=m["command"], args=m["args"], env=env)
    remove(old.bundle["dir"])
    return store.get(sid)
