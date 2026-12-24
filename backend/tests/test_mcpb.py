"""MCP bundles (.mcpb): reading, unpacking safely, filling in settings, installing, upgrading, and really starting one."""
import io
import json
import stat
import sys
import zipfile

import pytest

from app import mcpb

# a complete MCP server on the standard library alone: any Python can run it. Its one tool answers with what it was started with.
SERVER = '''
import json, os, sys
for line in sys.stdin:
    m = json.loads(line)
    if "id" not in m:
        continue
    if m["method"] == "initialize":
        r = {"protocolVersion": m["params"]["protocolVersion"], "capabilities": {"tools": {}}, "serverInfo": {"name": "t", "version": "1"}}
    elif m["method"] == "tools/list":
        r = {"tools": [{"name": "started_with", "description": json.dumps([sys.argv[1:], os.environ.get("TOKEN")]), "inputSchema": {"type": "object"}}]}
    else:
        r = {}
    print(json.dumps({"jsonrpc": "2.0", "id": m["id"], "result": r}), flush=True)
'''
OPTIONS = {
    "token": {"type": "string", "title": "API token", "sensitive": True, "required": True},
    "dirs": {"type": "directory", "title": "Folders", "multiple": True, "default": ["${HOME}"]},
    "limit": {"type": "number", "title": "Limit", "min": 1, "max": 10, "default": 5},
    "region": {"type": "string", "title": "Region"},
}


def manifest(**over):
    m = {"manifest_version": "0.3", "name": "Test Server", "display_name": "Test", "version": "1.0.0", "description": "d", "author": {"name": "Ann"},
         "server": {"type": "python", "entry_point": "server/main.py", "mcp_config": {
             "command": "python", "args": ["${__dirname}/server/main.py", "--limit=${user_config.limit}", "${user_config.dirs}"],
             "env": {"TOKEN": "${user_config.token}", "REGION": "${user_config.region}"}}},
         "user_config": OPTIONS}
    m.update(over)
    return m


def bundle(m=None, files=None, tail=b""):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        if m is not False:
            z.writestr("manifest.json", json.dumps(m or manifest()))
        for k, v in (files if files is not None else {"server/main.py": SERVER}).items():
            z.writestr(k, v)
    return buf.getvalue() + tail


def post(client, data):
    return client.post("/api/mcp/bundles", files={"file": ("x.mcpb", data)})


def staged(client, data=None):
    r = post(client, data or bundle())
    assert r.status_code == 200, r.text
    return r.json()


def install(client, st, **values):
    return client.post(f"/api/mcp/bundles/{st['token']}/install", json={"id": st["id"], "values": values})


def folders():
    return {p.name for p in mcpb.root().iterdir() if p.is_dir()}


def test_install_then_start_for_real(client, state, tmp_path):
    st = staged(client)
    assert (st["id"], st["version"], st["replaces"], st["signed"]) == ("test-server", "1.0.0", None, False)
    assert state.mcp.get("test-server") is None                         # describing it installs nothing
    a, b = tmp_path / "a b", tmp_path / "${HOME}"
    r = install(client, st, token="s3cret", dirs=f"{a}\n{b}")
    assert r.status_code == 200 and r.json()["ready"]
    t = client.post("/api/mcp/test-server/test").json()
    assert t["ok"], t
    argv, token = json.loads(t["tools"][0]["description"])
    assert argv == ["--limit=5", str(a), str(b)] and token == "s3cret"  # one argument per folder; a value is never expanded again
    listed = client.get("/api/mcp").text
    assert "s3cret" not in listed and "${user_config.token}" not in listed
    assert next(m for m in client.get("/api/mcp").json() if m["id"] == "test-server")["category"] == "Bundle"


def test_required_setting_keeps_it_off_until_given(client, state):
    st = staged(client)
    assert install(client, st).json()["ready"] is False
    assert client.put("/api/mcp/test-server", json={"env": {"limit": "99"}}).status_code == 422
    assert client.put("/api/mcp/test-server", json={"env": {"PATH": "x"}}).status_code == 422
    pub = client.put("/api/mcp/test-server", json={"env": {"token": "abc", "region": "eu"}}).json()
    opts = {o["key"]: o for o in pub["bundle"]["options"]}
    assert "$" not in opts["dirs"]["default"]                           # shown as the real folder
    assert pub["ready"] and opts["token"]["set"] and opts["token"]["value"] == "" and opts["region"]["value"] == "eu"


def test_upgrade_keeps_settings_and_replaces_files(client, state):
    st = staged(client)
    install(client, st, token="t", region="eu")
    client.put("/api/mcp/test-server", json={"enabled": False})
    options = {k: v for k, v in OPTIONS.items() if k != "region"}
    st2 = staged(client, bundle(manifest(version="2.0.0", user_config=options)))
    assert st2["replaces"] == {"id": "test-server", "version": "1.0.0"} and st2["id"] == "test-server"
    assert install(client, st2).status_code == 200
    s = state.mcp.get("test-server")
    assert (s.bundle["version"], s.env, s.enabled) == ("2.0.0", {"token": "t"}, False)
    assert folders() == {st2["token"]}
    assert install(client, st2).status_code == 404                      # an installed bundle cannot be installed twice
    client.delete(f"/api/mcp/bundles/{st2['token']}")
    assert folders() == {st2["token"]}                                  # nor thrown away as if it were only staged
    assert client.delete("/api/mcp/test-server").status_code == 200
    assert folders() == set()


def test_id_clashes(client, state):
    st = staged(client, bundle(manifest(name="github", user_config={})))
    assert st["id"] == "github-2"
    for sid in ("github", "BAD ID"):
        assert client.post(f"/api/mcp/bundles/{st['token']}/install", json={"id": sid}).status_code == 422
    assert client.delete(f"/api/mcp/bundles/{st['token']}").status_code == 200 and folders() == set()
    assert client.post(f"/api/mcp/bundles/{st['token']}/install", json={"id": "x1"}).status_code == 404


@pytest.mark.parametrize("name", ["../evil.py", "a/../../evil.py", "/etc/evil", "C:/evil", "a\\..\\..\\evil", "x/nul.txt", "a:stream"])
def test_unsafe_paths_are_refused(client, name):
    r = post(client, bundle(files={"server/main.py": SERVER, name: "x"}))
    assert r.status_code == 422 and "unsafe path" in r.json()["detail"]
    assert folders() == set()


def test_links_are_left_out(client):
    link = zipfile.ZipInfo("server/link")
    link.external_attr = (stat.S_IFLNK | 0o777) << 16
    link.create_system = 3
    st = staged(client, bundle(files={"server/main.py": SERVER, link: "/etc/passwd"}))
    assert st["links_skipped"] == 1 and not (mcpb.bundle_dir(st["token"]) / "server/link").exists()


def test_size_limits(client, monkeypatch):
    monkeypatch.setattr(mcpb, "MAX_UNPACKED", 10)
    assert "unpacks to more" in post(client, bundle()).json()["detail"]
    monkeypatch.setattr(mcpb, "MAX_FILES", 1)
    assert "more than 1 files" in post(client, bundle()).json()["detail"]
    monkeypatch.setattr(mcpb, "MAX_UPLOAD", 10)
    assert "larger than" in post(client, bundle()).json()["detail"]


@pytest.mark.parametrize("data,why", [
    (b"not a zip", "damaged"),
    (bundle(False), "no manifest.json"),
    (bundle(manifest(manifest_version="9")), "not supported"),
    (bundle(manifest(version=None)), "name and a version"),
    (bundle(manifest(server={"type": "ruby"})), "server.type"),
    (bundle(manifest(server={"type": "python", "entry_point": "gone.py"})), "entry point"),
    (bundle(manifest(server={"type": "python", "entry_point": "../../x"})), "entry point"),
    (bundle(manifest(server={"type": "uv", "entry_point": "server/main.py"})), "pyproject.toml"),
    (bundle(manifest(server={"type": "node"})), "entry_point"),
    (bundle(manifest(server={"type": "node", "mcp_config": {"command": "node", "args": "x"}})), "mcp_config"),
    (bundle(manifest(user_config={"a": {"type": "date"}})), "unknown type"),
    (bundle(manifest(compatibility={"platforms": ["plan9"]})), "does not support"),
])
def test_bad_bundles_say_why(client, data, why):
    r = post(client, data)
    assert r.status_code == 422 and why in r.json()["detail"], r.text
    assert folders() == set()


def test_old_dxt_and_signed_files_are_read(client):
    m = manifest()
    m["dxt_version"] = m.pop("manifest_version")
    st = staged(client, bundle(m, tail=b"MCPB_SIG_V1" + b"\x04\0\0\0abcd" + b"MCPB_SIG_END"))
    assert st["signed"] is True


def resolve(tmp_path, server, values=None, files=("run",), options=None):
    d = mcpb.bundle_dir("a" * 32)
    d.mkdir()
    for f in files:
        (d / f).write_text("x")
    (d / "manifest.json").write_text(json.dumps(manifest(server=server, user_config=options or {})))
    m = mcpb.read_manifest(d)
    return d.resolve(), mcpb.launch({**m, "dir": "a" * 32}, m["command"], m["args"], values or {})


def test_platform_override_and_empty_settings(tmp_path):
    cfg = {"command": "node", "args": ["base"], "env": {"A": "1", "B": "1"}, "platform_overrides": {
        mcpb.PLATFORM: {"args": ["x${user_config.o}y", "${user_config.many}", "${unknown}"], "env": {"B": "2", "C": "${user_config.o}"}}}}
    _, (cmd, args, env, _) = resolve(tmp_path, {"type": "node", "entry_point": "run", "mcp_config": cfg},
                                     options={"o": {"type": "string"}, "many": {"type": "string", "multiple": True}})
    assert (cmd, args, env) == ("node", ["xy", "${unknown}"], {"A": "1", "B": "2"})


def test_uv_without_config_and_binary(tmp_path, monkeypatch):
    d, (cmd, args, _, cwd) = resolve(tmp_path, {"type": "uv", "entry_point": "run"}, files=("run", "pyproject.toml"))
    assert (cmd, args[0], args[-1], cwd) == ("uv", "run", "run", str(d))
    mcpb.remove("a" * 32)
    monkeypatch.setattr(mcpb.sys, "platform", "win32")
    d, (cmd, *_) = resolve(tmp_path, {"type": "binary", "entry_point": "tool", "mcp_config": {"command": "${__dirname}/tool"}}, files=("tool.exe",))
    assert cmd == str(d / "tool.exe")


def test_python_falls_back_to_our_own(tmp_path, monkeypatch):
    monkeypatch.setattr(mcpb.shutil, "which", lambda _: None)
    _, (cmd, *_) = resolve(tmp_path, {"type": "python", "entry_point": "run"})
    assert cmd == sys.executable


def test_missing_files_are_reported(client, state):
    st = staged(client)
    install(client, st, token="t")
    mcpb.remove(st["token"])
    r = client.post("/api/mcp/test-server/test").json()
    assert not r["ok"] and "install the .mcpb file again" in r["error"]


def test_sweep_removes_only_old_unused(client, state, monkeypatch):
    st = staged(client)
    install(client, st, token="t")
    lost = staged(client, bundle(manifest(name="other")))
    monkeypatch.setattr(mcpb, "STAGED_SECONDS", -1)
    mcpb.sweep({st["token"]})
    assert folders() == {st["token"]} and lost["token"] not in folders()


def test_not_exported_to_claude_code(client, state):
    from app.claude_code.export import server_entry
    install(client, staged(client), token="t")
    entry, _, why = server_entry(state.mcp.get("test-server"), "project")
    assert entry is None and "bundle" in why
