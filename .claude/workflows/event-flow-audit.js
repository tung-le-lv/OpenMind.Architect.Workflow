export const meta = {
  name: 'event-flow-audit',
  description: 'Trace multiple Kafka event flows in parallel, then produce a cross-topic audit report highlighting idempotency gaps, missing DLQs, and replication coverage',
  whenToUse: 'When auditing Kafka event architecture before a migration, active/active rollout, or consumer refactor',
  phases: [
    { title: 'Trace Flows', detail: 'One event-flow-tracer agent per topic runs in parallel' },
    { title: 'Audit Report', detail: 'Orchestrator synthesises findings into a prioritised risk register' },
    { title: 'Export', detail: 'Write audit report to docs/ as a markdown file' },
  ],
};

// args: string[] — Kafka topic names to trace
// e.g. args: ["assigned-work.created", "learning-insight.computed", "content.published"]

const rawArgs = typeof args === 'string' ? JSON.parse(args) : args;
const topics = Array.isArray(rawArgs) && rawArgs.length > 0 ? rawArgs : [];

if (topics.length === 0) {
  log('WARNING: No topics provided in args — pass topic names as a string array.');
}

phase('Trace Flows');
log(`Tracing ${topics.length} event flows in parallel: ${topics.join(', ')}`);

const flows = await parallel(
  topics.map(topic => () =>
    agent(
      `You are acting as the event-flow-tracer agent.\n\nTrace the complete event flow for Kafka topic: **${topic}**\n\nSearch the codebase for producers, consumers, schema definitions, DLQ configuration, and MSK Replicator setup for this topic. Follow the output format in your system prompt exactly.\n\nReturn a concise summary (max 400 words). Flag [CRITICAL] for non-idempotent consumers, missing DLQs on critical paths, or topics with no cross-region replication.`,
      { label: `trace:${topic}`, phase: 'Trace Flows', agentType: 'event-flow-tracer' }
    )
  )
);

phase('Audit Report');
log('Synthesising event flow audit report...');

const report = await agent(
  `You are the architect orchestrator. Below are event flow traces for ${topics.length} Kafka topics.

${flows.filter(Boolean).map((flow, i) => `## Topic: ${topics[i]}\n${flow}`).join('\n\n---\n\n')}

Produce a **Kafka Architecture Audit Report** covering:

### 1. Risk Register (prioritised)
| Priority | Topic | Risk | Impact | Recommended Fix |
|----------|-------|------|--------|-----------------|
(P1 = blocks active/active rollout, P2 = data integrity risk, P3 = operational)

### 2. Idempotency Coverage
Which consumers are confirmed idempotent vs. unknown/at-risk.

### 3. DLQ Coverage
Topics with and without dead-letter queue configuration.

### 4. Cross-Region Replication Gaps
Topics not covered by MSK Replicator that should be for active/active.

### 5. Recommended Actions (top 5)
Ordered by risk reduction per effort.

Be specific — name services and topics. Avoid generic advice.`,
  { label: 'audit-report', phase: 'Audit Report' }
);

// ─── Phase 3: Export ───────────────────────────────────────────────────────

phase('Export');

const outputPath = await agent(
  `Write the following Kafka audit report to a markdown file under \`docs/\` in the current workspace.

Rules:
- Derive a kebab-case filename from the topic list (e.g. topics ["assigned-work.created", "content.published"] → \`docs/event-flow-audit-assigned-work-content.md\`). Keep the slug under 60 characters.
- Create the file using the Write tool. Do not create any other files.
- Return ONLY the relative file path you wrote (e.g. \`docs/event-flow-audit-assigned-work-content.md\`). No explanation.

Audit report content to write:
${report}`,
  { label: 'export-markdown', phase: 'Export' }
);

log('Event flow audit complete. Output: ' + outputPath);
return { flows, report, outputPath };
