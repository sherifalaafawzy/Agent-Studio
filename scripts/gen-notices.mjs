// Generates THIRD-PARTY-NOTICES.md at the repo root: the licences of everything Agent Studio ships or loads.
//   node scripts/gen-notices.mjs
// Python packages come from the backend venv (the same ones `npm run pack` copies into the installer); their own licence
// files stay in each package's dist-info inside the installed app. Front-end (npm) packages are compiled into the web
// bundle, so their licence texts are copied here in full (identical texts shown once).
import { execFileSync, execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const py = path.join(ROOT, "backend", ".venv", "Scripts", "python.exe");

const pyRows = JSON.parse(execFileSync(py, [path.join(ROOT, "scripts", "notices_py.py")], { maxBuffer: 1 << 26 }).toString());

let list = "";
try { list = execSync("npm ls --omit=dev --all --parseable", { cwd: path.join(ROOT, "frontend"), maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).toString(); }
catch (e) { list = (e.stdout || "").toString(); }
const npm = new Map();
for (const p of list.split(/\r?\n/).filter(Boolean)) {
  const pj = path.join(p, "package.json");
  if (!fs.existsSync(pj)) continue;
  let j; try { j = JSON.parse(fs.readFileSync(pj, "utf8")); } catch { continue; }
  if (!j.name || path.resolve(p) === path.join(ROOT, "frontend")) continue;
  const lic = typeof j.license === "string" ? j.license : j.license?.type || (j.licenses || []).map((l) => l.type).join(" OR ") || "see package";
  let text = "";
  for (const f of fs.readdirSync(p)) if (/^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f)) { text = fs.readFileSync(path.join(p, f), "utf8").trim(); break; }
  const repo = (typeof j.repository === "string" ? j.repository : j.repository?.url) || j.homepage || "";
  npm.set(`${j.name}@${j.version}`, { name: j.name, version: j.version, lic, repo: repo.replace(/^git\+/, "").replace(/\.git$/, ""), text });
}
const npmRows = [...npm.values()].sort((a, b) => a.name.localeCompare(b.name));

const out = [];
const push = (...l) => out.push(...l);
push("# Third-party notices", "",
  "Agent Studio's own code is © its author and is not covered by the licences below. This file lists the third-party",
  "software and data it ships or can load, with each licence. Regenerate it with `node scripts/gen-notices.mjs`.", "",
  "## 1. Bundled with the Windows installer", "",
  "### 1.1 Desktop shell", "",
  "- **Electron** (MIT) and the **Chromium** it contains (BSD-3-Clause and many others). The installer puts Electron's `LICENSE.electron.txt` and",
  "  `LICENSES.chromium.html` next to `Agent Studio.exe`; they are the authoritative list for the shell.",
  "- **Python 3.12** runtime (PSF License), copied from python.org's own install; its `LICENSE.txt` sits beside `python.exe`.",
  "- **Microsoft Visual C++ runtime DLLs** (`msvcp140*.dll`, `vcruntime140*.dll`, `concrt140.dll`, `vcomp140.dll`) are redistributable files, shipped under Microsoft's redistribution terms.", "",
  "### 1.2 Bundled data and assets", "",
  "- **Natural Earth** 1:110m land outline (public domain) used by the offline map.",
  "- **MapLibre GL** worker (BSD-3-Clause), see the front-end table below.",
  "- No fonts are bundled. The interface uses system fonts; custom fonts are only the ones already installed on your PC.", "",
  `### 1.3 Python packages (${pyRows.length})`, "",
  "Each package keeps its own licence file inside its `dist-info` folder in the installed app (`resources\\studio\\python\\Lib\\site-packages`).", "",
  "| Package | Version | Licence |", "|---|---|---|");
for (const r of pyRows) push(`| ${r.name} | ${r.version} | ${r.license.replace(/\|/g, "/")} |`);
push("", "Notes on the less common licences:", "",
  "- **psycopg / psycopg-binary** (LGPL-3.0): an ordinary installed Python package that is not modified. You can replace it with another version",
  "  by installing it into the same folder. Source: https://github.com/psycopg/psycopg",
  "- **certifi** and **tqdm** (MPL-2.0): file-level copyleft; unmodified. Source: https://github.com/certifi/python-certifi, https://github.com/tqdm/tqdm",
  "- **agent-client-protocol** (Apache-2.0): its metadata carries no licence field, but the package ships the Apache-2.0 `LICENSE` file.",
  "- **python-dateutil** is dual-licensed (BSD / Apache-2.0).", "",
  `### 1.4 Front-end packages compiled into the web bundle (${npmRows.length})`, "",
  "| Package | Version | Licence |", "|---|---|---|");
for (const r of npmRows) push(`| ${r.name} | ${r.version} | ${r.lic.replace(/\|/g, "/")} |`);
push("", "Notes: `caniuse-lite` data is CC-BY-4.0 (https://github.com/browserslist/caniuse-lite, attribution to caniuse.com). The `@img/sharp-win32-x64`",
  "package (Apache-2.0 and LGPL-3.0-or-later libvips) is a build-time image tool of the web framework; the packaged app serves a static export and does not include it.", "",
  "## 2. Downloaded only if you choose to (not in the installer)", "",
  "Agent Studio shows each licence in the app and asks you to accept it before installing. They are listed here so you can check before you enable one.", "",
  "| Item | Licence | What to watch |", "|---|---|---|",
  "| d1-2B / d1-3B decision models (Liquid AI) | LFM Open License v1.0 | Commercial use is licensed only below US$10M annual revenue (group-wide). |",
  "| TimesFM 3.0 (Google) | TimesFM Non-Commercial License v1.0 | Non-commercial use only. |",
  "| Timestral 5M / 28M / 209M (Mistral AI) | Modified MIT | Not licensed commercially above US$20M monthly revenue. |",
  "| ci-proto (Continuous Intelligence) | ci-proto Code and Model Licence v1.0 (Apache-2.0 based) | Read the licence before commercial use. |",
  "| Chronos-2 (Amazon), Toto 2.0 (Datadog) | Apache-2.0 | |",
  "| Kronos-base (NeoQuasar) | MIT | |",
  "| Llama Guard 3 (Meta, via Ollama) | Llama 3 Community License | Acceptable-use policy and attribution (\"Built with Llama\") apply; very large companies need a Meta licence. |",
  "| ShieldGemma (Google, via Ollama) | Gemma Terms of Use | Use restrictions apply. |",
  "| Granite Guardian (IBM, via Ollama) | Apache-2.0 | |",
  "| Qwen3 models (Alibaba, via Ollama) | Apache-2.0 for most sizes | Check the model card of the size you pull. |",
  "| faster-whisper, Whisper conversions (Systran) | MIT | |",
  "| kokoro-onnx (MIT) and Kokoro-82M weights | Apache-2.0 | |",
  "| garak (NVIDIA) | Apache-2.0 | Red-team tool, installed on demand. |",
  "| PyRIT (Microsoft) | MIT | Red-team tool, installed on demand. |",
  "| promptfoo | MIT | Red-team tool, installed on demand. |",
  "| Agent frameworks (LangGraph, Pydantic AI, OpenAI Agents SDK, Microsoft Agent Framework, Claude Agent SDK, Strands, Google ADK) | MIT or Apache-2.0 | Installed on demand. |",
  "| MCP servers from the catalog | Listed per server in the app (MCP page) | Each runs from its own package. |",
  "| Ollama, Docker Desktop, Node.js | Their own licences | Installed separately by you; Docker Desktop has paid-use terms for larger companies. |", "",
  "## 3. Front-end licence texts", "",
  "Texts are shown once; the packages that use each are listed under it.", "");
const groups = new Map();
for (const r of npmRows) {
  const t = r.text || `(No licence file in the package; it declares ${r.lic}.)`;
  const h = crypto.createHash("sha1").update(t.replace(/\s+/g, " ").replace(/Copyright[^\n]*/gi, "")).digest("hex");
  if (!groups.has(h)) groups.set(h, { text: t, pk: [] });
  groups.get(h).pk.push(`${r.name}@${r.version}`);
}
for (const g of [...groups.values()].sort((a, b) => b.pk.length - a.pk.length)) {
  push("<details><summary>" + g.pk.slice(0, 6).join(", ") + (g.pk.length > 6 ? ` and ${g.pk.length - 6} more` : "") + "</summary>", "", "Used by: " + g.pk.join(", "), "", "```", g.text.replace(/```/g, "'''"), "```", "", "</details>", "");
}
fs.writeFileSync(path.join(ROOT, "THIRD-PARTY-NOTICES.md"), out.join("\n"));
console.log(`THIRD-PARTY-NOTICES.md: ${pyRows.length} python, ${npmRows.length} npm, ${groups.size} distinct texts, ${Math.round(out.join("\n").length / 1024)} KB`);
