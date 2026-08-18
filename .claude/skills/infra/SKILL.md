# Skill: Infrastructure

**Auto-activates when**: setting up local development environment, Docker Compose, container configuration, or infrastructure for services.

## Purpose
Provide standard infrastructure configurations for local development, including message brokers, databases, and supporting tools.

---

## Local Development — Docker Compose

Use this `docker-compose.yml` at the repository root for local development:

```yaml
version: '3.8'

services:
  redpanda:
    image: redpandadata/redpanda:v24.2.4
    container_name: redpanda
    command:
      - redpanda
      - start
      - --kafka-addr internal://0.0.0.0:9092,external://0.0.0.0:19092
      - --advertise-kafka-addr internal://redpanda:9092,external://localhost:19092
      - --pandaproxy-addr internal://0.0.0.0:8082,external://0.0.0.0:18082
      - --advertise-pandaproxy-addr internal://redpanda:8082,external://localhost:18082
      - --schema-registry-addr internal://0.0.0.0:8081,external://0.0.0.0:18081
      - --rpc-addr redpanda:33145
      - --advertise-rpc-addr redpanda:33145
      - --mode dev-container
      - --smp 1
      - --default-log-level=info
    ports:
      - "18081:18081"  # Schema Registry
      - "18082:18082"  # REST Proxy
      - "19092:19092"  # Kafka API
      - "19644:9644"   # Admin API
    volumes:
      - redpanda-data:/var/lib/redpanda/data
    healthcheck:
      test: ["CMD-SHELL", "rpk cluster health | grep -E 'Healthy:.+true' || exit 1"]
      interval: 15s
      timeout: 3s
      retries: 5
      start_period: 5s

  redpanda-console:
    image: redpandadata/console:v2.7.0
    container_name: redpanda-console
    depends_on:
      redpanda:
        condition: service_healthy
    ports:
      - "8080:8080"
    environment:
      KAFKA_BROKERS: "redpanda:9092"
      KAFKA_SCHEMAREGISTRY_ENABLED: "true"
      KAFKA_SCHEMAREGISTRY_URLS: "http://redpanda:8081"
      REDPANDA_ADMINAPI_ENABLED: "true"
      REDPANDA_ADMINAPI_URLS: "http://redpanda:9644"

  mongodb:
    image: mongo:7.0
    container_name: mongodb
    ports:
      - "27017:27017"
    environment:
      MONGO_INITDB_ROOT_USERNAME: admin
      MONGO_INITDB_ROOT_PASSWORD: password
    volumes:
      - mongodb-data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5

  postgres:
    image: postgres:16-alpine
    container_name: postgres
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
      POSTGRES_DB: playground
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  redpanda-data:
  mongodb-data:
  postgres-data:
```

## Local Ports Reference

| Service | Port | Purpose |
|---|---|---|
| Redpanda (Kafka API) | 19092 | Kafka-compatible broker |
| Redpanda (Schema Registry) | 18081 | Avro schema registry |
| Redpanda (REST Proxy) | 18082 | HTTP produce/consume |
| Redpanda (Admin API) | 19644 | Cluster management |
| Redpanda Console | 8080 | Web UI for topics, schemas, consumers |
| MongoDB | 27017 | Document database |
| PostgreSQL | 5432 | Relational database |

## Connection Strings (appsettings.Development.json)

```json
{
  "MongoDB": {
    "ConnectionString": "mongodb://admin:password@localhost:27017",
    "Database": "<service-name>"
  },
  "Kafka": {
    "Brokers": "localhost:19092",
    "SchemaRegistryUrl": "http://localhost:18081"
  },
  "ConnectionStrings": {
    "Postgres": "Host=localhost;Port=5432;Database=playground;Username=postgres;Password=password"
  }
}
```
