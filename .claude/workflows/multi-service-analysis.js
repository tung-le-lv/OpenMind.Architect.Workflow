export const meta = {
  name: 'multi-service-analysis',
  description: 'Fan out one context-mapper subagent per service, then synthesise a cross-service dependency map',
  whenToUse: 'When you need to map bounded contexts across multiple services before an architecture decision or migration',
  phases: [
    { title: 'Map Contexts', detail: 'One context-mapper agent per service runs in parallel' },
    { title: 'Synthesise', detail: 'Orchestrator merges context maps into a cross-service dependency report' },
    { title: 'Export', detail: 'Write dependency map to docs/ as a markdown file' },
  ],
};

// args: string[] — list of service names to analyse
// e.g. args: ["assigned-work-service", "learning-insights-service", "nexus", "athena"]
const rawArgs = typeof args === 'string' ? JSON.parse(args) : args;
const services = Array.isArray(rawArgs) && rawArgs.length > 0
  ? rawArgs
  : ['assigned-work-service', 'learning-insights-service', 'nexus', 'athena'];

phase('Map Contexts');
log(`Mapping ${services.length} services in parallel: ${services.join(', ')}`);

const contextMaps = await parallel(
  services.map(service => () =>
    agent(
      `You are acting as the context-mapper agent.\n\nMap the bounded context for: **${service}**\n\nSearch the codebase, API definitions, event schemas, and any available documentation to produce the context map. Follow the output format in your system prompt exactly.\n\nReturn a concise summary (max 400 words). Flag any critical detail that must not be lost in summarisation.`,
      { label: `context-map:${service}`, phase: 'Map Contexts', agentType: 'context-mapper' }
    )
  )
);

phase('Synthesise');
log('Synthesising cross-service dependency map...');

const synthesis = await agent(
  `You are the architect orchestrator. Below are context maps produced by specialist agents for ${services.length} services.

${contextMaps.filter(Boolean).map((map, i) => `## ${services[i]}\n${map}`).join('\n\n---\n\n')}

Synthesise these into a cross-service architecture report covering:
1. **Ownership boundaries** — who owns what data
2. **Event coupling** — which services are tightly coupled through Kafka topics
3. **Synchronous dependency chains** — longest call chains and latency risk
4. **Single points of failure** — services that many others depend on
5. **Active/active readiness** — which services are stateful in ways that complicate multi-region
6. **Recommended next steps** — top 3 architectural actions to reduce coupling or improve resilience

Format as a structured markdown report. Be decisive — this is an architectural assessment, not a description.`,
  { label: 'synthesise', phase: 'Synthesise' }
);

// ─── Phase 3: Export ───────────────────────────────────────────────────────

phase('Export');

const outputPath = await agent(
  `Write the following cross-service architecture report to a markdown file under \`docs/\` in the current workspace.

Rules:
- Derive a kebab-case filename from the service list (e.g. services ["order-service", "payment-service"] → \`docs/multi-service-analysis-order-payment.md\`). Keep the slug under 60 characters.
- Create the file using the Write tool. Do not create any other files.
- Return ONLY the relative file path you wrote (e.g. \`docs/multi-service-analysis-order-payment.md\`). No explanation.

Report content to write:
${synthesis}`,
  { label: 'export-markdown', phase: 'Export' }
);

log('Multi-service analysis complete. Output: ' + outputPath);
return { contextMaps, synthesis, outputPath };
