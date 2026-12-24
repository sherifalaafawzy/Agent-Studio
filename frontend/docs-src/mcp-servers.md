---
title: MCP servers
section: Build
order: 36
summary: Add-ons that give agents new abilities; how to find, add, test and limit them.
tags: mcp, servers, tools, playwright, filesystem, git, catalog, add server, health, credentials
routes: /mcp/
---
**MCP servers** are add-ons that give agents new abilities such as browsing the web, using Git, reading files or your calendar. Each is a small program agents can call. New ones stay **off** until you approve them.

![MCP servers: the list on the left, the selected server on the right](shot:mcp-list)

## The list

Servers are grouped as **Needs setup**, **Installed**, **Built-in tools** and **Available from the catalog**. Each row has a status dot and badges: *read-only* or *can write*, and *data leaves PC*. A row of numbers above the list (All, Ready, Off, Needs setup, Needs approval, Has issues) doubles as the filter: press one to show only those servers, press it again to clear. Each row also shows how many tools the last test found. Search (press **/** to jump to it), sort **By status** or **By name** and, under **More filters**, filter by access and by area. Arrow keys, Home, End and Enter work in the list.

## The details

Pick a server and its details open on the right (on a phone, two screens with a Back button). Tabs:

- **Overview.**
- **Settings:** credentials, catalog settings and the panel for that server. For Playwright this holds the browser rules (keep allowed and blocked sites tight). Other servers have panels for the decision model, forecasting models, the trainer and cloud accounts.
- **Tools:** what the server offers, with a filter box for long lists, a copy button per tool name and long descriptions folded behind **Show more**.
- **Health and logs:** one status block (works, failed or not tested yet), a **Test** button, the error text with a **Copy error** button, and any issues the harness raised.

Under the title, one line shows the tool count and when it was last tested. The command or address has a copy button. Rarely used options are under **Advanced**; **Delete** sits apart in its own **Remove** section.

## Add a server

Press **Add server**. Three steps:

![Add server: catalog, your own server or an OpenAPI file](shot:mcp-add)

1. Choose the source: the **catalog**, **your own server** (a local command or a remote URL), a **bundle file** (`.mcpb`) or an **OpenAPI file**.
2. Fill in its settings. A server that can change things needs an explicit tick.
3. **Test** it.

## Bundle files (.mcpb)

A bundle is one file that holds a local MCP server, as made for Claude Desktop. Older `.dxt` files work too. Press **Add server**, choose **From a bundle file** and pick the file. Before anything runs you see its version, the command it starts, the tools its author lists and the settings it asks for.

- A bundle runs on this PC as you. The author name and signature are **not checked**, so install only files you trust.
- Node bundles need Node.js and `uv` bundles need uv. The page says so when one is missing. Python bundles use the Python on this PC, or the one Agent Studio runs on.
- **To update,** add the newer file of the same bundle. Settings and agents stay.
- **Delete server** also deletes the unpacked files.

## Credentials

Credentials are **write-only**: you can enter them but never read them back. The AI-BOM lists catalog servers (publisher, read-only kind, whether writes are allowed) and never credentials.

## Links

`/mcp/?server=<id>` opens a given server. The Catalog and the issue bar use it.

## Default servers

Filesystem, fetch, git and memory are on by default. GitHub (remote), Playwright, Brave and Context7 are one click in Settings. Servers run on this PC, as you, so approve only ones you trust.

On a phone:

![MCP servers on a phone](shot:mcp-mobile)

See [Add an MCP server](doc:howto-add-mcp) and [Catalog](doc:catalog).
