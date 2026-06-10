export const meta = {
  name: 'story-implementation-plan',
  description: 'Turn a user story into a layered implementation plan — from affected bounded contexts down to ordered per-service tasks, including cross-cutting concerns',
  whenToUse: 'When a user story requires analysis of impact across multiple services before implementation begins',
  phases: [
    { title: 'Analyse Story', detail: 'Decompose story into affected contexts, change types, and cross-cutting concerns' },
    { title: 'Assess Service Impact', detail: 'One service-impact-assessor per affected service runs in parallel' },
    { title: 'Cross-Cutting Analysis', detail: 'Parallel agents for API contracts, event contracts, and security — only where flagged' },
    { title: 'Assemble Plan', detail: 'Synthesise into a full layered implementation plan with cross-service task ordering' },
    { title: 'Export', detail: 'Write implementation plan to docs/ as a markdown file' },
  ],
};

// args: { story: string, services?: string[], context?: string }
// story   — the user story text (As a... / I want... / So that... or free form)
// services — optional list of known services to scope the analysis; if omitted the story-analyst infers them
// context  — optional platform context (tech stack, architecture notes, constraints)

const parsedArgs = typeof args === 'string' ? JSON.parse(args) : (args ?? {});
const story = parsedArgs.story ?? '';
const knownServices = parsedArgs.services ?? [];
const platformContext = parsedArgs.context ?? '';

if (!story) {
  log('WARNING: No story provided in args.story. Pass the user story text as args.story.');
}

// ─── Phase 1: Story Analysis ───────────────────────────────────────────────

phase('Analyse Story');
log('Decomposing user story into affected contexts and cross-cutting concerns...');

const analysis = await agent(
  `You are acting as the story-analyst agent.

**User story:**
${story}

${knownServices.length > 0 ? `**Known services in this platform:** ${knownServices.join(', ')}` : ''}
${platformContext ? `**Platform context:** ${platformContext}` : ''}

Decompose this story following your system prompt exactly. Identify all affected bounded contexts, change types, cross-cutting concerns, and the dependency order for implementation.

Return the full structured output. Flag [CRITICAL] and [AMBIGUOUS] items.`,
  { label: 'story-analyst', phase: 'Analyse Story', agentType: 'story-analyst' }
);

if (!analysis) {
  log('Story analysis failed — cannot continue.');
  return { error: 'Story analysis returned no result.' };
}

// Extract affected services from the analysis — the synthesising agent will do this properly,
// but we need a list to fan out. Use knownServices if provided, otherwise instruct extraction.
const serviceExtractionHint = knownServices.length > 0
  ? knownServices
  : ['[extracted from story analysis below]'];

log(`Story analysis complete. Fanning out service impact assessment...`);

// ─── Phase 2: Service Impact Assessment ────────────────────────────────────

phase('Assess Service Impact');

// Parse the affected services from the analysis text.
// We ask a lightweight agent to extract just the service list so we can fan out.
const serviceListRaw = await agent(
  `From the following story analysis, extract ONLY a JSON array of the affected bounded context or service names. No explanation, just the array.

${analysis}`,
  { label: 'extract-services', phase: 'Assess Service Impact' }
);

let affectedServices = knownServices;
try {
  const match = serviceListRaw && serviceListRaw.match(/\[.*?\]/s);
  if (match) {
    affectedServices = JSON.parse(match[0]);
  }
} catch (_) {
  log('Could not parse service list from analysis — using knownServices or proceeding with synthesis.');
}

log(`Assessing impact for ${affectedServices.length} service(s) in parallel: ${affectedServices.join(', ')}`);

const serviceImpacts = await parallel(
  affectedServices.map(service => () =>
    agent(
      `You are acting as the service-impact-assessor agent.

**Service to assess:** ${service}

**User story:**
${story}

**Story analysis (for context — do not repeat it, use it to understand this service's role):**
${analysis}

Produce the full layered implementation plan (L2 → L3 → L4) for ${service}'s contribution to this story. Follow your system prompt output format exactly.

Flag [CRITICAL: BREAKING], [CRITICAL: DOWNTIME], and [BLOCKS: <service>] where applicable.`,
      { label: `impact:${service}`, phase: 'Assess Service Impact', agentType: 'service-impact-assessor' }
    )
  )
);

// ─── Phase 3: Cross-Cutting Analysis ───────────────────────────────────────

phase('Cross-Cutting Analysis');

// Run cross-cutting agents only where the story-analyst flagged them.
const crossCuttingPromises = [];

if (analysis.toLowerCase().includes('api contract: yes') || analysis.toLowerCase().includes('api contract change')) {
  crossCuttingPromises.push(() =>
    agent(
      `You are acting as the api-contract-reviewer agent.

Review the API contract changes implied by this user story and the service impact assessments below.

**Story:** ${story}

**Service impacts:**
${serviceImpacts.filter(Boolean).map((imp, i) => `### ${affectedServices[i]}\n${imp}`).join('\n\n')}

Focus on: breaking changes, versioning requirements, and backward compatibility. Follow your system prompt output format.`,
      { label: 'cross:api-contracts', phase: 'Cross-Cutting Analysis', agentType: 'api-contract-reviewer' }
    )
  );
}

if (analysis.toLowerCase().includes('event contract: yes') || analysis.toLowerCase().includes('event contract change')) {
  crossCuttingPromises.push(() =>
    agent(
      `You are acting as the event-flow-tracer agent.

Trace the event contract changes implied by this user story and the service impact assessments below.

**Story:** ${story}

**Service impacts:**
${serviceImpacts.filter(Boolean).map((imp, i) => `### ${affectedServices[i]}\n${imp}`).join('\n\n')}

Focus on: schema changes, new consumers, idempotency, and cross-region replication implications. Follow your system prompt output format.`,
      { label: 'cross:event-contracts', phase: 'Cross-Cutting Analysis', agentType: 'event-flow-tracer' }
    )
  );
}

if (analysis.toLowerCase().includes('security: yes') || analysis.toLowerCase().includes('auth/authz: yes')) {
  crossCuttingPromises.push(() =>
    agent(
      `You are acting as the security-threat-modeler agent.

Run a STRIDE analysis on the security and auth/authz surface introduced by this user story.

**Story:** ${story}

**Story analysis:**
${analysis}

Focus on: new trust boundaries, PII exposure, privilege escalation, and auth contract changes. Follow your system prompt output format.`,
      { label: 'cross:security', phase: 'Cross-Cutting Analysis', agentType: 'security-threat-modeler' }
    )
  );
}

const crossCuttingResults = crossCuttingPromises.length > 0
  ? await parallel(crossCuttingPromises)
  : [];

if (crossCuttingPromises.length === 0) {
  log('No cross-cutting concerns flagged — skipping cross-cutting analysis.');
}

// ─── Phase 4: Assemble Plan ─────────────────────────────────────────────────

phase('Assemble Plan');
log('Assembling full layered implementation plan...');

const plan = await agent(
  `You are the architect orchestrator. Assemble a complete, layered implementation plan from the following inputs.

## User Story
${story}

## Story Analysis
${analysis}

## Per-Service Impact Assessments
${serviceImpacts.filter(Boolean).map((imp, i) => `### ${affectedServices[i]}\n${imp}`).join('\n\n')}

${crossCuttingResults.filter(Boolean).length > 0 ? `## Cross-Cutting Analysis\n${crossCuttingResults.filter(Boolean).join('\n\n')}` : ''}

Produce the final implementation plan in this structure:

---

# Implementation Plan: <story title>

## Summary
- **Complexity:** ...
- **Services affected:** ...
- **Breaking changes:** yes/no — <list if yes>
- **Data migration required:** yes/no
- **Estimated total effort:** ...

## Acceptance Criteria Coverage
| Criterion | Implemented by | Service(s) |
|-----------|---------------|------------|

## L1 — Story Breakdown
<What the story delivers end-to-end in one paragraph>

## L2 — Service-Level Plan
<One paragraph per service: what it does differently after this story>

## L3 — Component-Level Changes
<Per service: which components change>

## L4 — Ordered Task List (cross-service)
Ordered by implementation dependency — tasks that block others come first.

| # | Service | Task | Effort | Blocks | Notes |
|---|---------|------|--------|--------|-------|

## Cross-Cutting Concerns
<API contract changes, event schema changes, security findings — consolidated>

## Open Questions / Risks
<Anything flagged [AMBIGUOUS] or [CRITICAL] that needs resolution before implementation>

---

Be decisive and specific. This plan is handed to engineering teams to begin implementation.`,
  { label: 'assemble-plan', phase: 'Assemble Plan' }
);

// ─── Phase 5: Export ───────────────────────────────────────────────────────

phase('Export');

const outputPath = await agent(
  `Write the following implementation plan to a markdown file under the \`docs/\` directory in the current workspace.

Rules:
- Derive a kebab-case filename from the story title (e.g. "customer-crud" → \`docs/implementation-plan-customer-crud.md\`). If no clear title is extractable, use \`docs/implementation-plan.md\`.
- Create the file using the Write tool. Do not create any other files.
- Return ONLY the relative file path you wrote (e.g. \`docs/implementation-plan-customer-crud.md\`). No explanation.

Plan content to write:
${plan}`,
  { label: 'export-markdown', phase: 'Export' }
);

log('Story implementation plan complete. Output: ' + outputPath);
return { analysis, serviceImpacts, crossCuttingResults, plan, outputPath };
