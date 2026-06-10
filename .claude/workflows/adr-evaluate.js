export const meta = {
  name: 'adr-evaluate',
  description: 'Research N architectural options independently then synthesise a draft ADR with a clear decision and consequences',
  whenToUse: 'When evaluating competing technologies or patterns for an architectural decision record (ADR)',
  phases: [
    { title: 'Research Options', detail: 'One adr-researcher agent per option runs in parallel' },
    { title: 'Write ADR', detail: 'Orchestrator synthesises findings into a complete ADR document' },
    { title: 'Export', detail: 'Write ADR to docs/adr/ as a markdown file' },
  ],
};

// args: { decision: string, options: string[], dimensions?: string[], context?: string }
// e.g. args: {
//   decision: "Active/active cross-region data replication for relational workloads",
//   options: ["Aurora Global Database", "MSK Replicator + CDC", "CockroachDB"],
//   context: "We need RPO < 1min and RTO < 5min for the learning-insights-service aurora cluster"
// }

const parsedArgs = typeof args === 'string' ? JSON.parse(args) : (args ?? {});
const decision = parsedArgs.decision ?? 'Architectural option evaluation';
const options = parsedArgs.options ?? [];
const dimensions = parsedArgs.dimensions ?? ['RPO/RTO', 'Cost', 'Operational Burden', 'Failover Mechanism', 'Consistency Model', 'Vendor Lock-in', 'Maturity'];
const context = parsedArgs.context ?? '';

if (options.length === 0) {
  log('WARNING: No options provided in args.options — provide at least 2 options to evaluate.');
}

phase('Research Options');
log(`Evaluating ${options.length} options in parallel: ${options.join(', ')}`);

const research = await parallel(
  options.map(option => () =>
    agent(
      `You are acting as the adr-researcher agent.\n\n**Decision context:** ${decision}\n${context ? `**Background:** ${context}\n` : ''}**Option to evaluate:** ${option}\n**Dimensions:** ${dimensions.join(', ')}\n\nResearch this option thoroughly and return the scored evaluation table. Follow the output format in your system prompt exactly.\n\nReturn a concise summary (max 400 words). Flag any showstopper with [CRITICAL].`,
      { label: `research:${option}`, phase: 'Research Options', agentType: 'adr-researcher' }
    )
  )
);

phase('Write ADR');
log('Writing ADR from research findings...');

const adr = await agent(
  `You are the architect orchestrator writing an Architecture Decision Record.

**Decision:** ${decision}
${context ? `**Context:** ${context}` : ''}

Below are independent research reports for each option:

${research.filter(Boolean).map((r, i) => `## Option: ${options[i]}\n${r}`).join('\n\n---\n\n')}

Write a complete ADR in this format:

# ADR-NNNN: ${decision}

## Status
Proposed

## Context
<2-3 paragraphs: the problem, constraints, and what makes this decision hard>

## Decision
<state the chosen option and the core rationale — be decisive>

## Consequences
### Positive
- ...
### Negative / Risks
- ...
### Neutral
- ...

## Alternatives Considered
<for each rejected option: one paragraph on why it was ruled out>

## Open Questions
<anything that needs validation before implementation>

Be decisive. If the research reveals a clear winner, say so. If it is genuinely a toss-up on one dimension, say which dimension is the tiebreaker and why.`,
  { label: 'write-adr', phase: 'Write ADR' }
);

// ─── Phase 3: Export ───────────────────────────────────────────────────────

phase('Export');

const outputPath = await agent(
  `Write the following ADR to a markdown file under \`docs/adr/\` in the current workspace.

Rules:
- Use filename format \`docs/adr/NNNN-<decision-slug>.md\` where NNNN is the next available zero-padded number (check existing files in docs/adr/ first; use 0001 if the directory is empty or absent).
- Derive the slug from the decision title in kebab-case.
- Create the file using the Write tool. Do not create any other files.
- Return ONLY the relative file path you wrote (e.g. \`docs/adr/0001-active-active-replication.md\`). No explanation.

ADR content to write:
${adr}`,
  { label: 'export-markdown', phase: 'Export' }
);

log('ADR evaluation complete. Output: ' + outputPath);
return { research, adr, outputPath };
