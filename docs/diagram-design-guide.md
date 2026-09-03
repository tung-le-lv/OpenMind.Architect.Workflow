# Using the `diagram-design` Plugin

Turns a plain-English request into one self-contained HTML file holding an editorial-quality diagram (architecture, flowchart, sequence, ER, timeline, ~35 more). No Mermaid look, no shadows.

## What it's for

It's a **design system for diagrams** — one accent colour, consistent type, editorial layout — so you don't hand-draw in Figma or ship generic Mermaid output. Two ways in:

1. **Create from a description** — the main use. You describe the diagram; it picks the type and renders.
2. **Redraw an existing Mermaid / draw.io diagram** — point it at the file and it *rebuilds* the diagram in this style.

**Onboarding from a website is a separate one-time step**, not a way to diagram a site. It reads a site's CSS for a palette + fonts and writes them into the style guide so every future diagram matches that brand. Onboard once, then create or redraw diagrams that all come out on-brand.

## How to use it

Just describe the diagram — the skill picks the type, states its plan, and renders. Be specific about **one type, one size, one destination**:

```
Draw an architecture diagram of the order service. Nodes: Web, Mobile,
Gateway, Orders, Postgres, Kafka, Notifications. Focal: Orders + Kafka.
Save to docs/diagrams/order-service.html
```

It confirms the chosen type, size, and what it will cut before drawing — redirect it there.

**Output** goes in `docs/diagrams/<name>.html` (or `artifacts/c4-models/` for PlantUML C4 per `CLAUDE.md`). Never the plugin folder.

## Commands

| Command | Purpose |
|---|---|
| `/diagram-design:import-drawio <file>` | Redraw a `.drawio` / `.drawio.png` / `.drawio.svg` in this style |
| `/diagram-design:import-mermaid <file>` | Redraw Mermaid (`.mmd` or fenced ` ```mermaid ` blocks) |
| `/diagram-design:export-diagram <file.html>` | Export to `.svg` / `.png` (needs `pip install playwright && playwright install chromium`) |
| `/diagram-design:profile [load\|save\|list] [name]` | Switch brand profiles per client |
| `/diagram-design:doctor` | Check Python / Playwright readiness |

## Brand

This repo is pinned to the **`openmind-health`** profile (`.diagram-design` marker), so diagrams use its zinc paper + teal accent + Inter automatically.

- Re-onboard from a site: `Onboard diagram-design to https://…`
- Back to the shipped skin: `/diagram-design:profile load default`
- Profiles live in `~/.diagram-design/profiles/`.

## Reference

Full spec: plugin `skills/diagram-design/SKILL.md` · recipes: `docs/cookbook.md` · source: <https://github.com/cathrynlavery/diagram-design>
Cache: `~/.claude/plugins/cache/diagram-design/diagram-design/2.6.12/`
