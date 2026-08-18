# Skill: DDD Design

**Auto-activates when**: designing domain models, creating aggregates, value objects, domain services, discussing bounded contexts, or modelling business rules.

## Purpose
Guide every domain modelling decision according to DDD tactical and strategic patterns.

## Tactical Patterns Cheat-Sheet

### Aggregate
- Single transaction boundary — only one aggregate changes per command.
- Expose behaviour, not data.
- Reference other aggregates by ID only (never direct object reference).
- Raise Domain Events from inside business methods (not from handlers).

### Entity
- Has a unique identity that persists across state changes.
- Equality based on identity (ID), not attributes.
- Contains behaviour and enforces its own invariants.
- Lives inside an Aggregate — never accessed directly from outside the Aggregate Root.
- Example: `OrderItem` inside `Order`, `CartEntry` inside `ShoppingCart`.

### Value Object
- Immutable, no identity. Use C# `record` with value-based equality.
- Encapsulate validation in the constructor; throw `DomainException` on invalid input.
- Example: `Money`, `Address`, `OrderId`.

### Domain Service
- Stateless logic that doesn't naturally belong to an aggregate.
- Only used when an operation involves multiple aggregates.
- Lives in `Domain/Services/`.

### Domain Event
- Named in past tense: `OrderPlacedDomainEvent`.
- Sealed positional record.
- Raised inside aggregate, dispatched AFTER persistence via MediatR `INotificationHandler`.
- Use Kafka events as domain events for integration with other systems. No need to create internal domain events.

### Repository Interface
- Defined in Domain layer; implemented in Infrastructure.
- Returns Aggregates, not projections.
- Always `Task` / `CancellationToken` signatures.

## Strategic Patterns

### Bounded Context
- Each service = one bounded context.
- Define a Ubiquitous Language glossary per context.
- Cross-context communication: Integration Events only.

### Context Mapping
- Anti-Corruption Layer (ACL) when consuming external contexts.
- Shared Kernel only for `building-blocks` (no business logic).

## Behaviour
- When asked to model a domain, start with Event Storming output (identify domain events first).
- Identify Aggregates from command/event clusters.
- Challenge anemic domain models — push logic into aggregates.
- Always define the Ubiquitous Language for new concepts before writing code.
