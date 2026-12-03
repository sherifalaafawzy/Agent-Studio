# Design review, November 2026

A review of every screen of Agent Studio against one rubric, with the fixes that followed. It was done from real
screenshots of a throw-away copy of the app (its own empty data folder, seeded with a few chats, workflows, apps, a
canvas and two test sets), not from reading the code.

- **Viewports:** 1440 × 900 (desktop) and 375 × 812 (phone).
- **Themes:** light on every screen; dark on 55 desktop screens in the first pass, on every screen at both sizes in the second.
- **Captured:** 90 screens and states × 2 viewports = 180 light captures, plus 55 dark ones, before the fixes; the
  same 180 again after them.
- **Measured, not guessed:** each capture also ran a script in the page that computed the contrast of every visible
  piece of text against its real background, the size of every control, and whether anything was wider than the
  screen.

## The rubric

| # | Question | How it was checked |
|---|---|---|
| 1 | **Hierarchy.** Is it clear what the page is, what matters most and what to do next? | By eye, per screenshot |
| 2 | **Spacing and alignment.** Do things sit on one scale and line up? | By eye |
| 3 | **Type.** One scale, serif for titles, sans for controls; readable line lengths; nothing under 11px | By eye, plus the font sizes found on each screen |
| 4 | **Colour and contrast.** WCAG AA: 4.5:1 for text, 3:1 for large text | Computed for every text node |
| 5 | **Consistent parts.** Buttons, inputs, tables, cards, tabs, badges, empty states and page titles look and behave the same everywhere | By eye, across screens |
| 6 | **Phone.** No sideways scroll, touch targets of at least 40px, tables and toolbars adapt | Computed (page width, control sizes) and by eye |
| 7 | **Keyboard and focus.** Everything clickable can be reached and shows where focus is | Code and markup of the parts that were changed |
| 8 | **States.** Hover, selected, disabled, empty, loading and error states exist and are clear | By eye where the seeded data showed them |
| 9 | **Overflow.** Long names, paths and addresses wrap or shorten cleanly | An 80-character workflow name, long paths, long addresses |
| 10 | **Icons and motion.** One icon set; motion is small and can be switched off | By eye |
| 11 | **Dark theme.** Same quality as light | 55 dark captures plus the same contrast script |
| 12 | **Words.** Plain, short, no stray symbols or typos | By eye |

Severity: **P0** unusable or misleading; **P1** clearly wrong, hurts use or fails a rule above; **P2** polish.

## Result in numbers

| | Before | After |
|---|---|---|
| Light captures with at least one text below 4.5:1 | 177 of 180 | 14 of 180 after the first pass (MCP tiles and the run page's agent tag); 0 after the second |
| Low-contrast text found (capped at 14 per screen) | 1,081 | 20 after the first pass; 0 after the second |
| Phone screens that scrolled sideways | 4 | 0 |
| Phone controls under 36px (excluding links inside sentences, checkboxes with a label, and the small "i") | on every screen (the Assistant button was 31px on all 90) | 0 |
| Console errors | 0 | 0 |

Counts by severity over the first two passes (one row of the tables below = one finding): **0 P0, 40 P1 and 32 P2 found. All 40 P1 are fixed. Of the P2, 31 are fixed and 1 is left. Five more small things turned up at the very end; they are in the "Left" list** (listed at the end).

## Cross-cutting issues

| # | Issue | Sev | Fix | Status |
|---|---|---|---|---|
| C1 | **Light-theme text colours failed AA almost everywhere.** Muted text was 4.0–4.3:1 on the page, sidebar and soft panels; links and accent text 3.3–3.9:1; green and amber status text 3.1–3.6:1; the white label on the accent button 4.04:1. | P1 | Tokens in `globals.css`: `--mut` darkened (#76736b → #67645c); `--acc` deepened slightly (#c4633f → #b5522d, white on it is now 4.99:1); new text tokens `--acc-text`, `--ok-text`, `--warn-text`, `--bad-text` used wherever a colour is used *as text* (59 rules and 88 inline styles moved over), while fills, borders and icons keep the brand tones. Dark theme got the same text tokens. A test now computes the ratios from the stylesheet. | Fixed |
| C2 | Faint grey (`--faint`, 2.3–2.7:1) was used for some text (timestamps, palette hints). | P1 | Text now uses `--mut`; `--faint` is for dots and decoration only. | Fixed |
| C3 | Dark theme: the selected segment of a switch (Chart / Table, Grid / List…) had white on the accent, 3.1:1. | P1 | Uses `--acc-fg` (dark text on the lighter dark-theme accent, 5.8:1). | Fixed |
| C4 | **Rows of tabs hid the selected tab.** With 16 settings tabs, or on a phone, the selected tab was off-screen and nothing marked the row as scrollable. | P1 | New shared `components/TabStripFx.tsx`: scrolls the selected tab into view (once per selection, so a row you scrolled by hand stays put). A CSS-only fade (driven by the row's own scroll position, so no script touches the markup) marks an edge that has more tabs. Covers `.tabs`, `role="tablist"`, the set-up guide's steps and the agent wizard's steps. | Fixed |
| C5 | Six tab rows had no `role="tablist"` / `role="tab"` / `aria-selected` (Settings, Security, Memory, Discovery, Runs, MCP server details). | P1 | Added. | Fixed |
| C6 | **Phone: touch targets too small.** Assistant button 31px, chips 27–31px, small buttons 31px, icon buttons 32px, checkboxes 15px. | P1 | At 820px and below: 40px for buttons, selects, tabs, links styled as buttons and sidebar rows; 36px for dense chips and switch segments; 18px checkboxes; the 17px "i" keeps its size but gets a 41px touch area. | Fixed |
| C7 | **Phone: four screens scrolled sideways** (Settings › Agents & sandbox by 652px, › External agents 49px, › Runtimes 23px; Workflows › Runs 231px). The floating Assistant button followed the wider page and was cut off. Causes: a long path in a non-shrinking input, a screen-reader-only label escaping a scrolling table, an unbreakable address, a select as wide as its longest option. | P1 | Shared rules: inputs and selects never exceed their container; long words wrap inside cards on a phone; scrolling tables contain their own absolutely positioned children; row items may shrink. The folder picker wraps instead of overlapping its Save button. | Fixed |
| C8 | The capture script used by the docs (`npm run docs:shots`) could not see C7: on a phone Chrome widens `innerWidth` to fit an overflowing page, so "content wider than the window" was never true. | P1 | The check now compares against the device width. | Fixed |
| C9 | Sidebar foot: status, "Ctrl K" and five icon buttons shared one line; since the bell was added, "Ctrl" and "K" wrapped onto two lines. In the narrow sidebar the five icons overflowed its 60px. | P1 | Two lines: status and shortcut, then the five tools (stacked in the narrow sidebar). The theme button got a spoken label. | Fixed |
| C10 | Sidebar: the page list scrolls on its own, and the selected page's link could be below the fold (MCP servers, Catalog, Memory, Telemetry… on a 900px-high window), so no page looked selected. | P1 | The selected link is scrolled into view when the page changes. | Fixed |
| C11 | Card titles (15px, weight 600) looked lighter than the bold row titles inside the same card: hierarchy upside down. | P1 | Card titles are 15.5px bold. | Fixed |
| C12 | Three page titles were off-system: Live and Components used a bare `h1` (sans bold instead of the serif page title), and Components wrapped itself in a second page frame (different margins). | P1 | Both use the shared page-head and sub-title; the extra frame is gone. | Fixed |
| C13 | A label that is also a `.row` stacked its checkbox *above* its text, centred (global `label` is a column). Seen on Live's licence boxes and Settings › Auto. | P1 | `label.row` lays out in a row and does not wrap. `label.check` aligns to the first line and wraps its text in one block. | Fixed |
| C14 | The "i" beside page titles sat below the title's baseline. | P2 | Centred on the title; consistent gap. | Fixed |
| C15 | Two different primary buttons for "create": terracotta on Skills, MCP, Knowledge, Apps, Science; black on Workflows. | P2 | Rule: **terracotta (`acc`) is the page's main create action; black (`pri`) confirms inside forms, dialogs and toolbars.** Workflows' "New workflow" and "Add an API" follow it. Not audited button by button (163 uses): see "Left". | Fixed in the second pass |
| C16 | Dialog titles: the close button dropped under a long title on a phone, and the floating Assistant button covered it. Dialogs were not announced as modal. | P1 | Shared `Modal` head keeps the button on the title's line; dialogs sit above the Assistant button; `aria-modal="true"`. | Fixed |
| C17 | Range sliders used the browser's blue. | P2 | `accent-color` from the palette. | Fixed |
| C18 | Type scale has many half-steps (10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 15…). | P2 | Text under 11px raised to 11px (badges, timeline tags, workflow box headers). Chart tick labels stay at 10–10.5px: raising them clipped the axis. The half-steps themselves are left. | Fixed in the second pass |
| C19 | Rows you pick from (agents, test sets) were `div`s with a click handler: no keyboard access, inline styles, wrapping at random. | P1 | Shared `.ag-item` row: `role="button"`, Tab and Enter/Space, selected state, one layout. | Fixed |
| C20 | KPI rows left one orphan card on its own line (6 cards in 5 columns), and KPI cards that are buttons centred their text while the others were left-aligned. | P2 | The grid fits its cards to the width; button cards align left. | Fixed |
| C21 | Messages from the server showed commands in raw \`backticks\`. | P2 | New `Ticks` component draws them as code (chat error cards, external-agent notes). | Fixed |

## Screen by screen

Only screens with findings of their own are listed; every screen also had C1 (contrast) and, on a phone, C6 (touch targets).

| Screen | Issue | Sev | Fix | Status |
|---|---|---|---|---|
| Chat (phone) | The title shrank to "C…" because four tools shared its line | P1 | Title on its own line, tools under it | Fixed |
| Chat (phone) | The send button sat alone on a third row at the left | P1 | The bar keeps send at the right; pickers wrap beside it | Fixed |
| Chat, error card | Raw backticks in the hint | P2 | C21 | Fixed |
| Dashboard | Orphan "Ready" card; see C20 | P2 | C20 | Fixed |
| Dashboard | The "$" of the y-axis labels touched the card's edge | P2 | Wider left margin in the chart | Fixed |
| Agent Studio | List rows wrapped at random: "· 3 sub · ⚙" on one line, the deploy button on the next, the score badge on a third | P1 | Name and tier on the first line with the score at the right; a quiet second line ("3 sub · builds agents"); C19 | Fixed |
| Agent Studio | "⚙" alone meant "can build agents" | P2 | Replaced by the words | Fixed |
| Agent Studio, tools | "✎" marks tools that can change things: a text glyph, not from the icon set, and never explained on the screen | P2 | | Fixed in the second pass |
| Deploy to Claude Code (phone) | Each choice split into three columns (button, label, explanation), wrapping word by word; Browse ran off the dialog | P1 | Label and explanation wrap as one block; the folder field shrinks (C7, C13) | Fixed |
| Workflows › Flows | The arrow that shows earlier runs sat on its own line above the name; "31 min ago" wrapped in two columns | P1 | Arrow, name and badges share a line; times do not wrap; a long name wraps inside its cell | Fixed |
| Workflows › Runs (phone) | Sideways scroll (C7) | P1 | C7 | Fixed |
| Workflow editor | Opening any workflow without an unsaved draft logged a red `404` for `GET /api/workflows/{id}/draft` in the console | P1 | The server answers `{"doc": null}` (200); the editor treats that as "no draft" | Fixed |
| Workflow editor (phone) | The toolbar takes five rows (265px) before the canvas | P2 | | Fixed in the second pass |
| Apps › a static chat app | The preview reported "Cannot set property history of #<Window>": the template's script named a variable `history`, which is the browser's own. **A real bug: the chat template could not send.** | P1 | Renamed in `backend/app/apps/templates.py` | Fixed |
| Apps › Versions (phone) | The note field is cut to "Not…" | P2 | | Fixed in the second pass |
| Science Lab | Tabs are buttons in a third style (filled pill) | P2 | | Fixed in the second pass |
| Live | Title and licence boxes: C12, C13 | P1 | C12, C13 | Fixed |
| Runs › a run | Timeline labels overlap at the left ("06:47:49 PM+4s") on a phone | P2 | | Fixed in the second pass |
| Runs › a run | The coloured agent tag has white text at 3.5:1 on the pink lane colour | P2 | | Fixed in the second pass |
| External agents | The row of pickers: on a phone the workspace field shrank to 40px beside a wrapping label; on desktop the agent picker collapsed to 44px | P1 | Pickers share the row by weight and wrap as whole fields | Fixed |
| Components | C12 | P1 | C12 | Fixed |
| Telemetry | KPI cards: two centred, two left (C20). Cost per day: slabs a seventh of the width, a blue that is not in the palette (`var(--accent, #5b8def)`, a token that does not exist), no baseline | P1 | C20; thin bars in the chart palette on a baseline | Fixed |
| Telemetry | "5 runs" / "1 failed" wrap inside the small tables | P2 | | Fixed in the second pass |
| Security | Two rows of tabs in the same style, one under the other | P2 | | Fixed in the second pass |
| Evaluations | With nothing picked, the right two thirds of the page were blank | P1 | An empty state that says what to do | Fixed |
| Settings › Agents & sandbox (phone) | Save lay on top of Browse; sideways scroll | P1 | C7 | Fixed |
| Settings › External agents | The agent's description was squeezed into a narrow column between the checkbox and the Test button | P1 | It sits under the header row, with commands drawn as code | Fixed |
| Settings › Voice | Slider in browser blue (C17); stacked full-width selects with no gap between a field and the next label | P2 | C17 fixed; the stacking is left | Fixed in the second pass |
| Settings › API & A2A (phone) | The two switches broke into narrow columns around the address | P1 | C13 | Fixed |
| Settings › Backup & history | The import box was 170px wide in a 1,000px card | P2 | Full width | Fixed |
| Settings › Artifacts | The "i" of "Secret scan before a copy leaves this PC" overlaps the end of the label | P2 | | Left |
| Set-up guide, agent wizard | The step row was cut at the right with no hint | P2 | C4 | Fixed |
| A wrong address | The framework's bare white "404" page: no way back, blinding in the dark theme | P1 | `app/not-found.tsx`: in the app's frame, three ways back | Fixed |

## Second pass

A second pass closed the gaps the first left: the P2 items, the screens skipped the first time, and things the
first set of after-shots got wrong or missed.

**Captured this time:** all 97 screens and states at 1440 × 900 and 375 × 812 in light *and* dark (the dark set now
covers every screen on both sizes); 59 screens at a tablet width (900 × 1100) and at 200% zoom (a 720 × 450 window);
a real streaming chat with Ollama `qwen3:8b`; the canvas beside a chat; the artifact preview; a workflow run and a
run waiting for approval; the simple app builder. The capture now waits for loading sketches to go before it shoots.

| # | Finding | Sev | Fix | Status |
|---|---|---|---|---|
| S1 | **The first after-shot of the Dashboard was its loading state**, and that state was six blank cards and nothing else (the shimmer was hidden by the card's own background). | P1 | The loading state sketches the whole page (six cards, the chart, two panels) with a moving shimmer, a sub-title that says it is loading, and `aria-busy`. It respects reduced motion. No other capture had been taken early (checked by comparing the amount of text on each screen before and after). | Fixed |
| S2 | "Backend offline — run `npm run dev`" (Dashboard, chat header, sidebar) is a developer's message; the installed app has no such command. | P1 | Says the server is not answering and that it is tried again. | Fixed |
| S3 | **Phone: the Assistant button floated over the top bar** as a dark pill with a shadow. | P1 | On a phone it is part of the bar: flat, bordered, 36px, inside the bar's height. The bar reserves its space, so the name beside it shortens instead of sliding under. Dialogs sit above it. | Fixed |
| S4 | Phone chat: the title was one clipped line above tools pushed to the right; the composer's pickers were cramped. | P1 | The title may take two lines; the tools start at the left under it; the pickers have room and the send button keeps the right edge. | Fixed |
| S5 | **Canvas beside a chat (desktop): a full-height terracotta "Chat / Canvas" bar stood between the sidebar and the chat.** It is the phone-only switch; a later global restyle of `.seg` had switched it back on at every width. | P1 | Hidden above phone width again, by a rule the restyle cannot override. | Fixed |
| S6 | In the narrow chat beside a canvas the send button dropped to its own row at the left. | P1 | The composer bar keeps send at the right at every width. | Fixed |
| S7 | Tablet (821–1100px): the Dashboard's meters and the Workflows table were cut off at the right; workflow names wrapped one word per line. | P1 | Meters share the row by weight; the workflows table becomes cards at 1100px and below; the name column has a minimum width above that. | Fixed |
| S8 | Workflows › Runs with a run open: nine columns squeezed beside the panel ("Started by" on two lines, the duration cut to "8 min 17 s…"). | P2 | With a run open the table keeps the identifying columns; the rest are in the panel. | Fixed |
| S9 | No way to skip the sidebar by keyboard: about 30 Tab stops before the page. The composer's pickers showed no focus ring. | P1 | A "Skip to the page" link is the first Tab stop; the pickers show the ring. | Fixed |
| S10 | MCP server tiles: white initials on generated tints, some at 2.3–3.0:1. | P2 | The eight tints were deepened to 4.6:1 or better; a switched-off server's tile goes grey instead of fading. | Fixed |
| S11 | Run page: the agent tag had white text at 3.5:1 on the lighter lane colours. | P2 | Black or white is chosen per colour (never below 4.58:1). | Fixed |
| S12 | Workflow run graph: a skipped box was faded to 60%, taking its text to 2.5:1. | P2 | Marked by a dashed, flat outline instead. | Fixed |
| S13 | Type scale half-steps (11.5, 12.5, 13.5, 14.5, 15.5). | P2 | 78 rules and 2 inline styles moved to whole pixels (12, 13, 14, 15). A test keeps it so. Chart tick labels inside SVG stay at 10–10.5px. | Fixed |
| S14 | Science Lab's tabs were filled pills; Security had two rows of tabs in the same style. | P2 | Science Lab uses the app's tab row; Security's "Overall / Per agent" is a segmented switch. | Fixed |
| S15 | Workflow editor on a phone: five rows of toolbar. | P2 | One row that scrolls sideways, beside the Assistant button. | Fixed |
| S16 | Agent tools: "✎" text glyph, unexplained. | P2 | The edit icon from the icon set, with a spoken label and a one-line legend. | Fixed |
| S17 | Button colours: of the "Save" buttons, 11 were terracotta and about 20 black. | P2 | Audited all 150 primary buttons against the rule (terracotta = create, start, install, send; black = save, apply, confirm). The 11 Saves moved to black. | Fixed |
| S18 | Small items: Telemetry's small tables wrapped "5 runs"; the run timeline's labels overlapped on a phone; the app version note was cut to "Not…"; stacked fields had no gap between a field and the next label. | P2 | No-wrap cells; first and last time label only on a phone; a field beside a button keeps a usable width; a gap between stacked labels. | Fixed |

Measured after the second pass (light, the 113 re-captured screens, which include every changed one): **0 texts
below 4.5:1, 0 screens that scroll sideways, 0 console errors.** In the dark set (194 captures, taken before S10–S12
were fixed) those three were the only texts below 4.5:1.

**Keyboard order** was walked with Tab on the chat, Dashboard, Agent Studio, Workflows, Settings and MCP servers:
focus moves top to bottom, with one backward step on Settings and one on MCP servers, and every stop showed a ring
except the composer's pickers (S9).

**200% zoom:** every page falls back to the phone layout and none scrolls sideways.

## Third pass

The second pass left six items and a list of things nobody had looked at. The third pass closed those, looked at every
screen again with stricter eyes, and added what was asked for on top of defect fixing: brand marks for well-known
services, tables that never scroll sideways, and one spacing and type scale.

**Captured:** 104 screens and states at 1440 × 900, 768 × 1024 and 375 × 812, in light and dark: 624 captures before
the changes (from a clean copy of the last commit) and 624 after. New this time: a real tool-using chat with Ollama
`qwen3:8b`, the three kinds of approval card in a chat (drawn into the page with the app's own markup, because only an
external agent can raise them), the Schedule box, the bell with notes in it, the ready-made test sets, the simple app
builder on a phone, and the workflow settings and import dialogs. The script in the page now also lists every area
that scrolls on its own, every card's padding, each page's gutter and any text under 12px.

| # | Finding | Sev | Fix | Status |
|---|---|---|---|---|
| T1 | **A switch could not be seen by keyboard.** Its checkbox had no size, so Tab landed on nothing and no ring showed (this was the "zero-size Tab stop" on MCP servers; it was every switch in the app). | P1 | The checkbox covers the switch; the switch shows the focus ring. | Fixed |
| T2 | **Settings: sixteen sections in one row that scrolled sideways,** ten of them out of sight on a 1440px window. | P1 | From 1101px up the sections are a list down the left; the page is wider to make room. Below that the row stays, with the selected tab scrolled into view. | Fixed |
| T3 | **Tables wider than their room.** On a tablet: "Which agent does what" was 3,902px wide inside a 694px card, the frameworks table 1,164px, agent identities 1,075px, science data sources 894px. On a phone the Runs list cut its titles. | P1 | New `components/TableFx.tsx`: a table that does not fit (and, on a phone, every table of three or more columns) is drawn as one small card per row, the first cell as the title and the rest as "Name: value". Tables in answers, documents and the canvas keep their own scrolling. | Fixed |
| T4 | Approval card in a chat: a long command was cut at the card's edge (you approve what you cannot read), and "Allow once" and "Always allow" were two equal main buttons. | P1 | The command wraps; only "Allow once" is the main button (`lib/asks.ts`). | Fixed |
| T5 | Phone: the Assistant button covered the close button of the artifact panel. | P1 | The panel sits above it, like dialogs. | Fixed |
| T6 | The bell: a read note was faded to 70%, taking its grey text below 4.5:1; a long message filled the panel. | P1 | A read note has a lighter title instead; messages show three lines (the rest on hover). | Fixed |
| T7 | **Service tiles.** MCP servers had a coloured square with two letters; providers, external agents, cloud accounts, runtimes, frameworks and red-team tools had nothing. | P2 | New `components/BrandIcon.tsx`: one neutral tile everywhere, with the service's own mark where one is bundled (83 marks), a plain glyph for built-in tools, initials otherwise (the fourth pass replaced the initials with glyphs). See "Icons" below. | Fixed |
| T8 | Catalog cards (servers, skills, ML tools, cloud accounts, red-team tools): different heights in a row, the state pill wrapping under the name, "Read" alone on its own line. | P2 | Equal heights, name and state on one line, actions on the last line; the access label moved to the tag row. | Fixed |
| T9 | Agent editor: 64 tool checkboxes and 17 server checkboxes wrapped at random; agent names were cut ("Security A…") in a 240px list. | P2 | A column grid; a 280px list; cut names have a tooltip. | Fixed |
| T10 | Workflows and their runs below 1100px: one value per line, about 290px a row. | P2 | Compact cards: the values flow beside each other (about 130px a row). | Fixed |
| T11 | Workflow runs: one long workflow name stretched a picker across the page and pushed the other filters to a second line. | P2 | Filters keep sensible widths. | Fixed |
| T12 | Dashboard: tick labels shrank with the chart (6px on a phone); the day table scrolled inside its card; long provider names were cut with no tooltip; the external-agent figures wrapped onto three lines. | P2 | The chart is drawn at the width it has (labels stay 12px); the table lists only days with calls and scrolls with the page; tiles and tooltips on the meters; more room for the figures. | Fixed |
| T13 | Type: eight sizes between 11 and 19px, text at 10–11px in badges, inline code at 10.9px. | P2 | One scale: 12, 13, 14, 16, 18, 20, 24, 28, 32 (plus 40, 56, 72 for display). 11px only inside two SVG charts. A test keeps it. | Fixed |
| T14 | Settings › Artifacts: the "i" sat on the last word of a long label. | P2 | A stacked label with an "i" gives it its own column. | Fixed |
| T15 | Artifact preview: "Delete…" alone and centred under the details. | P2 | In the action row, at the right, in the danger colour. | Fixed |
| T16 | Buttons that start with an icon had no gap ("+Add store"); the file chooser was the browser's grey button. | P2 | One gap for every icon button; the chooser is drawn like the app's buttons. | Fixed |
| T17 | Schedule box: all three ways of repeating showed their fields at once, and the choices were raw values ("cron", "run_once"). | P2 | Only the fields of the chosen way; the choices in words. | Fixed |
| T18 | External agents: the page sat in a narrower, centred column, and its agent picker was blank when no agent was chosen. | P2 | Same left edge as every page; "Choose an agent…". | Fixed |
| T19 | Small layout faults: provider note squeezed beside the "enabled" box; a form grid with one field cut a long address at 220px; Evaluations' list too narrow for its text; Skills names cut; Billing's state pill wrapping under long names; Telemetry's three "top" lists running into each other; a lone "Canvas" at the left of an empty phone chat; a paragraph squeezed beside "Add an API" on a phone. | P2 | Each fixed in place. | Fixed |

Counts for this pass: **0 P0; 6 P1, all fixed; 13 P2, all fixed** (T19 groups eight small ones). The six items the
second pass left are among them (T1, T3, T12, T13, T14, T15).

Measured on the 624 after-captures: **0 texts below 4.5:1 in either theme, 0 pages that scroll sideways at any of the
three widths, 0 console errors, 0 "i" icons on top of a label.** The only tables still wider than their room are
inside documents and the component gallery, which keep their own scrolling on purpose. 811 of 832 cards measured have
the same padding (18 × 20px); the rest are compact cards inside other cards.

### Icons

- **Source:** Simple Icons 16.37.0 (simpleicons.org), licence **CC0 1.0 Universal**. Only the path data of 83 marks was
  copied into `frontend/lib/brandIcons.ts`; the package is not a dependency and nothing is fetched at run time.
- **Glyphs for built-in tools** (folder, globe, cloud, clock…) are drawn in the app's own icon style in
  `frontend/components/BrandIcon.tsx`; they are ours.
- **Colour:** a mark uses the brand's own colour only where it has at least 3:1 on the tile in that theme (47 marks in
  light, 50 in dark, checked by a test); otherwise it is drawn in the text colour.
- **Deliberately absent:** OpenAI, AWS, Microsoft and Azure, Oracle, Slack and Playwright asked Simple Icons to remove
  their marks; they get a plain glyph for their kind here (initials in the third pass, replaced in the fourth). xAI, Groq, Kiro, Aider, OpenHands, RunPod, promptfoo,
  Semgrep, Tavily, Pinecone and Context7 have no mark in the set.
- The marks are trademarks of their owners and are used only to name the service beside its visible name; every tile
  is hidden from screen readers.

## Fourth pass

The third pass ended with a list of things that were still off and things nobody had looked at. This pass closed them.

**Captured:** 112 screens and states at 1440 × 900, 768 × 1024 and 375 × 812, in light and dark (672 captures, in
`H:\as-test\design3\after4`). New: a real chat with Ollama `qwen3:8b` that used three tools, one of which failed;
three toasts (success, warning, error) in both themes; hover on a main button, a plain button, a list row, a card, a
table row, a tab and a sidebar link. The script in the page now also reports any form row whose fields do not share a
line. Every route was looked at by eye in dark at desktop width and in light at tablet width.

| # | Finding | Sev | Fix | Status |
|---|---|---|---|---|
| F1 | Settings below 1101px: sixteen sections in a row that scrolled sideways. | P1 | A labelled "Section" picker replaces the row there (the side list stays above 1101px). Search still jumps to a setting, and the picker follows it. | Fixed |
| F2 | Tool steps in a chat were raw text (`explorer → list_dir({'path': '.'})`). | P2 | New `components/ToolSteps.tsx`: one row per call with a glyph for what the tool does, the tool, who called it, the arguments in a few words, and "running… / done · 2 ms / failed". The summary line says how many failed. The exact call and result are in a details element (Tab, Enter). | Fixed |
| F3 | Science Lab's title sat inside its left column. | P2 | The standard page head and sub-title, across the top. | Fixed |
| F4 | **Form rows: a label that wrapped pushed its field a line below its neighbours** (17 rows on a tablet, 4 on a desktop). | P2 | Form columns are at least 250px, a multi-line field takes the whole row, and eleven long labels were shortened (the full wording is the field's tooltip). Measured after: 0 rows out of line at desktop and tablet width. | Fixed |
| F5 | Tiles with two letters (OpenAI, xAI, Groq, Bedrock, Codex, Kiro…) beside real marks looked unfinished. | P2 | Every tile is an icon: where no mark is bundled, a plain glyph in the app's own style for the kind of thing (a spark for a model provider, a terminal for a coding agent, a cloud, a cube for a framework, a plug for a server, a chat bubble for messaging). No logo is imitated. | Fixed |
| F6 | The floating Assistant button covered the last card's text at the bottom of long pages. | P2 | Pages end with 104px of room, so the last row scrolls clear of it. | Fixed |
| F8 | **Phone and tablet: a field in a stacked label that shares a row became 180px tall** (External agents' workspace field, and four more like it). A rule meant for a field sitting directly in a row gave it a 180px basis, which in a stacked label is a height. Found on the tablet sweep. | P1 | The rule no longer applies inside a label. | Fixed |
| F9 | Memory › Older graph drew an empty list as a thin empty box beside the empty state. | P2 | An empty list draws nothing. | Fixed |
| F10 | Billing on a tablet cut provider names to "Goog…". | P2 | Names wrap below 1101px. | Fixed |
| F7 | **A toast landed on top of the Assistant button** (found when toasts were captured for the first time). | P1 | Toasts sit above it; on a phone, where the button is in the top bar, they stay at the bottom. | Fixed |

Counts for this pass: **3 P1 and 7 P2, all fixed.**

Measured on the after-captures: **0 texts below 4.5:1 in either theme, 0 pages that scroll sideways, 0 console
errors, 0 form rows out of line.** Hover states exist and are visible on main buttons, list rows, tabs and sidebar links;
plain table rows have none, on purpose (they are not clickable; their links are).

## Left, with reasons

1. **Short tab rows on a phone** (Memory's five, Science Lab's seven, Discovery's four) still scroll sideways when they
   do not fit, with the selected tab brought into view and a fade at the cut edge. Only Settings, with sixteen, got a picker.
2. **Lists beside a detail pane** (MCP servers, Skills, the docs contents, a settings list) scroll on their own. That is
   deliberate: it keeps the detail in view. Tables do not.
3. **Model providers without a bundled mark share one glyph** (OpenAI, xAI, Groq and Bedrock all show the spark). Their
   names tell them apart; their logos are not ours to draw.
4. **The workflow editor's toolbar** on a phone and a tablet is one row that scrolls sideways (twelve controls).
5. **The workflow canvas's "React Flow" credit** is 10px: it is the library's own.
6. **Not a design issue, but seen:** with Auto, the "fast" pick was `ollama/llama3.2`, which was not installed on the test copy.

## Not reviewed

- **Live sessions in progress** (microphone, avatar video, the cost meter while running).
- **A real approval card from an external agent:** the three kinds were drawn with the app's markup and styles, not raised by a running agent.
- **A tool step while it is running:** the "running…" state is covered by a test, not by a capture.
- **Screens that need installed extras or cloud accounts:** red-team runs and results, a filled security activity log, runtime deploys, data-source results, knowledge-base documents and search, voice once installed, Git on an app.
- **Hover on every control** (seven kinds were spot-checked), **screen-reader output, Windows high-contrast mode,** and keyboard order beyond the pages walked in the second pass.
- **The packaged desktop window** (same pages; not re-captured).
- **By eye:** in this pass, every route in dark at desktop width and in light at tablet width, at half size, plus the changed screens at full size. Phone and dark-tablet captures of this pass rely on the measurements.

## How to repeat it

The docs capture (`npm run docs:shots -- --serve --ollama` in `frontend/`) starts the throw-away copy on ports 8777 and
3199. The review drove headless Chrome over the DevTools protocol against that copy; the palette's contrast is now
also checked by `frontend/tests/components/design-review.test.tsx` on every test run, and the third pass's rules (tiles, tables,
type scale) by `frontend/tests/components/design-pass3.test.tsx`. The third pass's captures are in `H:\as-test\design3\before` and `after`,
the fourth's in `after4`; its rules are checked by `frontend/tests/components/design-pass4.test.tsx`.

## 1.0 pass: three looks, light and dark (2026-11-30)

Settings > Appearance added two more looks beside Claude (OpenAI, and a Custom one), so every page now has to hold up
in **six combinations** (Claude, OpenAI, Custom x light, dark). This pass checked that, with a script instead of by eye alone.

**How it was measured.** `frontend/scripts/theme-audit.mjs` drives headless Chrome against the throw-away copy
(`npm run docs:shots -- --serve`), picks each look by clicking the real controls in Settings > Appearance, then loads
**41 pages** (every sidebar page, all 17 Settings tabs, a docs page, the component gallery) at **1440 x 900 and 375 x 812**:
**6 looks x 41 pages x 2 sizes = 492 page loads.** On each it computes the contrast of every visible piece of text against
its real background, whether the page is wider than the window, the height of every control on a phone, large light boxes
in dark mode, and console and network errors. Contact sheets of five key pages per look (dashboard, agents, Settings, workflows, MCP servers) were looked at by eye, and the phone layout of Appearance in one look (Custom, dark); the other phone pages rely on the measurements.

Counts are page loads with at least one problem. "Earlier runs" are the first two runs of the script (the first ran against a server that refused the Custom look, T3, so its two Custom looks were really OpenAI dark; both runs also had a noisier test for light boxes, since tightened).

| | Earlier runs | Final run |
|---|---|---|
| Page loads | 492 | 492 (0 failed) |
| With text below 4.5:1 (3:1 for large text) | 42 | 6, all one false alarm (below) |
| Pages that scroll sideways | 0 | 0 |
| Phone loads with a control or lone link under 36px | 246 of 246 (the off-screen sidebar's brand link counted on every page, plus real ones) | 30 of 246: list links and the score pill at 32px, and sentence links the script cannot tell from lone ones (17-20px) |
| With a large light box in dark mode (buttons that are inverted on purpose are not counted) | 2, the Custom preview, which is meant to show the other mode | 0 |
| With console or network errors | 12 (two docs screenshots not yet captured) | 0 |

The 6 remaining contrast hits are the heat-map labels on the component gallery. They are white SVG text drawn on a coloured SVG
cell, and the script can only see page backgrounds, not the colours inside a drawing. The labels choose white or the ink colour
from the cell's own lightness (`components/uikit/charts1.tsx`); they were not measured here.

### Findings

| # | Issue | Sev | Fix | Status |
|---|---|---|---|---|
| T1 | **The QR card on the component gallery turned the whole card white in dark mode**, with light text on it (1.14:1). The QR's own white background rule matched the card, which carries the same class name. Found by the first run of the script; it had been there since the AG-UI Kit. | P1 | The rule applies to the QR drawing only (`svg.uc-qr`). | Fixed |
| T2 | **A custom look's status badges and selected rows could fall just under 4.5:1** (4.39 and 4.35): the text colour was made readable on the page but not on the soft fill behind a badge. Dark custom: secondary text on a code line number and on a selected list row, 4.03. | P1 | Derived text is now kept at 4.5:1 on every surface it can land on: page, cards, raised cards, side panel, user bubble, code, and the soft badge and selection fills. Tested for both modes. | Fixed |
| T3 | **The server refused a custom look the page had just applied** and the page said nothing (a stale list of allowed variables). In the tool the message now shows: "The look is applied here, but it could not be saved on this PC: ...". | P1 | The list is shared and a test fails if the page and the server disagree. | Fixed |
| T4 | Hard-coded colours that ignored the look: three backdrops (dialogs, the command palette, the phone menu), the chat bubble and composer shadow tints, a map popup's text colour, six `var(--x, #fallback)` fallbacks, the forecast chart's own palette. | P2 | All use tokens (`--scrim`, `--shade`, `--viz-1..8`). A test now fails if a new colour, font size or corner bypasses a token, with a short list of colours that are on purpose (switch knob, brand tiles, previews of other pages, one agent colour per agent in a run). | Fixed |
| T5 | **Text size and corner roundness could not be changed**: 260 font sizes and 215 corner radii were fixed pixels. | P2 | They go through `--fk` and `--rk`. Default is exactly the old size. CSS `zoom` was tried first and dropped: it put fixed pop-overs in the wrong place and would break the workflow canvas. | Fixed |
| T6 | Phone: the three look cards took a full screen; the contrast table split "4.5 : 1" across two lines. | P2 | Cards are a row (swatch, name, text); the ratios use no-break spaces. | Fixed |
| T7 | Phone: lone links 17-20px high (list links, the score pill, sample-card links, the brand in the top bar, search boxes and the message box at 30-35px). | P2 | Link rows 36px, list and card links 32px, score pill 32px, search boxes and the message box 40px. | Fixed |
| T8 | Settings search found nothing for "dark mode" (it matched the whole phrase only). | P2 | Every word has to match, in any order; the Appearance entry says "theme", "light mode" and "dark mode". | Fixed |
| T9 | The Appearance controls were a row of buttons you tabbed through one by one. | P2 | One tab stop per group; arrow keys, Home and End move and choose. | Fixed |
| T10 | The look swatches showed the light colours even in a dark app. | P2 | They show the light or dark the app is in now. | Fixed |
| T11 | The desktop window and its start-up splash were cream even for a dark computer. | P2 | The window and splash follow the computer's dark mode. **Not verified in a running window** (the shell was only syntax-checked). | Fixed, unverified |

### Left, with reasons

1. **Fixed-pixel sizes other than text and corners** (paddings, icon sizes, control heights) do not scale with the text-size
   setting. The setting is "text size", and a larger text grows the controls that wrap it; icons stay put.
2. **Fonts: only names of fonts installed on the PC.** Nothing is downloaded, so a font that is not installed falls back to the
   generic family. The page cannot list the installed fonts (the browser's font list is permission-gated), so it suggests common names.
3. **Chart categorical colours are the same validated set in every look**; only the grid, axis and surfaces follow the theme. Changing
   those per look would need the colour-blind check (`dataviz` validator) to run on every custom palette.
4. **Colours that name an agent in a run** (lane colours, initials tiles for servers) are the same in every look, so an agent keeps its colour.
5. **Density** (compact, roomy) was optional in the brief and was not built.
6. **Not reviewed in a running desktop window:** the splash and window background change above; the first paint with the saved look
   injected by the desktop server is covered by tests, not by a capture of the installed app.

### How to repeat it

```powershell
cd frontend
node scripts/docs-shots.mjs --serve        # the throw-away copy on 8777 and 3199 (leave it running)
node scripts/theme-audit.mjs --ui http://127.0.0.1:3199 --out ..\theme-audit   # in a second window; about 12 minutes
```

`--only claude-light,custom-dark`, `--desktop-only`, `--phone-only` and `--routes /agents/` narrow it. The report is `report.json`.
Its measured rules are also tests: `frontend/tests/lib/theme-tokens.test.ts` (tokens, built-in looks readable) and
`frontend/tests/lib/theme.test.ts` (a custom look is readable on every surface).


## MCP servers view (2026-12-03)

A pass on `/mcp/` only. Behaviour, API and test ids are unchanged.

- **Summary strip.** Six tiles (All, Ready, Off, Needs setup, Needs approval, Has issues) replace the filter chips and are the filters. Pressing the active tile clears it. A line shows the tools found in tests.
- **List.** Group headings with counts, sort by status or name, tool count and access in each row, titles on truncated names, one row height, `/` focuses search, arrows/Home/End/Enter, Escape clears search, "Clear search and filters" on an empty result.
- **Detail.** Sticky head, one-line last-test summary, copy buttons for command/address, **Remove** separated from **Advanced**, credentials as tidy rows.
- **Tools tab.** Filter box (6+ tools), count, copy name, long descriptions clamped to two lines with Show more, loading and empty states.
- **Health tab.** One status block, last test time, copyable error, issues from the harness.
- **Decision model.** Licence and security text collapsed behind "Read licence and security details" with a two-line summary.
- **Phone.** Sticky Back row and tabs, 44px tap targets, tabs wrap instead of scrolling sideways.

Follow-up fixes after review:
- **Phone switch:** the 44px rule had padded the switch box and stretched the pill into a blob. It now keeps its 36x20 size and gets an invisible `:after` hit area (`inset:-12px -4px`), scoped to `.mcp-dtitle .switch`. Other switches (Settings page etc.) are not matched by that rule; checked in the CSS, not by a 375px Settings capture.
- **Equal rows:** a row with no tool count now shows "Not tested yet" (or "Not added yet" for catalog entries), so every row has the same three lines.
- **Tablet strip:** between 600 and 820px the six tiles stay on one row; the single-column list is the app's own layout there.
- **Tools total** is a quiet caption aligned under the tiles. The copy button got a border and more contrast.
- **Dark:** captured and looked at (list+detail, Tools, Health on desktop; Tools on phone). Tiles, selected row, status block, tool cards and the copy button read fine.

Measured (capture script, 1440, 768 and 375 wide, light and dark): no horizontal scroll on any captured screen; no tap target under 44px on phone/tablet.
Looked at by eye: light list+detail, Tools, Health, Settings on desktop; list, detail, Tools on phone and tablet; dark as listed above.
**Not done / not reviewed:** the other dark phone/tablet shots were captured but not all opened; at 768 the list is a long single-column scroll (detail is a separate screen there); the backend cuts tool descriptions at 300 characters, so some end in an ellipsis that cannot be expanded.
