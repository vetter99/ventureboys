# Build Prompt — Commonwealth Solo MVP

> **Status: APPROVED for Phase 1a (2026-12-29).** Phase 1b starts only after the founder's Phase 1a checkpoint.

---

You are the senior full-stack engineer and product designer implementing **Commonwealth** (working title): a platform where humans govern an AI workforce toward real organizational goals. Build the first **private, local, single-founder working tool**: real governance and a virtual economy, plus **one real AI agent running on a local model** that researches the web and drafts proposals and human tasks for the founder to decide on.

## Read first, in this order
1. REVIEW.md: decision log D1–D31 and adopted defaults. **Where this conflicts with older text elsewhere, the decision log wins.**
2. VISION.md: founder decisions and product rationale.
3. CONSTITUTION.md: governance, typed proposal actions, CR (agent work budget) and SH rules.
4. PRODUCT.md: screens, happy path, achievements, acceptance criteria, visual direction.
5. AI_WORKFORCE.md: the agent, triggers, bounded runs, tools, typed outputs, discovery policy.
6. GUARDRAILS.md: the policy matrix, web-access/SSRF rules, abuse tests.
7. ARCHITECTURE.md: stack, layers, the AgentRuntime interface, data model, testing.
8. ROADMAP.md: scope and build order.

The mockups in `mockups/` are layout references only. PRODUCT.md lists what **not** to copy. The visual target is plain, functional and closer to Helium governance: a real business tool with light gamification, not a game.

Label any further assumptions in the handoff rather than asking about every small detail. Ask only about genuinely blocking ambiguities.

## Non-negotiable scope
- Solo founder. Multiplayer-ready data boundaries, no multiplayer infrastructure.
- Angular frontend and a framework-free TypeScript domain package. **Phase 1a: browser-only with IndexedDB, no server.** Phase 1b: add a Node (Fastify) server with SQLite (Drizzle migrations) and move the domain there.
- One agent: hardcoded `qwen3:14b` via local Ollama, thin hand-written loop, event-driven bounded runs, internal self-review before proposals. No model wizard, no roles, no chat, no simulator.
- Tools: Brave Search (key in `.env`, never in model context) and a hardened read-only page fetcher (GET only, SSRF protection, size and time limits). No other capabilities.
- Every agent action costs CR from a human-authorized reservation. 10,000 CR at setup, with a 500 CR founding allowance.
- 1,000 SH to the founder. Share-weighted governance with exact integer thresholds, snapshots, quorum, wall-clock deadlines, early close and the full governance panel in solo. Typed proposal actions. No vote-participation rewards.
- Human tasks (real-world actions: tiered SH, evidence, self-verified flag, issued once) and Questions (on-screen judgment calls, no reward). Never use the retired term "missions".
- All authority flows through the server policy gate. Agent output, page content and founder text are untrusted.
- Persistent, idempotent, audited. Everything shown derives from stored state.

## Definition of done
- With Ollama running and a Brave key configured, the founder can complete the PRODUCT.md happy path on a real opportunity.
- Votes, CR and rewards apply exactly once, survive restart and stay consistent across screens. Agent runs are capped, metered, pausable, cancellable and retryable, with every query and URL visible.
- Missing Ollama, model or key produces clear blocked states. Governance, human tasks and ledgers still work.
- Domain invariants, fetcher protections and runtime caps were verified while building, by exercising the app or with quick checks. No permanent test suite or code-quality tooling is required (D25).
- A README with prerequisites, one-command start, reset and known limitations. A concise handoff listing assumptions, what was verified and how, and limitations.

Work incrementally in the ROADMAP.md build order: **Phase 1a (complete app, no AI, founder enters agent content by hand) first, stop for the founder's checkpoint, then Phase 1b (local agent).** Keep each step runnable and leave future features out.
