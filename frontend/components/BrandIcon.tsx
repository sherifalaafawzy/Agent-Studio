// A small square tile that identifies a service: its brand mark when one is bundled, a plain glyph for built-in tools
// ("Filesystem", "Memory"…), or a plain glyph for its kind (a spark for a model provider with no mark of its own, a cloud, a terminal for a coding agent…).
// Every tile is an icon, never two letters. Every tile has the same size and neutral colours, so rows line up and
// both themes work without per-brand contrast checks. The tile is decoration: it always sits beside the visible name.
import { BRAND_PATHS } from "@/lib/brandIcons";

/** id or word in the name → slug in BRAND_PATHS. Keys are lower-case with only letters and digits. */
const BRAND: Record<string, string> = {
  git: "git", elevenlabs: "elevenlabs", github: "github", brave: "brave", bravesearch: "brave", docker: "docker", codesandbox: "docker", eslint: "eslint", snyk: "snyk",
  xero: "xero", hubspot: "hubspot", airtable: "airtable", notion: "notion", shopify: "shopify", shopifydev: "shopify", googleanalytics: "googleanalytics", figma: "figma",
  freecad: "freecad", opentofu: "opentofu", kubernetes: "kubernetes", k8s: "kubernetes", chromedevtools: "googlechrome", chrome: "googlechrome", duckdb: "duckdb", motherduck: "duckdb",
  postgres: "postgresql", postgresql: "postgresql", clickhouse: "clickhouse", mongodb: "mongodb", mongo: "mongodb", neo4j: "neo4j", sqlite: "sqlite", qdrant: "qdrant",
  huggingface: "huggingface", kaggle: "kaggle", mlflow: "mlflow", arxiv: "arxiv",
  gemini: "googlegemini", vertexai: "googlecloud", vertex: "googlecloud", gcp: "googlecloud", googlecloud: "googlecloud", google: "google", adk: "google", antigravity: "google",
  anthropic: "anthropic", claude: "claude", claudesdk: "claude", claudecode: "claude", openrouter: "openrouter", ollama: "ollama", mistral: "mistralai", mistralai: "mistralai",
  cursor: "cursor", nvidia: "nvidia", garak: "nvidia", digitalocean: "digitalocean", pytorch: "pytorch", keras: "keras", langgraph: "langgraph", langchain: "langgraph",
  pydantic: "pydantic", pydanticai: "pydantic", deepseek: "deepseek", perplexity: "perplexity",
  redis: "redis", elasticsearch: "elasticsearch", elastic: "elasticsearch", supabase: "supabase", firebase: "firebase", jira: "jira", confluence: "confluence", gitlab: "gitlab",
  bitbucket: "bitbucket", discord: "discord", telegram: "telegram", zapier: "zapier", asana: "asana", trello: "trello", dropbox: "dropbox", googlesheets: "googlesheets",
  sheets: "googlesheets", googlecalendar: "googlecalendar", calendar: "googlecalendar", googledrive: "googledrive", gdrive: "googledrive", drive: "googledrive", gmail: "gmail",
  obsidian: "obsidian", puppeteer: "puppeteer", snowflake: "snowflake", databricks: "databricks", mysql: "mysql", terraform: "terraform", grafana: "grafana", sentry: "sentry",
  stripe: "stripe", linear: "linear", cloudflare: "cloudflare", vercel: "vercel", wikipedia: "wikipedia", reddit: "reddit", duckduckgo: "duckduckgo", jupyter: "jupyter",
  python: "python", nodejs: "nodedotjs", node: "nodedotjs", npm: "npm",
};

/** Plain glyphs (stroke, 24 grid, the app's own icon style) for things that are not a brand. */
const GLYPH: Record<string, string> = {
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z",
  brain: "M9 4.5a3 3 0 0 0-3 3v.2A3 3 0 0 0 4.5 13a3 3 0 0 0 1.6 2.6A3 3 0 0 0 9 19.5a3 3 0 0 0 3-3v-12a3 3 0 0 0-3-3ZM15 4.5a3 3 0 0 1 3 3v.2a3 3 0 0 1 1.5 5.3 3 3 0 0 1-1.6 2.6 3 3 0 0 1-3.4 3.4 3 3 0 0 1-3-3",
  sliders: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM10 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  chart: "M4 19V5M4 19h16M8 15l3.5-4 3 2.5L19 8",
  flask: "M9 3h6M10 3v6.5L4.6 18.2A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.8L14 9.5V3M7.5 15h9",
  cloud: "M7 18.5a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.2 9.2 4.7 4.7 0 0 1 17 18.5H7Z",
  shield: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3ZM9 12l2.2 2.2L15 10.2",
  browser: "M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2ZM3 9h18M6.5 6.8h.01M9.5 6.8h.01",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5ZM4 19a2 2 0 0 1 2-2h13M9 7h6",
  search: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM20 20l-4-4",
  database: "M5 6c0-1.66 3.13-3 7-3s7 1.34 7 3-3.13 3-7 3-7-1.34-7-3ZM5 6v12c0 1.66 3.13 3 7 3s7-1.34 7-3V6M5 12c0 1.66 3.13 3 7 3s7-1.34 7-3",
  table: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 9.5h18M3 15h18M9 4v16",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5V12l3 2",
  calculator: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15h.01M8.5 18h.01M12 18h3.5",
  server: "M5 4h14a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM5 13h14a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2ZM7 7.5h.01M7 16.5h.01",
  monitor: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 20h8M12 16v4",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 11.9v.2",
  cube: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9",
  spark: "M12 3.5l1.9 5.1a2 2 0 0 0 1.2 1.2l5.1 1.9-5.1 1.9a2 2 0 0 0-1.2 1.2L12 19.9l-1.9-5.1a2 2 0 0 0-1.2-1.2l-5.1-1.9 5.1-1.9a2 2 0 0 0 1.2-1.2L12 3.5Z",
  terminal: "M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2ZM7.5 9.5l3 2.5-3 2.5M12.5 15h4",
  plug: "M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0V7ZM12 16v5",
  chat: "M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  pencil: "M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4",
  wrench: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z",
  flow: "M4 4h6v5H4zM14 15h6v5h-6zM7 9v4a3 3 0 0 0 3 3h4",
  // abstract shapes (not anyone's logo) so providers with no bundled mark are told apart at a glance
  hexa: "M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9L12 3ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
  bolt: "M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z",
  gem: "M12 3l9 9-9 9-9-9 9-9ZM8 12h8",
  layers: "M12 3 3 8l9 5 9-5-9-5ZM3 12.5l9 5 9-5M3 17l9 5 9-5",
  code: "M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 5l-3 14",
  ghost: "M6 20V10a6 6 0 0 1 12 0v10l-3-2-3 2-3-2-3 2ZM9.5 10.5h.01M14.5 10.5h.01",
};

/** id → glyph, for the tools that come with the app and other things with no brand of their own. */
const PLAIN: Record<string, string> = {
  filesystem: "folder", fetch: "globe", memory: "brain", d1: "sliders", timeseries: "chart", trainer: "flask", cloudml: "cloud", semgrep: "shield", playwright: "browser",
  context7: "book", awsbilling: "cloud", awspricing: "cloud", awsdocs: "cloud", awsapi: "cloud",
  fred: "chart", excel: "table", time: "clock", calculator: "calculator", tavily: "search", pinecone: "database", papersearch: "book",
  mock: "flask", local: "monitor", promptfoo: "target", pyrit: "target", custom: "server",
  openai: "hexa", xai: "gem", grok: "gem", groq: "bolt", bedrock: "layers", amazonbedrock: "layers", codex: "code", kiro: "ghost", openaicompatible: "plug",
  slack: "chat", teams: "chat", microsoftteams: "chat", aws: "cloud", azure: "cloud", oci: "cloud", runpod: "cloud", agentcore: "cloud", foundry: "cloud",
};

/** What kind of thing a tile stands for. It picks the glyph when nothing above matches, so a tile is always an icon. */
export type TileKind = "server" | "model" | "agent" | "cloud" | "runtime" | "framework" | "tool";
const BY_KIND: Record<TileKind, string> = { server: "plug", model: "spark", agent: "terminal", cloud: "cloud", runtime: "server", framework: "cube", tool: "wrench" };

/** An agent's own tools, by what they do (the start of the tool's name decides). */
const TOOL_GLYPHS: [RegExp, string][] = [
  [/^(read_file|list_dir|glob_files|repo_map)/, "folder"], [/^(write_file|edit_file|todo_write|create_skill)/, "pencil"], [/^(search_text|web_search|rag_|science_search)/, "search"],
  [/^web_fetch/, "globe"], [/^run_shell|^science_run_python|^science_calc/, "terminal"], [/^memory_/, "brain"], [/^data_/, "database"], [/^canvas_|^render_ui|^ui_/, "table"],
  [/^app_/, "browser"], [/^science_/, "flask"], [/^run_workflow/, "flow"], [/^call_remote_agent|^propose_/, "plug"], [/^load_skill|^save_artifact/, "book"],
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type Mark = { kind: "brand"; slug: string } | { kind: "glyph"; name: string };

/** Which mark a thing gets. The id decides first; then the whole name; then any single word of the name ("Brave Search" → Brave);
 *  then the glyph of its kind. Pure, so it can be tested. */
export function markFor(id: string | undefined, label: string | undefined, kind: TileKind = "server"): Mark {
  if (kind === "tool") { const hit = TOOL_GLYPHS.find(([re]) => re.test(id ?? "")); return { kind: "glyph", name: hit ? hit[1] : BY_KIND.tool }; }
  const keys = [norm(id ?? ""), norm(label ?? ""), norm((label ?? "").replace(/\(.*?\)/g, "")), ...(label ?? "").split(/[^A-Za-z0-9]+/).map(norm)].filter(Boolean);
  for (const k of keys.slice(0, 3)) {
    if (BRAND[k]) return { kind: "brand", slug: BRAND[k] };
    if (PLAIN[k]) return { kind: "glyph", name: PLAIN[k] };
  }
  for (const k of keys.slice(3)) if (k.length > 2 && BRAND[k]) return { kind: "brand", slug: BRAND[k] };
  return { kind: "glyph", name: BY_KIND[kind] };
}

/** The tile. `size` is the tile's side in pixels; the mark inside is 56% of it. */
export default function BrandIcon({ id, label, kind = "server", size = 32, className = "" }: { id?: string; label?: string; kind?: TileKind; size?: number; className?: string }) {
  const m = markFor(id, label, kind);
  const inner = Math.round(size * 0.56);
  const b = m.kind === "brand" ? BRAND_PATHS[m.slug] : null;
  // the brand's own colour only where it is readable on the tile in that theme (data-l / data-d); the stylesheet falls back to the text colour
  const style = { width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.38)), ...(b ? { "--brand": b.hex } : {}) } as React.CSSProperties;
  return (
    <span className={`brand-tile ${className}`} data-mark={m.kind === "brand" ? m.slug : m.name} data-l={b?.light ? "" : undefined} data-d={b?.dark ? "" : undefined} style={style} aria-hidden="true">
      {m.kind === "brand" ? <svg width={inner} height={inner} viewBox="0 0 24 24" fill="currentColor" focusable="false"><path d={BRAND_PATHS[m.slug].d} /></svg>
        : <svg width={inner + 2} height={inner + 2} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d={GLYPH[m.name]} /></svg>}
    </span>
  );
}
