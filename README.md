<div align="center">

# Agent Studio

**A desktop workbench for building, running and testing AI agents, with any model, on your own PC.**

![Version](https://img.shields.io/badge/version-1.1.0-b5502d) ![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078d4) ![Backend coverage](https://img.shields.io/badge/backend%20coverage-100%25-2e8b57) ![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-orange)

<img src="docs/screenshots/chat.png" alt="The Agent Studio chat screen: a conversation with a local model, a small table in the answer, the sidebar on the left" width="900">

<sub>The screenshots in this README are the real app, captured from a throw-away copy with demo chats answered by a small local model (Ollama, <code>qwen3:8b</code>). No numbers here are benchmarks.</sub>

</div>

## Why Agent Studio

- **Honest by design.** Every claim the app makes about itself is checked: a verified edit that fails is rolled back, a security score says what it measures and what it cannot, and a feature that is not finished says so instead of pretending.
- **Spend caps before every call.** Each model provider has a hard cap. The guard reserves the worst-case cost *before* the call and refuses it if the cap would be crossed, so a runaway agent cannot overspend ([how the guard works](docs/DEVELOPING.md#how-the-guard-works)).
- **Local first.** The server listens on `127.0.0.1` only, there is no analytics and no automatic update check, and your chats, agents and keys stay in a folder on your PC. Models can be local (Ollama) or cloud, through one interface.
- **One place for the whole loop.** Build agents and teams, give them tools, run them, schedule them, test them with evaluations and attack them with red-team tools, all in the same app.

## Tour

<table>
<tr>
<td width="50%"><img src="docs/screenshots/agents.png" alt="Agent Studio screen: the team of agents on the left, the editor on the right, a delegation tree under the list"><br><b>Agents and teams.</b> Pro/Flash model tiers, sub-agents, tools, MCP servers, skills, memory, knowledge, and a security score for each agent.</td>
<td width="50%"><img src="docs/screenshots/workflows.png" alt="The workflow editor with four connected boxes: task input, two AI prompts, result"><br><b>Workflows.</b> A box-and-arrow editor with schedules, webhooks, notifications, versions and test runs.</td>
</tr>
<tr>
<td><img src="docs/screenshots/mcp-servers.png" alt="The MCP servers page: status counters and a grid of server cards"><br><b>MCP servers.</b> A curated, pinned list plus your own, shown as cards with status and access badges, and each can be tested.</td>
<td><img src="docs/screenshots/dashboard.png" alt="The dashboard: spend this month, messages, daily spend chart, spend against caps, external agents"><br><b>Dashboard.</b> Spend against caps, activity, what is running and what is ready.</td>
</tr>
<tr>
<td><img src="docs/screenshots/security-scorecard.png" alt="The Security page: a score against the OWASP lists, per-agent scores and Science Lab checks"><br><b>Security scorecard.</b> Your settings against the OWASP lists of AI risks, with what to do for every gap.</td>
<td><img src="docs/screenshots/red-team.png" alt="The Red team tab: garak, PyRIT and promptfoo cards, each with an Install button"><br><b>Red team.</b> garak, PyRIT and promptfoo, installed on demand and pointed at your own agents through a temporary local address.</td>
</tr>
<tr>
<td><img src="docs/screenshots/evals.png" alt="Evaluations: a ready-made citation-validity test set with its cases and pass/fail checks"><br><b>Evaluations.</b> Test sets of prompts with simple pass/fail checks; ready-made sets for the Science Lab.</td>
<td><img src="docs/screenshots/science-lab.png" alt="The Science Lab: search an open data source such as PubMed, with tabs for investigation, compute, report and safety"><br><b>Science Lab.</b> Open data sources and exact calculations, with evidence kept for every claim.</td>
</tr>
</table>

Also in the box: live voice (local or Gemini Live with an avatar and a running cost meter), Apps studio, Canvas, rich answers (tables, charts, maps), skills, knowledge and memory, external coding agents over ACP, deploy-an-agent-to-Claude-Code, built-in docs and an assistant.

## Three looks

Settings > Appearance: **Claude** (the default), **OpenAI** and **Custom**, each in light, dark or follow-my-computer. Custom lets you choose five colours per mode, fonts you already have installed, text size and corner roundness, with a readability check.

<div align="center">
<img src="docs/screenshots/three-looks.png" alt="The same chat in three looks: Claude light, OpenAI dark and a custom purple light look" width="900">
<br><sub>Claude (light), OpenAI (dark) and a custom purple look.</sub>
<br><br>
<img src="docs/screenshots/appearance-custom.png" alt="Settings, Appearance: the three look tiles and the five custom colour fields with hex values" width="520">
</div>

## On a phone-sized window

Every page is checked at phone width, with no sideways scrolling.

<div align="center"><img src="docs/screenshots/phone.png" alt="The chat and the agent list at phone width" width="420"></div>

## Architecture

```mermaid
flowchart LR
  UI["Next.js UI<br/>(static export)"] --> API["FastAPI backend<br/>Google ADK agents"]
  API --> GUARD{"Spend-cap guard<br/>reserve, call, settle"}
  GUARD --> LLM["LiteLLM providers<br/>OpenAI, Anthropic, Google, Bedrock,<br/>OpenRouter, Ollama, custom"]
  API --> ACP["External agents over ACP<br/>Claude Code, Cursor, Codex..."]
  API --> MCP["MCP servers<br/>(pinned versions)"]
  API --> BOX["Docker sandbox<br/>(fails closed)"]
  API --> DB[("SQLite data folder<br/>chats, agents, keys, ledger")]
  EL["Electron shell"] -. starts and shows .-> API
```

The guard sits in the path of every model call made through Agent Studio's own providers. Agents driven over ACP and cloud runtimes bill to their own accounts and are not under these caps.

## Install (Windows)
Download `Agent-Studio-Setup-<version>.exe` from the GitHub release and run it. It installs for your user only (no admin
rights), adds Start-menu and desktop shortcuts, and keeps your data in `%APPDATA%\Agent Studio\data` (chats, agents,
settings, saved keys, tools you install later). Uninstalling asks whether to delete that data; the default keeps it.

- The installer is **not code-signed**, so Windows SmartScreen shows "Windows protected your PC": choose *More info* then *Run anyway*.
- The first start after installing is slower than later ones while Windows Defender checks the new files (measured on
  the build PC: about 10 s, then 7 s). The start window shows the elapsed time and what the server is loading; it never
  gives up while the server is still working.
- Python is included. Optional parts install themselves on demand into the data folder (local voice, red-team tools, guard
  and decision models, Ollama). **Node.js 22+** is needed only for coding agents (Claude Code, Codex...), MCP servers started
  with `npx`, and promptfoo; **Docker** only for the code sandbox and vector-database stores. *Setup* shows what is missing.
- Logs: `%APPDATA%\Agent Studio\data\logs\server.log`.

### Build the installer from source
```powershell
npm run setup           # once: backend venv + frontend deps
npm --prefix electron install
npm run pack            # -> electron\dist\Agent-Studio-Setup-<version>.exe
```
`scripts/pack.mjs` builds the static UI with a same-origin API (`NEXT_PUBLIC_API_BASE=""`), copies a private Python
runtime (the Python the backend venv was made from, plus the venv's packages without the test tools) and the backend,
skills and sandbox Dockerfile into `electron/stage/studio`, byte-compiles it, checks the server imports, then runs
electron-builder (NSIS, per-user). The installed app starts the bundled server on a free loopback port; that server also
serves the UI (`AGENT_STUDIO_WEB_DIR`), so the window, API and Live WebSocket share one origin. Closing the window stops
the server and everything it started (process-tree kill).

## Features in one list (1.0)
- **Agents**: your own agents and agent teams on Google ADK (Pro/Flash tiering, sub-agents, verified file edits with rollback, sandboxed code, MCP servers, skills, memory, knowledge/RAG), plus external coding agents over ACP (Claude Code, Cursor, Kiro, Codex...).
- **Models**: any provider through LiteLLM (OpenAI, Anthropic, Google/Vertex, Bedrock, OpenRouter, Ollama, any OpenAI-compatible endpoint), each with a hard spend cap enforced before every call.
- **Build**: workflow editor with schedules, webhooks and notifications; Apps studio; Canvas; rich answers (tables, charts, maps).
- **Trust**: guardrails, evaluations, security scorecard, red-team runners (promptfoo, garak, PyRIT), agent identity, AI-BOM.
- **Talk**: live voice (local or Gemini Live with avatar) with a running cost meter. **Science Lab**, built-in docs and assistant, deploy an agent to Claude Code. Three looks (Claude, OpenAI, Custom) in Settings > Appearance.

## Privacy and security notes
- **Local first.** The server listens on `127.0.0.1` only (the desktop app remembers its port, so the window keeps its address from one start to the next) and rejects foreign `Host`
  headers and origins. Starting the app contacts nobody (LiteLLM's price and header lists are read from the copies inside the
  package). There is no analytics and no automatic update check. Telemetry stays on this PC (Settings > Telemetry); forwarding
  to your own collector is off until you set an address.
- **What opening a page can contact.** The install list under *Settings > External agents* lists installable coding agents: it reads the public
  ACP registry (`cdn.agentclientprotocol.com`, one request) and asks npm (`registry.npmjs.org`, through the `npm` command if Node.js is installed)
  for package versions (one request per package). Nothing about you is sent; offline, a snapshot inside the app is used and the look-up is not repeated for
  5 minutes. A provider you have not switched on never loads its live model list with sign-in found on this PC (gcloud, AWS,
  an environment variable). A coding-agent program you installed yourself (for example Antigravity) may contact its own vendor
  when Agent Studio runs it to read its version. Everything else (model calls, MCP servers, downloads) happens only when you use it.
- **Your data** (chats, agents, settings, saved keys, tools installed later) lives in `%APPDATA%\Agent Studio\data`.
- **Keys** are stored in the local database in that folder, are never returned by the API and are hidden in logs, exports and
  the AI-BOM. They are **not encrypted separately**: anyone who can read your Windows profile can read them. Prefer
  per-provider keys with low spend caps, and use `gcloud`/AWS profile sign-in where a provider offers it.
- **Spend caps** apply to model calls made through Agent Studio's own providers. Agents driven over ACP (Claude Code, Cursor,
  Kiro, ...) and cloud runtimes bill to their own accounts and are **not** under these caps; Agent Studio only logs what they report.
- **Code and tools** run in a sandbox (Docker) that fails closed; without Docker, code execution stays off. Installed MCP
  servers and agents act with the permissions you give them: read their entry on the MCP page first.
- **Downloads on demand** (voice, guard and decision models, red-team tools, frameworks) show their size and licence first.
  Some model licences limit commercial use (see `THIRD-PARTY-NOTICES.md`).
- The installer is **not code-signed**. Check the SHA-256 on the release page against the file you downloaded.

## Known limits (1.0)
- Windows 10/11 x64 only; macOS and Linux were never run.
- Not tested on a clean PC or VM (Python, Node.js, Ollama and Docker absence was simulated), nor with a real microphone in the
  packaged window. Most cloud providers were not exercised live.
- Small local models (for example an 8B model) often pick the wrong tool; that is the model, not the app.
- No free "code" box in workflows (it would bypass the sandbox); no 3D molecule viewer; no Edison/AlphaEvolve adapters.
- Text-size and corner settings do not scale every padding or icon; custom fonts must already be installed.

## Quality
The 1.0.0 release run: backend 3069 tests passed, 0 failed, covering 100% of 35,957 statements; frontend 187 files and 2663 tests passed; `tsc` clean; a look audit of 6 looks x 41 pages x desktop and phone (492 page loads) with 0 failed loads, 0 sideways scrolls and 0 console errors. The 1.0.1 changes were checked with the affected tests. For 1.1.0 the full suites passed again (backend 3120 passed, 5 skipped; frontend 2691 passed), without a new coverage run or look audit. Details and what was not verified are in [`CHANGELOG.md`](CHANGELOG.md).

## Documentation
- [`CHANGELOG.md`](CHANGELOG.md): release notes.
- [`docs/DEVELOPING.md`](docs/DEVELOPING.md): run from source, code layout, the spend guard and every feature area in detail.
- [`docs/SETTINGS.md`](docs/SETTINGS.md), [`docs/SCIENCE-LAB.md`](docs/SCIENCE-LAB.md), [`docs/LIVE-MODE.md`](docs/LIVE-MODE.md), [`docs/DESIGN-REVIEW.md`](docs/DESIGN-REVIEW.md), [`docs/ROADMAP.md`](docs/ROADMAP.md), [`docs/gcp-backstop/`](docs/gcp-backstop): topic guides.
- The app has its own documentation beside every screen (Ctrl+/) and an assistant.

## Licences
**Free for personal and noncommercial use, paid for companies.** Agent Studio is source-available under the
[PolyForm Noncommercial License 1.0.0](LICENSE): free for personal use, hobby projects, research, education and non-profits.
Any commercial use, including use by a company at work, needs a paid commercial licence: see [`COMMERCIAL.md`](COMMERCIAL.md).
It is not an open-source licence. Third-party software and models keep their own licences and are listed in
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md); release notes are in [`CHANGELOG.md`](CHANGELOG.md).

## Run from source
Prerequisites: Python 3.11 or newer, Node.js 20 or newer.

```powershell
npm install          # root dev tooling
npm run setup        # backend venv + pip deps + frontend deps (one time)
npm run dev          # API http://127.0.0.1:8765 + UI http://127.0.0.1:3100
```

Open http://127.0.0.1:3100 and follow the Setup guide (add a provider key, or install Ollama for local models). The rest (tests, demos, the sandbox image, the desktop window, code layout and every feature area) is in [`docs/DEVELOPING.md`](docs/DEVELOPING.md).
