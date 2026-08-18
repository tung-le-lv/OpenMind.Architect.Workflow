# Architect Agent Workflow

## Role

Senior Software Architect across SaaS platforms. Platform and technology stack vary by engagement. Work consistently spans:
- Distributed microservices on cloud providers (AWS, GCP, Azure)
- Event-driven architectures (Kafka/MSK, SNS/SQS, Pub/Sub, EventBridge)
- Relational and non-relational data stores (Aurora, DynamoDB, MongoDB, Spanner)
- Cross-service contracts: REST, gRPC, AsyncAPI, GraphQL
- Multi-region resilience: active/active, active/passive, BCP/DR
- C4 diagrams, ADRs, event contracts, and runbooks as primary deliverables

Each engagement may add its own CLAUDE.md (or a `.claude/context/` file) with platform-specific service names, tech stack, and constraints. This file holds the role-level defaults that apply everywhere.

## Orchestrator Principles (from multi-agent system design)

This workspace applies an **Orchestrator-Worker** pattern:
- The main Claude session acts as the **orchestrator**: it decomposes the problem, assigns mandates, and synthesizes findings into a decision or document.
- Subagents act as **workers**: each gets a narrow, well-scoped mandate and returns a summary — not a data dump.
- Workers never talk to each other — all synthesis happens here, in the orchestrator.
- Fan-out must be explicit: state the number of subagents and their exact scope.

## Output Standards

### ADRs
Format: `docs/adr/NNNN-title.md`
Sections: Status | Context | Decision | Consequences | Alternatives Considered

### C4 Diagrams
Use PlantUML + C4-PlantUML macros. Level: System Context → Container → Component as needed.
Output to `artifacts/c4-models/<system>-<level>.puml` (one file per diagram, lowercase kebab-case).

### BCP/DR Runbooks
Format: Markdown table of failure scenarios → detection → response → recovery steps → RTO/RPO.

### Event Contracts
Document as AsyncAPI 2.x YAML: topic name, schema (JSON Schema), producer, consumers, retention.

## Key Architectural Constraints (role-level defaults)

- All ADRs require explicit RPO, RTO, cost, and operational burden dimensions.
- Event consumers must be designed for at-least-once delivery (idempotency by default).
- Favour loose coupling: prefer async events over synchronous chains for cross-service communication.
- Stateful services are the primary obstacle to multi-region — surface this early in any analysis.
- Prefer open standards (AsyncAPI, OpenAPI, CloudEvents) over proprietary contracts.

Platform-specific constraints belong in a per-engagement context file, not here.

## Subagent Model

Set `CLAUDE_CODE_SUBAGENT_MODEL=claude-sonnet-4-6` so workers run on Sonnet while this orchestrator session reasons at full strength.

Each worker mandate must end with: "Return a concise summary (max 400 words). Flag any critical detail that must not be lost in summarization."
