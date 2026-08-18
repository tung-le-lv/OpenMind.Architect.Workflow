# Skill: Database NoSQL

**Auto-activates when**: designing data models, writing queries, choosing between SQL and NoSQL, working with MongoDB collections, indexes, aggregation pipelines, or data access patterns in .NET services.

## Preferred Stack
- **Primary database**: MongoDB (NoSQL document store)
- **Driver**: MongoDB.Driver (official C# driver)
- **Abstraction**: Repository pattern — `IMongoRepository<T>` in Domain, implementation in Infrastructure
- **No EF Core for MongoDB** — use the native driver directly

## Document Modelling Principles

### Embed vs Reference
- **Embed** when data is accessed together, has no independent lifecycle, and the array is bounded (< a few hundred items).
- **Reference** (store `ObjectId`) when data has its own lifecycle, is shared across documents, or grows unbounded.
- Rule of thumb: model for your most common query, not for normalisation.

### Aggregate → Collection mapping
- One DDD Aggregate = one MongoDB collection.
- The Aggregate Root maps to the top-level document.
- Child entities and value objects are embedded sub-documents.
- Example: `Order` document embeds `OrderLines[]`, `ShippingAddress`, but references `CustomerId`.

### Document conventions
- Use `BsonId` + `ObjectId` for `_id`, or a strongly-typed ID value object serialised as string.
- Always include `CreatedAtUtc` and `UpdatedAtUtc` on every document.
- Use `[BsonElement("camelCaseName")]` to control field names.
- Never store sensitive data (passwords, tokens) in documents — use references to secrets store.

## Repository Pattern

```csharp
// Domain layer — no MongoDB types
public interface IOrderRepository
{
    Task<Order?> GetByIdAsync(OrderId id, CancellationToken ct = default);
    Task AddAsync(Order order, CancellationToken ct = default);
    Task UpdateAsync(Order order, CancellationToken ct = default);
}

// Infrastructure layer
public sealed class OrderRepository : IOrderRepository
{
    private readonly IMongoCollection<Order> _collection;

    public OrderRepository(IMongoDatabase db)
        => _collection = db.GetCollection<Order>("orders");

    public Task<Order?> GetByIdAsync(OrderId id, CancellationToken ct)
        => _collection.Find(o => o.Id == id).FirstOrDefaultAsync(ct);

    public Task AddAsync(Order order, CancellationToken ct)
        => _collection.InsertOneAsync(order, cancellationToken: ct);

    public Task UpdateAsync(Order order, CancellationToken ct)
        => _collection.ReplaceOneAsync(o => o.Id == order.Id, order, cancellationToken: ct);
}
```

## Indexing Rules
- Always create indexes for fields used in `Find` filters or sort predicates.
- Use compound indexes to support the most common query shape.
- Create indexes via `IHostedService` on startup (not in migrations).
- Use `unique: true` for natural keys (e.g. email, SKU).
- Use TTL indexes for time-expiring documents (e.g. sessions, OTP codes).

## Aggregation Pipeline
- Prefer aggregation pipelines over multiple round-trips.
- Use `$lookup` sparingly — denormalise hot query paths instead.
- Use `$project` to return only needed fields (avoids over-fetching).
- Use `$facet` for paginated queries with total count in one round-trip.

## Transactions
- Use MongoDB multi-document transactions only when atomicity across collections is required.
- Prefer designing documents so a single write is sufficient (embed child data).
- For cross-service consistency, use the **Outbox pattern** (write event + state in same document).

## Outbox Pattern with MongoDB
```csharp
// Atomically update aggregate and append outbox entry in one document write
var update = Builders<Order>.Update
    .Set(o => o.Status, OrderStatus.Placed)
    .Push(o => o.OutboxEvents, new OutboxEvent(integrationEvent));

await _collection.UpdateOneAsync(o => o.Id == order.Id, update, cancellationToken: ct);
```

## Connection & DI Setup
```csharp
// Infrastructure registration
services.AddSingleton<IMongoClient>(_ => new MongoClient(configuration["MongoDB:ConnectionString"]));
services.AddScoped<IMongoDatabase>(sp =>
    sp.GetRequiredService<IMongoClient>().GetDatabase(configuration["MongoDB:Database"]));
```

- Store connection strings in `appsettings.Development.json` locally, AWS Secrets Manager in prod.
- Never hardcode connection strings.

## Behaviour
- Default to MongoDB for new services unless relational integrity is a hard requirement.
- When designing a collection schema, always ask: "what queries will this serve?"
- Prefer read-optimised denormalised documents over normalised relational-style references.
- Always propose indexes alongside collection/query designs.
- Flag unbounded array growth as a risk and suggest alternatives (bucketing, separate collection).
