# Skill: Event-Driven Architecture

**Auto-activates when**: designing message flows, integration events, KafkaFlow configuration, Kafka topics, or discussing async communication between services.

## Purpose
Design robust, reliable event-driven communication between microservices using KafkaFlow + Apache Kafka.

## Core Principle — Kafka Events Only, No Internal Domain Events
- There is **no separate internal domain event layer**. The aggregate collects **Kafka integration events directly** as its domain events.
- Events are Avro `ISpecificRecord` types, auto-generated from `.avsc` schemas via `dotnet avrogen`.
- The repository publishes uncommitted events to Kafka after persisting the aggregate.
- This keeps the architecture simple: one event type (`ISpecificRecord`), one publish path (Kafka).

## Event Design Rules
1. Event contracts are defined by **Avro schemas** (`.avsc` files) in the Domain layer under `Events/`.
2. C# classes are **auto-generated** into `Events/Generated/` via a `BeforeTargets="CoreCompile"` MSBuild target running `dotnet avrogen`.
3. Always use schema registry. Design for backward compatibility — add fields, never remove/rename.
4. Event names are past tense: `OrderPlacedEvent`, `PaymentConfirmedEvent``.
5. Namespace convention: `OpenMind.<Service>.Integration.Events`.

## Topic Design
- **One aggregate = one Kafka topic** (e.g. `order-events`, `payment-events`).
- Event ordering within a topic is guaranteed by the **aggregate ID as the Kafka message key** — all events for the same aggregate land on the same partition, preserving order.
- Never mix events from different aggregates on the same topic.
- Topic naming convention: `<aggregate-plural>-events` (kebab-case, lowercase). Never hardcode topic names in code — use configuration.

### Code Generation in `.csproj`
```xml
<ItemGroup>
  <AvroSchemaFiles Include="Events\*.avsc" />
</ItemGroup>
<Target Name="GenerateAvroClasses" BeforeTargets="CoreCompile"
        Inputs="@(AvroSchemaFiles)" Outputs="$(IntermediateOutputPath)avrogen.marker">
  <Exec Command="dotnet avrogen -s %(AvroSchemaFiles.Identity) $(ProjectDir)Events/Generated" />
  <Touch Files="$(IntermediateOutputPath)avrogen.marker" AlwaysCreate="true" />
</Target>
```

## Kafka Events as Domain Events in Aggregates

Aggregates hold a `List<ISpecificRecord>` for uncommitted Kafka events. Domain operations add events directly. No MediatR `INotification`, no internal domain event dispatcher.

```csharp
public class OrderAggregate : IAggregateRoot
{
    private readonly List<ISpecificRecord> _events = [];
    public IReadOnlyCollection<ISpecificRecord> UncommittedEvents => _events;
    public void ClearUncommittedEvents() => _events.Clear();

    public static OrderAggregate CreateOrder(Guid buyerId, Guid createdBy)
    {
        var order = new OrderAggregate(buyerId, createdBy);
        // Kafka event added directly in constructor
        // AddDomainEvents(new OrderCreated { Id = Id, BuyerId = BuyerId, CreatedAt = CreatedAt });
        return order;
    }

    public PlaceOrderResult PlaceOrder()
    {
        // ... validation via specification ...
        State = OrderState.Placed;

        AddDomainEvents(new OrderPlacedEvent
        {
            OrderId = Id,
            BuyerId = BuyerId,
            TotalAmount = TotalAmount
        });

        IncrementVersion();
        return new PlaceOrderResult.Success(Id);
    }

    private void AddDomainEvents(ISpecificRecord @event)
    {
        _events.Add(@event);
    }
}
```

## Repository — Persist Then Publish

The repository persists the aggregate to MongoDB, then batch-publishes all uncommitted events to Kafka using the **aggregate ID as the message key** (ensures partition-level ordering).

```csharp
public class MongoOrderRepository(
    IMongoCollection<OrderDocument> orders,
    IMessageProducer<IEventsProducer> producer,
    ILogger<MongoOrderRepository> logger) : IOrderRepository
{
    public async Task<OrderAggregate> Create(OrderAggregate order)
    {
        await orders.InsertOneAsync(ToDocument(order));
        await PublishEventsAsync(order);
        return order;
    }

    public async Task<OrderAggregate> Update(OrderAggregate order)
    {
        var result = await orders.ReplaceOneAsync(
            x => x.Id == order.Id, ToDocument(order));

        if (result.MatchedCount == 0)
            throw new InvalidOperationException($"Order id={order.Id} does not exist.");

        await PublishEventsAsync(order);
        return order;
    }

    private async Task PublishEventsAsync(OrderAggregate entity)
    {
        var messages = entity.UncommittedEvents
            .Select(kafkaEvent => ProducerMessage.New(
                entity.Id.ToString(),   // ← Message key = aggregate ID
                kafkaEvent
            ))
            .ToArray();

        if (messages.Length == 0) return;

        logger.LogInformation("Publishing {Count} event(s) for Order {OrderId}: [{EventTypes}]",
            messages.Length, entity.Id,
            string.Join(", ", entity.UncommittedEvents.Select(e => e.GetType().Name)));

        await producer.BatchPublishAsync(messages);
        entity.ClearUncommittedEvents();
    }
}
```