# Software Architect Toolbox

A working toolbox for senior software architect engagements across SaaS platforms — subagents, multi-agent workflows, skills, diagram tooling, and MCP guides, all packaged to run inside [Claude Code](https://claude.com/claude-code).

The centrepiece is a multi-agent **Orchestrator-Worker** setup: the main Claude session decomposes and synthesises; specialist subagents handle focused research in parallel isolated context windows. Around it sit stack-specific skills, a diagram design system, and reference material for the team.

> **More coming soon.** This toolbox is added to regularly — new agents, workflows, skills, and reference guides. See [Roadmap](#roadmap).

---

## Contents

- [What's in the toolbox](#whats-in-the-toolbox)
- [Setup](#setup)
- [How to run](#how-to-run)
- [Workflows](#workflows)
- [Specialist Agents](#specialist-agents-single-agent-prompts)
- [Skills](#skills)
- [Diagram Design](#diagram-design)
- [MCP Servers](#mcp-servers)
- [Orchestrator Principles](#orchestrator-principles)
- [Roadmap](#roadmap)

---

## What's in the toolbox

| Category | What it is | Where |
|----------|------------|-------|
| **Workflows** | Multi-agent, parallel fan-out then synthesis into one deliverable (ADRs, plans, audits, doc sets) | [.claude/workflows/](.claude/workflows/) |
| **Specialist agents** | Single-purpose workers for one service, contract, option, or diagram | [.claude/agents/](.claude/agents/) |
| **Design-review agents** | `architect` (DDD + event-driven) and `java-architect` (JVM stack) for validating designs | [.claude/agents/](.claude/agents/) |
| **Skills** | Auto-activating engineering standards for a .NET / Kafka / MongoDB / Angular stack | [.claude/skills/](.claude/skills/) |
| **Diagram Design** | Editorial-quality diagram rendering (C4, event flows, sequence, ER, ~35 types) via the `diagram-design` plugin | [docs/diagram-design-guide.md](docs/diagram-design-guide.md) |
| **MCP guides** | Team reference on what MCP servers are and how to use them safely | [docs/mcp-servers-guide.md](docs/mcp-servers-guide.md) |
| **Role defaults** | Architect role, output standards, and architectural constraints that apply to every engagement | [CLAUDE.md](CLAUDE.md) |

---

## Setup

```bash
# Route subagents to Sonnet so the main session reasons at full strength
export CLAUDE_CODE_SUBAGENT_MODEL="claude-sonnet-4-6"   # bash/zsh
$env:CLAUDE_CODE_SUBAGENT_MODEL="claude-sonnet-4-6"     # PowerShell

# Open this workspace in Claude Code
claude .
```

> For platform-specific context (tech stack, constraints), add a local `CLAUDE.md` or `.claude/context/<engagement>.md` in the target repo. The agents and workflows here are platform-agnostic; the [skills](#skills) assume a specific stack — adapt or disable them per engagement.

---

## How to run

Everything runs as a conversation inside Claude Code. There are two modes:

**Workflows** — multi-agent, parallel fan-out. Use when the task spans multiple services, options, or modules. Paste the trigger phrase into the chat.

**Single agents** — one focused worker. Use for a quick, targeted lookup on a single service, contract, or component. Paste the agent prompt into the chat.

Claude Code does not auto-discover which workflow to use — you must name it explicitly.

---

## Workflows

Defined in [.claude/workflows/](.claude/workflows/). Each fans out subagents in parallel then synthesises into a single deliverable.

---

### `story-implementation-plan`

**What it does:** Takes a user story and produces a complete implementation plan from high level to low level — affected services, per-service component changes, and a cross-service ordered task list. Automatically runs cross-cutting analysis (API contracts, event contracts, security) only where needed.

**Phases:** Story Analysis → Service Impact (parallel) → Cross-Cutting Analysis (parallel, conditional) → Assemble Plan

**When to use:** Before implementation begins on any story that touches more than one service, introduces a contract change, or has unclear blast radius.

**Inputs:**

| Field | Required | Description |
|-------|----------|-------------|
| `story` | Yes | The user story text — As a / I want / So that, or free-form |
| `services` | No | Known service names to scope the analysis. If omitted, the workflow infers them from the story |
| `context` | No | Platform context — tech stack, architectural constraints |

**Trigger phrase:**
```
Run the story-implementation-plan workflow with:
{
  "story": "As a user I want to receive a real-time notification when my assigned work is overdue so that I can reprioritise my queue",
  "context": "Event-driven platform, Kafka for async, REST for sync, multi-region active/active target"
}
```

**Output:** Summary → Acceptance criteria coverage → L1 (story end-to-end) → L2 (per-service boundary changes) → L3 (component changes) → L4 (cross-service ordered task table) → Risks and open questions

---

### `adr-evaluate`

**What it does:** Researches N architectural options independently in parallel, then writes a complete, decisive ADR with consequences and alternatives considered.

**Phases:** Research Options (parallel, one per option) → Write ADR

**When to use:** Any significant architectural decision with two or more competing approaches. Each option is evaluated by an isolated subagent with no awareness of the others, avoiding anchoring bias.

**Inputs:**

| Field | Required | Description |
|-------|----------|-------------|
| `decision` | Yes | The decision statement — what is being decided |
| `options` | Yes | Array of option names to evaluate in parallel |
| `context` | No | Constraints, SLAs, or background the researcher needs |
| `dimensions` | No | Override evaluation dimensions. Default: RPO/RTO, Cost, Operational Burden, Failover, Consistency, Vendor Lock-in, Maturity |

**Trigger phrase:**
```
Run the adr-evaluate workflow with:
{
  "decision": "Cross-region database replication strategy for active/active",
  "options": ["Aurora Global Database", "CockroachDB", "Vitess with CDC"],
  "context": "RPO < 1 minute, RTO < 5 minutes, two active regions"
}
```

**Output:** Per-option scored evaluation table → Complete ADR (Status / Context / Decision / Consequences / Alternatives Considered)

---

### `multi-service-analysis`

**What it does:** Maps multiple bounded contexts in parallel, then synthesises a cross-service dependency report — ownership boundaries, event coupling, synchronous call chains, SPOFs, and active/active readiness.

**Phases:** Map Contexts (parallel, one per service) → Synthesise

**When to use:** Before a migration, platform audit, or any decision that requires understanding how services relate to each other. Also useful onboarding onto an unfamiliar platform.

**Inputs:**

| Field | Required | Description |
|-------|----------|-------------|
| `args` | Yes | Array of bounded context or service names to analyse |

**Trigger phrase:**
```
Run the multi-service-analysis workflow for:
["<service-a>", "<service-b>", "<service-c>"]
```

**Output:** Per-service context map → Cross-service report (ownership, coupling, call chains, SPOFs, active/active readiness, recommended actions)

---

### `event-flow-audit`

**What it does:** Traces multiple events or topics in parallel across any broker, then produces a risk-prioritised audit report covering idempotency gaps, missing DLQs, non-idempotent consumers, and cross-region replication holes.

**Phases:** Trace Flows (parallel, one per topic/event) → Audit Report

**When to use:** Before an active/active rollout, a Kafka migration, or any change that touches event consumers. Also useful as a periodic architecture health check on the event layer.

**Inputs:**

| Field | Required | Description |
|-------|----------|-------------|
| `args` | Yes | Array of topic names or event type names to trace |

**Trigger phrase:**
```
Run the event-flow-audit workflow for:
["<event-or-topic-a>", "<event-or-topic-b>", "<event-or-topic-c>"]
```

**Output:** Per-topic event flow trace → Audit report (risk register by priority, idempotency coverage, DLQ coverage, replication gaps, top 5 recommended actions)

---

### `doc-sweep`

**What it does:** Generates a chosen document type for multiple modules in parallel, then assembles them into a single document with table of contents, consolidated gaps list, and critical findings.

**Phases:** Generate Docs (parallel, one per module) → Assemble

**When to use:** Producing or refreshing BCP/DR runbooks, C4 diagrams, AsyncAPI contracts, or operational runbooks across multiple services at once.

**Inputs:**

| Field | Required | Description |
|-------|----------|-------------|
| `modules` | Yes | Array of module or service names |
| `docType` | Yes | `C4-COMPONENT`, `BCP-DR`, `ASYNC-API`, or `RUNBOOK` |
| `title` | No | Title for the assembled document |

**Trigger phrase:**
```
Run the doc-sweep workflow with:
{
  "modules": ["<module-a>", "<module-b>", "<module-c>"],
  "docType": "BCP-DR",
  "title": "Platform BCP/DR Runbook v1"
}
```

**Output:** Per-module document section → Assembled document (TOC + all sections + consolidated gaps + critical findings)

---

## Specialist Agents (single-agent prompts)

Use these for targeted, single-item lookups without spinning up a full workflow.

Defined in [.claude/agents/](.claude/agents/).

---

### `context-mapper` — map one bounded context

```
Use the context-mapper agent to map <context-name>.
```

---

### `event-flow-tracer` — trace one event or topic

```
Use the event-flow-tracer agent to trace <topic-or-event-name>.
Broker: <Kafka / SNS / SQS / EventBridge / Pub/Sub / webhook>.
```

---

### `adr-researcher` — evaluate one option

```
Use the adr-researcher agent to evaluate "<option-name>" for the decision: <decision statement>.
Dimensions: RPO/RTO, operational burden, cost, vendor lock-in.
```

---

### `security-threat-modeler` — STRIDE one component

```
Use the security-threat-modeler agent to run a STRIDE analysis on <component-name>.
Context: <what the component does and its trust boundaries>.
```

---

### `migration-planner` — plan one migration

```
Use the migration-planner agent to plan the migration from <current state> to <target state>.
Constraints: <zero-downtime / maintenance window OK / phased over N sprints>.
```

---

### `api-contract-reviewer` — review one contract

```
Use the api-contract-reviewer agent to review the <contract-name> API.
Type: <REST/OpenAPI / gRPC / AsyncAPI / GraphQL>.
Focus: <breaking changes / versioning / full review>.
```

---

### `doc-generator` — generate one doc section

```
Use the doc-generator agent to generate a <C4-COMPONENT / BCP-DR / ASYNC-API / RUNBOOK> for <module-name>.
```

---

### `c4-modeller` — produce one C4 diagram

Use for dedicated C4 work at any level. `doc-generator` covers the component view as part of a doc sweep; this agent goes deeper — level-consistency checks, deployment topology, dynamic flows, and architectural findings (sync chains, stateful containers, shared datastores).

```
Use the c4-modeller agent to produce a <L1-CONTEXT / L2-CONTAINER / L3-COMPONENT / DYNAMIC / DEPLOYMENT> diagram for <system-or-container-name>.
Scope: <what is in and out of the boundary>.
```

One diagram per invocation — fan out one agent per level to build a full diagram set.

Diagrams are written to [artifacts/c4-models/](artifacts/c4-models/) as `<system>-<level>.puml`, and returned inline as well.

---

### `story-analyst` — decompose one story (without full workflow)

```
Use the story-analyst agent to decompose this story:
<paste user story>
```

---

### `service-impact-assessor` — assess one service's contribution to a story

```
Use the service-impact-assessor agent to assess the impact on <service-name> for this story:
<paste user story>
This service's role: <what it must do differently>
```

---

### `architect` / `java-architect` — design review

`architect` validates a design against DDD and event-driven principles — bounded contexts, service boundaries, integration patterns, contracts, projections, process managers. `java-architect` reviews a Java/JVM service for architectural soundness — package structure, layering, DI, Spring Boot / Jakarta EE conventions, concurrency, transaction boundaries, dependency governance.

```
Use the architect agent to review this design: <paste design / link to code>.
```

---

## Skills

Auto-activating engineering standards in [.claude/skills/](.claude/skills/). Each declares when it activates and encodes the conventions for a specific stack (currently .NET services, Apache Kafka + KafkaFlow, MongoDB, Angular). Adapt or remove them per engagement.

| Skill | Activates when |
|-------|----------------|
| [`ddd-design`](.claude/skills/ddd-design/SKILL.md) | Designing domain models — aggregates, value objects, domain services, bounded contexts |
| [`microservices`](.claude/skills/microservices/SKILL.md) | Designing service boundaries, API contracts, gRPC, gateway, Docker/Kubernetes config |
| [`event-driven`](.claude/skills/event-driven/SKILL.md) | Designing message flows, integration events, Kafka topics, async communication |
| [`database`](.claude/skills/database/SKILL.md) | Data modelling, queries, SQL vs NoSQL, MongoDB collections / indexes / aggregation |
| [`frontend`](.claude/skills/frontend/SKILL.md) | Building or modifying Angular components, services, routes, forms, pipes |
| [`infra`](.claude/skills/infra/SKILL.md) | Local dev environment, Docker Compose, container / broker / database config |
| [`security-audit`](.claude/skills/security-audit/SKILL.md) | Reviewing auth, input validation, secret handling; preparing for security review |
| [`refactor`](.claude/skills/refactor/SKILL.md) | Refactoring, simplifying, extracting, or cleaning up existing code |

---

## Diagram Design

The [`diagram-design`](https://github.com/cathrynlavery/diagram-design) plugin renders diagrams — C4 sketches, event flows, sequence diagrams, ER models, and ~35 other types — as self-contained editorial HTML files, so architecture deliverables look consistent instead of like generic Mermaid output.

Two ways in:

1. **Create from a description** — *"Draw an architecture diagram of the order service: Web, Gateway, Orders, Postgres, Kafka. Focal: Orders + Kafka. Save to `docs/diagrams/order-service.html`."*
2. **Redraw a Mermaid or draw.io diagram** — `/diagram-design:import-mermaid <file>` or `/diagram-design:import-drawio <file>`. It rebuilds the diagram in this style (drops source coordinates/colours/fonts, keeps components and relationships), optionally retargeted with `--size`, `--detail`, `--audience`.

Brand is set once via onboarding (reads a site's CSS for palette + fonts); this repo is pinned to the `openmind-health` profile. Diagrams land in [docs/diagrams/](docs/diagrams/); PlantUML C4 still goes to [artifacts/c4-models/](artifacts/c4-models/).

Full guide: [docs/diagram-design-guide.md](docs/diagram-design-guide.md).

---

## MCP Servers

The workspace is wired to MCP servers ([.mcp.json](.mcp.json)) so agents can talk to real systems instead of working from pasted snippets — currently a read-only `postgres-order-db` and a `github` server. Both need credentials in your environment (`GITHUB_PERSONAL_ACCESS_TOKEN`, `ORDER_DB_READONLY_URI`) before their tools are available.

New to MCP, or want the team-wide rules on using it safely? Read [docs/mcp-servers-guide.md](docs/mcp-servers-guide.md).

---

## Orchestrator Principles

1. **Commoditise the workers, concentrate the judgment** — the value is in how you decompose the problem and synthesise the findings, not in any individual worker.
2. **Workers return summaries, not dumps** — if a specific detail must survive, workers flag it `[CRITICAL]`; don't trust summarisation to carry it automatically.
3. **Fan-out must be explicit** — Claude is conservative about parallelism by default. State the number of subagents and their exact scope.
4. **Watch the return context** — N detailed reports all returning to one window can fill it. Keep each worker mandate narrow and scoped to one item.

---

## Roadmap

The toolbox is actively growing. Planned and in progress:

- More specialist agents (cost modelling, data-contract governance, observability review)
- Additional workflows for platform audits and resilience testing
- Stack-agnostic skill variants alongside the current .NET / Kafka / Angular set
- Expanded reference guides (ADR patterns, event contract catalogues, DR runbook templates)

Suggestions and contributions welcome — open an issue or PR.
