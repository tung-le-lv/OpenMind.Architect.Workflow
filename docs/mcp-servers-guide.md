# Understanding MCP Servers

*A guide for everyone on the team — what MCP servers are, why we use them, and how to use them correctly in daily coding work.*

> **TL;DR**: An MCP server is a standard adapter that lets an AI coding assistant (like Claude Code) safely talk to a real system — a database, GitHub, Notion, an internal API — instead of you copy-pasting data into a chat window or writing one-off scripts. You don't call MCP tools directly; you just ask in plain English, and the AI picks the right tool.

---

## 1. What is an MCP Server?

**MCP (Model Context Protocol)** is an open standard, originally published by Anthropic, for connecting AI assistants to external systems. Think of it like **USB-C for AI tools**: before a common standard, every device needed its own proprietary cable. Every AI-to-database integration, every AI-to-Jira integration, every AI-to-internal-API integration used to mean bespoke, one-off glue code. MCP replaces all of that with one common connector.

Three pieces, always:

| Piece | What it is | Example in this repo |
|---|---|---|
| **MCP Client** | The AI tool the developer talks to | Claude Code (this session) |
| **MCP Server** | A small adapter exposing one system's capabilities as a standard set of callable "tools" | `postgres-order-db`, `github` |
| **Transport** | How client and server talk to each other | `stdio` (local process) or `http`/`sse` (remote service) |

Critically: **you never call an MCP tool directly.** You ask a question in plain English; the AI client sees which tools are available and decides whether one applies. The `list_schemas` / `execute_sql` / `list_objects` tool names only matter to the AI, not to you.

---

## 2. Why This Matters for an Enterprise Organization

Without MCP, "AI-assisted engineering" tends to produce two bad patterns:

1. **Ad hoc secret and data handling** — an engineer copy-pastes a database password, a chunk of production data, or an API key straight into a chat window so the AI has context. That data now lives in a chat transcript, permanently, outside of any access control.
2. **One-off integration scripts** — every team writes its own throwaway script to let an AI "see" a system, with inconsistent auth, inconsistent scoping, and no shared review process.

MCP fixes both by making the *connection* itself a reviewable, versioned, access-controlled artifact — not something improvised per conversation.

| Enterprise need | How an MCP server addresses it |
|---|---|
| Engineers need to query a database without memorizing SQL or getting standing DB access | A scoped, read-only MCP server (see §5) exposes query/schema tools without ever handing out broad credentials |
| Engineers need PR/issue context while coding | `github` MCP server lets Claude Code read issues, PRs, and checks directly |
| Engineers need internal docs/specs while implementing a feature | A Notion/Confluence MCP connector lets the AI pull the relevant doc instead of the engineer hunting for it |
| Security/platform teams need to control *what* AI can touch | Access is defined once, in a reviewable config (`.mcp.json`), not scattered across everyone's personal scripts |
| Auditability | Every MCP tool call is an explicit, named action — not a black-box copy-paste into a prompt |

---

## 3. Architecture Overview

Claude Code (or any MCP client) can be connected to several MCP servers at once, each fronting a different system:

```mermaid
flowchart LR
    Dev["👤 Developer"] -->|"plain-English request"| CC["Claude Code<br/>(MCP Client)"]

    CC -->|MCP protocol| GH["github<br/>MCP Server"]
    CC -->|MCP protocol| PG["crystaldba/postgres-mcp:latest<br/>MCP Server"]
    CC -->|MCP protocol| NO["Notion<br/>MCP Connector"]

    GH -->|GitHub API| GHAPI[("GitHub")]
    PG -->|SQL, read-only role| DB[("order_db<br/>Postgres")]
    NO -->|Notion API| NOAPI[("Notion workspace")]

    style CC fill:#4a5568,color:#fff
    style Dev fill:#2b6cb0,color:#fff
```

The developer only ever talks to Claude Code. Claude Code decides which MCP server (if any) is relevant to the request, and routes the call accordingly.

---

## 4. A Real Flow, Step by Step

Here's exactly what happens when a developer asks Claude Code a question that needs live data from `order_db`, using the `postgres-order-db` server already configured in this repo's [`.mcp.json`](../.mcp.json):

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant CC as Claude Code<br/>(MCP Client)
    participant MCP as crystaldba/postgres-mcp:latest<br/>(MCP Server, Docker)
    participant PG as Postgres<br/>order_db

    Dev->>CC: "What tables exist in order_db?"
    CC->>CC: Recognizes a DB question,<br/>selects list_objects tool
    CC->>MCP: call list_objects(schema="public")
    MCP->>PG: SELECT ... (connects as order_db_reader)
    Note over PG: Role has SELECT-only grants —<br/>enforced by Postgres itself
    PG-->>MCP: rows: orders, order_items, ...
    MCP-->>CC: structured JSON result
    CC-->>Dev: "order_db has 3 tables: orders,<br/>order_items, flyway_schema_history"
```

Notice what the developer never had to do: know the connection string, know SQL, know the credential, or paste anything sensitive into the chat. That's the point.

---

## 5. Security Model: Defense in Depth (worked example)

This is the part every engineer should actually understand, not just trust — because **the most visible control is not the one doing the real work.**

`postgres-order-db` is configured with `--access-mode=restricted`, a flag on the MCP server itself that enforces read-only queries at the transaction level. It's a good control. But it's also a **soft** one — anyone with write access to this repo could delete that flag in a one-line edit, and anyone could add a personal, unreviewed `local`-scoped override that shadows it entirely.

The control that actually holds regardless is one layer down: `order_db_reader`, the Postgres role the server connects as, has **only `SELECT` grants** — enforced by PostgreSQL itself, independent of any MCP configuration. We verified this directly: connecting as that role and attempting `CREATE TABLE` fails with `permission denied for schema public`, with zero involvement from the MCP server's flag.

```mermaid
flowchart TD
    A["--access-mode=restricted<br/>(MCP server flag)"] -->|"soft control —<br/>editable in a committed file"| B["order_db_reader role<br/>(SELECT-only grant)"]
    B -->|"hard control —<br/>enforced by Postgres itself"| C[("order_db")]

    style A fill:#c05621,color:#fff
    style B fill:#276749,color:#fff
```

**The lesson, generalized**: when you configure or review any MCP server, ask "what happens if this flag/setting is wrong or removed?" The real security boundary should be at the *system* being connected to (DB grants, API token scopes, repo permissions) — never solely at the *AI tooling* layer. Treat MCP-level restrictions as a nicer failure mode and an extra layer, not the guarantee.

Other things worth knowing:
- **Secrets never belong in `.mcp.json`.** Connection strings and tokens are referenced as `${ENV_VAR_NAME}` placeholders and resolved from your own machine's environment at connect time — the committed file never contains a literal secret.
- **Scope matters.** `project` scope (`.mcp.json`, committed) is shared with the whole team and should be reviewed like any other config change. `local` scope is personal and invisible to everyone else — useful, but also a way controls can silently not apply to one person.

---

## 6. Using MCP Servers in Your Daily Coding Tasks

**Do:**
- Just ask in plain English — *"what's the schema of the orders table"*, *"are there any open PRs touching the payments service"*, *"pull the API spec doc from Notion for the checkout flow"*. Claude Code figures out which tool, if any, to use.
- Run `claude mcp list` any time to see what's connected and what still needs authentication.
- Treat a "permission denied" or "tool not available" response as a signal to ask for broader access properly (via the config, reviewed) — not to go find a workaround credential.

**Don't:**
- Don't paste raw credentials, production data dumps, or tokens into the chat to "help the AI." If you find yourself doing that, it usually means the right MCP server doesn't exist yet — ask for one instead (§7).
- Don't assume a restriction flag is the only thing protecting a system. If you're setting one up, make sure there's also a hard control underneath (DB grants, a scoped API token, read-only IAM role).
- Don't add a personal `local`-scoped MCP server that quietly grants yourself broader access than the reviewed `project`-scoped one — that defeats the point of having a reviewed shared config.

---

## 7. MCP Servers Available Today

| Server | Scope | Gives you | Auth needed |
|---|---|---|---|
| `github` | Project (`.mcp.json`) | Issues, PRs, checks, repo content | `GITHUB_PERSONAL_ACCESS_TOKEN` env var |
| `postgres-order-db` | Project (`.mcp.json`) | Read-only schema/data access + query diagnostics for `order_db` | `ORDER_DB_READONLY_URI` env var |
| `claude.ai Notion` | Account-wide connector | Search, read, and create Notion pages | Connected via claude.ai connector settings |
| `claude.ai Google Drive` | Account-wide connector | Read Drive files | Connected via claude.ai connector settings |
| `claude.ai Mermaid Chart` | Account-wide connector | Render/validate Mermaid diagrams | Connected via claude.ai connector settings |
| `claude.ai Microsoft 365` | Account-wide connector | — | Not yet authenticated |

Project-scoped servers (`.mcp.json`) are shared with everyone who clones this repo; each person still authenticates individually. Account-wide connectors follow *your* claude.ai login everywhere, in every project.

---

## 8. Enterprise Adoption Roadmap: Which Servers, In What Order

Not every system is equally safe to connect. Risk varies by *category*, not by vendor — decide what to adopt next using tiers, not a wishlist.

### Tier 1 — Adopt first (naturally low blast radius)

| System type | Example | Why it's low-risk |
|---|---|---|
| Source control | GitHub/GitLab (read PRs, issues, checks) | Already broadly readable; low blast radius |
| Docs/wiki | Notion/Confluence | Pulls existing context; no write to source-of-truth systems |
| Project tracking | Jira/Linear | Read is free; create/update tickets is reversible and audited |

### Tier 2 — High value, but only after building the hard control underneath

Same discipline as `order_db` in this repo: a dedicated, scoped, read-only credential *before* the MCP server goes anywhere near the system.

| System type | Example | Prerequisite |
|---|---|---|
| Databases | Any production or staging DB | A dedicated read-only role, per database — never the app's own credential |
| Internal APIs | Internal REST/GraphQL services | A scoped service token via the API gateway, not a raw prod credential |
| Cloud infrastructure | AWS/GCP/Azure, read-only | A read-only IAM role — genuinely valuable for C4 diagrams and DR/multi-region analysis grounded in real infra, not memory |

### Tier 3 — Real value, needs tighter scoping and often role-gating

| System type | Example | Constraint |
|---|---|---|
| Observability | Datadog/Grafana/CloudWatch | Read-only; logs often carry PII — scrub or restrict before connecting |
| CI/CD | Build/pipeline status and logs | Status and logs only — never wire up "trigger a deploy" without a human-approval gate in front of it |
| Message brokers | Kafka/SNS/SQS | Topic/schema introspection only; publishing/consuming can trigger real side effects in an event-driven system |

### Tier 4 — Avoid, or require human approval on every write

| System type | Why |
|---|---|
| Production infra writes (Terraform state, IAM, deploy triggers) | Blast radius too large for a config flag to govern — needs approval-per-action, not a restriction flag |
| Send-capable comms (Slack/email as the org) | Risk of the agent sending something wrong under a real identity — if adopted, use a clearly-labeled bot identity, never a human's account |
| Payments/billing | Never grant write access here, regardless of what restriction is configured |

### The actual selection question

For any candidate system, before connecting it at all:

> **Does it support a genuinely scoped, read-only credential — and what's the worst plausible action if the AI-facing restriction fails or gets bypassed?**

If the answer to the first half is "no," that's the prerequisite work — not a reason to connect it anyway with only an app-level flag in front of it.

---

## 9. Requesting a New MCP Server

If a system you need isn't connected yet:

1. Check whether it's an account-wide **claude.ai connector** first (Notion, Google Drive, Slack, etc.) — those are one-click via claude.ai connector settings, no engineering work required.
2. Otherwise, it's a project-scoped addition: `claude mcp add --transport <stdio|http> <name> <target> --scope project`. This writes to `.mcp.json` and goes through normal code review like any other change.
3. **Always define the hard control before the soft one**: if the target system supports scoped/read-only credentials (a dedicated DB role, a fine-grained API token), set that up first. The MCP-level flags are the second layer, not the first.
4. Never commit a literal secret — reference it as `${ENV_VAR}` and document where that variable needs to be set (locally: your own shell/registry; in production: a secrets manager, injected by the deployment platform).
