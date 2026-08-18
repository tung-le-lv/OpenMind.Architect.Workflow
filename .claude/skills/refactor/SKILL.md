# Skill: Refactor

**Auto-activates when**: asked to refactor, simplify, clean up, extract, or improve existing code.

## Purpose
Safely refactor .NET code while preserving behaviour and improving maintainability.

## Refactoring Principles
1. **Tests first** — never refactor without passing tests to verify behaviour is preserved.
2. **Small steps** — one logical change per commit.
3. **No scope creep** — don't fix unrelated issues during a refactor.
4. **Leave it better** — apply the Boy Scout Rule: leave the code cleaner than you found it.

## Common Refactoring Patterns (with .NET context)

### Anemic Domain Model → Rich Domain Model
- Move validation and business logic from Application handlers into Aggregate methods.
- Replace public setters with private fields + domain methods.

### Large Handler → Split into Domain Logic + Handler
- If a Command Handler has >50 lines of logic, extract to a Domain Service or push into the Aggregate.

### Primitive Obsession → Value Objects
- Replace `Guid orderId` / `string email` with `OrderId` / `Email` typed records.

### Repository returning IQueryable → specific query methods
- Replace `GetAll().Where(...)` patterns in Application layer with named repository methods.

### Switch → Polymorphism / Strategy
- Convert `switch(status)` blocks on domain objects to domain methods on the Aggregate.

### Magic strings → Constants / Strongly-typed enums
- Centralise string constants; use `enum` + `switch expression` where appropriate.

## Behaviour
- Before refactoring: confirm tests pass and commit the baseline.
- Apply refactoring incrementally — one file or one concern at a time.
- After each step: run `dotnet build` and `dotnet test` to confirm green.
- Summarise each change with a conventional commit message.
- Never break the public API surface of an Aggregate or Application service without signalling it.
