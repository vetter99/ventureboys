# Architecture — Local Solo Prototype

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** not yet adopted · **[FUTURE]** out of scope for v1. Decision IDs (D#) refer to REVIEW.md.

## Approach

A **modular monolith** running locally on the founder's Mac:
- an Angular frontend
- a TypeScript Node server
- a framework-free domain package
- SQLite
- a thin agent loop talking to local Ollama and the Brave Search API

No distributed services, no cloud deployment, no auth infrastructure, no finance systems. Keep IDs and organization boundaries multiplayer-ready.

## Stack

**[CONFIRMED D35] Phase 1b as built:**
- `apps/server`: `node:http` on 127.0.0.1:4310 (rejects cross-site requests and agent-only commands from the browser) plus `node:sqlite` (`data/commonwealth.db`) plus a single worker that runs one agent run at a time.
- Agent code is in `apps/server/src/agent`: `model.ts` (ModelProvider, LocalOllamaProvider), `fetcher.ts` (hardened reader with SSRF blocking and the pinned IP), `search.ts` (Brave, with the email/phone query filter), `prompts.ts` (system prompt, context, tool schemas) and `runtime.ts` (bounded loop with the CR meter, caps, self-review, pause/cancel at step boundaries).
- The browser talks to `/api/*` through the Angular dev proxy, with live updates over SSE (`/api/events`).
- `npm start` at the repo root runs both. The table below is the original plan, kept for reference.

**Phase 1a as built [ASSUMPTION, implementation choice]:** the domain package is a pure state-transition function, `execute(state, command, context) → newState`. It works on a copy and throws a `DomainError` with a stable code if any rule fails, so a command is all-or-nothing. The browser stores the whole organization state as one IndexedDB record per command. In Phase 1b, the same `execute` can run on the server against SQLite (load → execute → save in one transaction), or be split into repositories if the data outgrows that.

**[CONFIRMED D31] Phase 1a has no server.** It's the Angular app plus `packages/domain` running in the browser, with data in **IndexedDB** behind the same repository interfaces. Transactions are IndexedDB transactions. Start over clears the database. **Phase 1b** adds the Node server and SQLite below, and the domain package moves server-side unchanged. Phase 1a data doesn't need to migrate (re-enter it or start over). The table below describes the Phase 1b target.

| Layer | Choice |
|---|---|
| Frontend | **[CONFIRMED D22]** Modern Angular (current stable): standalone components, signals, Angular CDK for accessibility primitives, plain SCSS with a small set of design tokens. **[ASSUMPTION]** No heavy UI kit, consistent with "plain and functional" (D24). |
| Server | **[ASSUMPTION]** Node 22 (installed) + TypeScript + Fastify. JSON REST for commands and queries, **Server-Sent Events** for live agent progress and state changes. |
| Domain | **[ASSUMPTION]** `packages/domain`: pure TypeScript with no framework or database imports. It holds all rules: governance math, ledgers, state machines, the policy gate. It talks to storage through repository interfaces, so it can later move to hosted Postgres for multiplayer (T4). |
| Persistence | **[ASSUMPTION]** SQLite via `better-sqlite3` (synchronous, real transactions), Drizzle ORM for schema and migrations. Database file at `./data/commonwealth.db` (gitignored). |
| Validation | **[ASSUMPTION]** Zod schemas in `packages/shared`, used by the server for input validation, by the agent runtime for model output validation (converted to JSON Schema for Ollama's `format`), and by the frontend for types. |
| Agent | **[CONFIRMED D23]** Own thin loop. **[ASSUMPTION]** The loop calls a `ModelProvider` interface whose only v1 implementation wraps the official `ollama` JS client (see MODEL_HOSTING.md). **[CONFIRMED D11]** Model `qwen3:14b`, one constant. **[CONFIRMED D9]** Brave Search API over HTTPS. Page fetching through a hardened fetcher (GUARDRAILS.md). |
| Repo layout | **[ASSUMPTION]** npm workspaces: `apps/web` (Angular), `apps/server`, `packages/domain`, `packages/shared`. A single `npm run dev` starts both apps. |

Why not Next.js (the spec's original suggestion): long in-process agent runs and SSE fit a plain Node server better, and the founder chose Angular.

## Layers and flow

```
Angular UI ──REST commands/queries──▶ Server routes ──▶ Domain services ──▶ Repositories ──▶ SQLite (transactions)
     ▲                                     │                    ▲
     └──────────── SSE events ◀────────────┤                    │ typed outputs (validated by policy gate)
                                           ▼                    │
                                   Agent run queue ──▶ AgentRuntime (Ollama loop) ──▶ tools: web_search, read_page
                                                                       │                   (CR meter + caps + outbound log)
```

- UI commands and agent outputs both enter the **domain layer**, which owns every invariant and transaction.
- The agent runtime receives a **read-only context** and returns **typed outputs**. It holds no database handle and can't call domain commands directly.
- **Event-driven (D5):** domain events (proposal approved, human task verified, setup completed, "Next step" clicked, reject with feedback) enqueue an `AgentRun`. A single in-process worker processes the queue in FIFO order (one run at a time). Nothing runs when the queue is empty.
- **No vote deadlines (D67):** votes close only when decided or cancelled. The interval (and a check on startup) still expires credit reservations. Wall-clock time only (D3).

## AgentRuntime interface

```ts
interface AgentRuntime {
  run(input: AgentRunInput, tools: MeteredTools, signal: AbortSignal): AsyncIterable<AgentEvent>;
}
// AgentRunInput: purpose, charter summary, founder profile, active venture + findings, open human tasks,
//                relevant proposal + feedback, reservation remaining, caps.
// AgentEvent: step_started | tool_call | tool_result | output(TypedOutput) | finish(outcome, summary) | error
// TypedOutput: draft_proposal | request_human_task | record_finding | create_artifact | report_blocker
```

- `MeteredTools` wraps `web_search`/`read_page` and model calls. Each call **checks the caps and the CR remaining first**, then writes a CR journal entry and an outbound-request log entry with a per-step idempotency key.
- The v1 runtime uses `LocalOllamaProvider` behind the `ModelProvider` interface. **[FUTURE]** Hosted, free-tier, remote-worker or cloud providers plug in at that interface (MODEL_HOSTING.md).
- **[CONFIRMED D7]** There is no simulator.

## Data model (logical)

| Entity | Fields |
|---|---|
| Organization | id, name, mission, activeCharterVersionId, agentPaused, createdAt |
| Member | id, organizationId, displayName, founderFlag, status |
| FounderProfile | organizationId, skills, experience, problems, customerAccess, assets, interests, constraints, updatedAt |
| CharterVersion | id, organizationId, version, governanceRules, agentLimits (caps, CR prices, daily search cap), rewardTiers, rewardReserveCap, effectiveAt, sourceProposalId |
| Proposal | id, organizationId, source (human/agent), authorRef, sponsorId, category, title, summary, rationale, action (typed JSON, schema-validated), requestedCredits, citations, risks, successCriteria, stopCriteria, selfReviewNotes, status, executionStatus, executionError, openedAt, resolvedAt, deadline, idempotencyKey |
| ProposalComment | id, proposalId, memberId, body, createdAt |
| VoteSnapshot | proposalId, memberId, weightUnits, eligibleTotalUnits, rulesVersion |
| Vote | proposalId, memberId, choice, feedback, castAt, revisedAt. Unique on (proposal, member) |
| CreditReservation | id, organizationId, scope (operations/venture), ventureId, proposalId, allowedUse, amount, consumed, state, expiresAt |
| CreditJournal | id, organizationId, type (issue/reserve/consume/release), amount, reservationId, runId, stepId, reason, actorType, idempotencyKey (unique), createdAt |
| ShareJournal | id, organizationId, memberId, unitsDelta, sourceType, sourceId, reason, reviewerId, idempotencyKey (unique), issuedAt |
| RewardReserve | organizationId, capUnits, reservedUnits, issuedUnits |
| Venture | id, organizationId, name, customer, problem, hypothesis, founderFit, validationPlan, successCriteria, stopCriteria, stage, createdByProposalId, archivedAt |
| Finding | id, ventureId, runId/humanTaskId/questionId, label (web_sourced/founder_evidence/hypothesis), statement, sourceUrl, excerpt, createdAt |
| Artifact | id, ventureId, runId, type, title, content (markdown), createdAt |
| HumanTask | id, organizationId, ventureId, runId, title, instructions, evidenceRequirements, rewardTier, rewardUnits, state (open/claimed/submitted/verified/rejected/cancelled), assigneeId, evidence, reviewerId, selfVerified, verifiedAt, idempotencyKey |
| Question | id, organizationId, ventureId, runId, prompt, options (optional), answer, answeredBy, answeredAt, state (open/answered/dismissed) |
| AgentRun | id, organizationId, trigger, triggerRef, purpose, reservationId, state (queued/running/completed/blocked/failed/interrupted/cancelled), outcome, summary, startedAt, endedAt, retryOf |
| AgentStep | id, runId, seq, kind (model/search/read_page/output), input (query/URL/prompt hash), resultSummary, creditCost, status, idempotencyKey |
| OutboundRequest | id, runId, stepId, kind (search/fetch), target (query or URL), resolvedIp, status, bytes, createdAt |
| AuditEvent | id, organizationId, actorType, actorId, eventType, subjectType, subjectId, payload, occurredAt, idempotencyKey |
| AchievementUnlock | organizationId, memberId, achievementKey, eventId, unlockedAt. Unique on (organization, member, key) |
| AppState | lastVisitAt (for the "since your last visit" briefing) |

Persistence approach: normal CRUD tables, plus **append-only CR and share journals** and an append-only audit log. This is not full event sourcing (T3). Balances derive from the journals inside transactions. Cached read models never authorize commands. CR is an integer. SH is in integer tenths. Threshold checks use exact integer comparisons against the snapshot.

## Domain commands (illustrative)

CompleteSetup, UpdateFounderProfile, CreateProposal, SponsorAndOpenProposal, DismissDraft, CastVote, ResolveProposal, ExpireProposals, ExecuteApprovedProposal, CancelProposal, CommentOnProposal, PublishHumanTask, ClaimHumanTask, SubmitEvidence, AnswerQuestion, VerifyHumanTask, RejectHumanTask, RequestNextStep, EnqueueRun, PersistAgentOutput, CancelRun, RetryRun, PauseAgent, ResumeAgent, StartOver.

Each command validates actor, organization, state and policy, runs in one transaction, writes audit and journal entries, and returns a stable reason code with a friendly message on failure.

## Configuration and setup

- `.env` (gitignored, with a committed `.env.example`): `BRAVE_API_KEY`, `OLLAMA_HOST` (default `http://127.0.0.1:11434`), optional daily search cap.
- Prerequisites: Node 22, Ollama running, `ollama pull qwen3:14b`.
- `npm install && npm run dev`, `npm run db:migrate`. Start over is in the UI, and there's a `npm run db:reset` script.

## Verification (not a test suite)

**[CONFIRMED D25]** Automated tests, unit tests and code-quality tooling are **not deliverables** of the prototype. There are no coverage targets, no CI and no test suites to maintain.

Claude may still write **throwaway or lightweight checks while building** when they're the fastest way to confirm something works, and may keep them if they're useful. The checks worth doing:
- governance math, including a 4-member scenario
- reservation timing and no double-spend
- one reward per human task
- the fetcher refusing `localhost` and private IPs
- runs stopping at their caps

Primary verification is running the real app through the PRODUCT.md happy path and alternative flows, and reporting honestly what was and wasn't checked.

## Evolution **[FUTURE]**

Multiplayer: hosted database (Postgres), authentication, membership and invitations, a **scheduled** agent/briefing cadence instead of "since your last visit" (T2), notifications, concurrent voting tests. Cloud models: another `AgentRuntime`, with a real-spend budget separate from CR. A local process isn't production-grade continuity. Nothing runs while the app is closed.
