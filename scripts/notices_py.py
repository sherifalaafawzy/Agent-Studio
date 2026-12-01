"""Print the licence metadata of every installed Python distribution as JSON (used by gen-notices.mjs)."""
import importlib.metadata as md
import json
import re

rows = []
for d in md.distributions():
    m = d.metadata
    lic = (m.get("License-Expression") or "").strip()
    if not lic:
        lic = (m.get("License") or "").strip().split("\n")[0][:80]
    cls = [c.split("::")[-1].strip() for c in (m.get_all("Classifier") or []) if c.startswith("License ::")]
    if not lic or len(lic) > 70:
        lic = " / ".join(cls) or lic or "see package"
    url = m.get("Home-page") or next((u.split(",")[-1].strip() for u in (m.get_all("Project-URL") or []) if u.lower().startswith(("homepage", "source", "repository"))), "")
    rows.append(dict(name=m["Name"], version=d.version, license=lic, url=url))
rows.sort(key=lambda r: r["name"].lower())
print(json.dumps(rows))
