# Skill: Microservices

**Auto-activates when**: designing service boundaries, API contracts, gRPC, YARP gateway, Docker/Kubernetes configuration, or service-to-service communication.

## Purpose
Apply microservices best practices across the entire platform.

## Service Design Principles
1. **Single Responsibility** — one bounded context, one team, one deployment unit.
2. **Design for Failure** — assume any downstream call can fail; use Polly for resilience.
3. **Decentralised Data** — each service owns its database; no shared DB across services.
4. **Contract-First** — agree on request/response shapes before implementing endpoints.
5. **Avoid distributed transactions** — use Saga pattern + compensating transactions instead.

## Define service boundaries
Refer "Chapter 7. Service Granularity" in the book "Software Architecture - The Hard Parts by Neal Ford, Mark Richards, Pramod Sadalage, and Zhamak Dehghani" for proper service decomposition/composition.  

Some of the key indicators that a service boundary is needed:
1. Granularity Disintegrators
- Service scope and function: Is the service doing too many unrelated things?
- Code volatility: Are changes isolated to only one part of the service?
- Scalability and throughput: Do parts of the service need to scale differently?
- Fault tolerance: Are there errors that cause critical functions to fail within the service?
- Security: Do some parts of the service need higher security levels than others?
- Extensibility: Is the service always expanding to add new contexts?
2. Granularity Integrators
The four main drivers for granularity integration are as follows:
- Database transactions: is an ACID transaction required between separate services?
- Workflow and choreography: do services need to talk to one another?
- Shared code: do services need to share code between each other?
- Database relationships: although a service can be broken apart, can the data it uses be broken apart as well?

## Service-to-Service Communication
- Prefer async communication via events.

## Internal Architecture: Vertical Slice
- **Prefer Vertical Slice Architecture** inside each microservice over layered Clean Architecture.
- Organise code by **feature** (slice), not by layer. Each slice owns its request, handler, validator, response, and data access in one folder.
- A slice is self-contained: no shared Application/Infrastructure layer abstractions unless genuinely reused across ≥3 slices.
- Use MediatR for in-process dispatch; each slice has its own `Command`/`Query` + `Handler` in the same file or folder.
- Namespace convention should mirror folders: `<Service>.Features.<Aggregate>.<Slice>`.

```
src/services/catalog/
  Features/
    Course/
      CreateCourse/
      UpdateCourseDetails/
      PublishCourse/
    Lesson/
      AddLesson/
      UpdateLesson/
    PracticeLink/
      AttachPracticeLink/
      DetachPracticeLink/
  Common/                        # Only truly shared code (auth, errors, middleware)
```

- Avoid cross-slice dependencies. If two slices share logic, extract it to `Common/` only after the third use.
- Domain layer (Aggregates, Value Objects, Domain Events) remains separate — slices call into it; they do not replace it.

## API Design (Minimal APIs)
- Routes: `/<service>/api/v{version}/` prefix.
- Use `Results<T1, T2>` return types for strongly-typed responses.
- Return `ProblemDetails` on all errors (RFC 9457).
- Version via route segment `/v1/`, not headers.
- Always return `Location` header on `201 Created`.

## YARP Gateway (src/gateway/)
- All external traffic enters via the gateway.
- Authentication/authorisation enforced at gateway.
- Rate limiting applied at gateway via `RateLimiterMiddleware`.
- Downstream services trust the gateway's forwarded claims.

## Resilience (Polly v8 + .NET Resilience)
```csharp
builder.Services.AddHttpClient<IOrderingClient, OrderingClient>()
    .AddStandardResilienceHandler();
```
- Retry: 3 attempts, exponential back-off + jitter.
- Circuit breaker: open after 5 failures / 30 s window.
- Timeout: 10 s per request.

## Containerisation
- Multi-stage Dockerfile: `build` → `publish` → `runtime` (mcr.microsoft.com/dotnet/aspnet).
- Run as non-root user (`app` user).
- Health check: `/health` (liveness) + `/health/ready` (readiness).
- Pass config via environment variables / AWS Secrets Manager references.

## Observability
- Structured logging via Serilog → Amazon CloudWatch / Loki.
- Metrics via OpenTelemetry → Prometheus → Grafana (should not implement this by default, only when explicitly requested).
- Distributed tracing: OpenTelemetry → Tempo (should not implement this by default, only when explicitly requested).
- Mandatory correlation ID on every request/event.

## Behaviour
- Always structured logging to every new service.
- Only add health checks and OpenTelemetry to every new service when explicitly requested.
