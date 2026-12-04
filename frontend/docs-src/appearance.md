---
title: Appearance and themes
section: Reference
order: 91
summary: Choose the Claude look, the OpenAI look or your own colours and fonts, in light or dark.
tags: appearance, theme, themes, colours, colors, fonts, dark mode, light mode, custom, contrast, accessibility, text size, corners, claude, openai
routes: /settings/
---
**Settings > Appearance** changes how Agent Studio looks. Everything shows at once and is remembered, also after you restart the app.

![Appearance settings: the three looks](shot:appearance-skins)

## Pick a look

- **Claude** is the default: warm paper tones, a terracotta accent and serif titles.
- **OpenAI** is clean and neutral, with a green accent, sans-serif titles and tighter corners. It is an original design in that spirit: it uses no logos or fonts that belong to anyone else.
- **Custom** is yours: you choose the colours and fonts.

**Light or dark** is a separate choice (follow my computer, light, or dark) and works with every look. The small sun and moon button at the foot of the sidebar changes the same setting.

## Make your own

Choose **Custom** and you get:

1. **Colours.** Five per mode: page background, cards and panels, text, borders and the accent. Use the colour picker or type a hex value such as `#2563eb`. The hover, soft and muted shades, and the text colour that sits on the accent, are worked out for you. Light and dark are separate sets: switch between **Light colours** and **Dark colours** to edit each. **Start from Claude** or **Start from OpenAI** copies one of the built-in palettes as a starting point.
2. **Success, warning and error colours** are optional. Leave them alone and the defaults are used.
3. **Fonts.** One for the interface, one for titles and one for code. Type the name of a font that is **already installed on this PC**, or several separated by commas. Nothing is ever downloaded, so it works offline and nothing leaves your computer. If none of the fonts is found, a plain serif, sans-serif or monospace font is used instead.
4. **Text size** (small, medium, large) and **corners** (sharp, default, round).
5. **Logo.** The mark in the corner of the sidebar: spark (the default), bolt, hexagon, diamond, orbit, bubble, target, star, heart, shield, leaf, flame, cloud, moon, crown or sun. It is saved in your theme file as `"logo"`, so it travels with your colours. The Claude and OpenAI looks always use the spark.

The **Preview** shows a sample card, buttons, a chart, a table and a code block in the colours you are editing, even when you are editing dark colours while the app is light.

![Custom colours with the readability check](shot:appearance-custom)

## The readability check

Below the colours, **Readability** measures your choices the way the web accessibility guidelines (WCAG AA) do: 4.5 to 1 for normal text, 3 to 1 for large text and controls. It only **warns**; it never stops you. Secondary text, link colours and status text are nudged automatically until they are readable, but your own text colour, background and accent are kept exactly as you picked them.

## Share a theme

**Export theme file** saves your colours, font names, size, corners and logo as a small file. **Import** reads one back, from a file or pasted text. The file is checked field by field: only the known fields are accepted, fonts must be plain names, and nothing in it is ever run.

Your look is part of a settings export (**Settings > Backup and history**) too. It contains no secrets.

## Good to know

- **Reset appearance** goes back to Claude with light/dark following your computer. Your custom colours are kept until you press **Reset custom to defaults**.
- Charts, maps and the Science Lab take their colours from the look you chose. Colours that tell things apart (one agent from another in a run, the lanes of a timeline) stay the same in every look so they keep meaning the same thing.
- Apps you build with an agent have their own theme, separate from this one.
- If the look could not be saved on this PC (the server is not running), it still applies here and a message says so.
