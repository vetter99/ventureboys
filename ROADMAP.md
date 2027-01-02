# Roadmap and Validation

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** not yet adopted · **[FUTURE]** out of scope for v1. Decision IDs (D#) refer to REVIEW.md.

## Phase 0: Specification and review (current)

Founder decisions are recorded in VISION.md and REVIEW.md (D1–D31). **Development starts only after explicit founder approval of the reviewed spec.**

## Phase 1: Solo working tool (build after approval)

A local, persistent web app (Angular + Node + SQLite) on the founder's Mac with **one real local agent** (`qwen3:14b` via Ollama, Brave web search, limited page reading). It delivers:
- Setup: founder profile, charter, 10,000 CR (500 CR founding allowance), 1,000 SH, start path (discovery or own idea).
- Agent discovery or validation runs that produce cited, self-reviewed `CREATE_VENTURE` proposals.
- Full governance panel. Sponsor & open, vote, reject with feedback. Exact resolution, CR reserved exactly once.
- Execution runs inside the CR reservation: findings, artifacts, human tasks and questions.
- Task evidence → self-verification → the agent proposes continue, pivot or stop. (Share rewards for tasks were removed in D68.)
- "Since your last visit" briefing, pause/resume, cancel and retry runs, environment health checks.
- Treasury & shares, charter amendments by constitutional vote, achievements, start over.

**[CONFIRMED D29] Phase 1 is split: UI and rules first, model second.** Each step leaves a runnable app.

**Phase 1a: the app without AI (prove the loop and the feel).**
- All screens, the visual direction, governance and ledgers, human tasks and questions, ventures, treasury, achievements, start over.
- The founder fills the agent's role by hand: **writing proposals, human tasks, questions and findings directly**.
- **[RECOMMENDATION] "Wizard of Oz" test:** paste output from Claude, ChatGPT or a local model into proposals by hand. That tests whether AI-drafted proposals are worth reviewing before any integration exists.
- **Angular only (D31):** no server, no Ollama, no Brave, no agent runtime. Data lives in the browser (IndexedDB). Rules live in the framework-free domain package. The agent status and run-log areas show as "not connected yet".
- **Checkpoint:** use it for a few days. Does the structure (proposals, votes, human tasks, ledgers) help you make progress, or does it feel like ceremony? Adjust before 1b.

**Phase 1b: the local agent.** Built 2026-12-30 (D34, D35).
1. Node server + SQLite. Move the domain package server-side (Phase 1a data isn't migrated).
2. Agent runtime (`ModelProvider` + loop), the hardened fetcher, Brave search, CR metering, caps, pause, cancel and retry.
3. Discovery and validation runs that produce proposals.
4. Execution runs that produce findings, artifacts, human tasks and questions.
5. "Since your last visit" briefing and environment health checks.

## Phase 2: Founder use and review

The founder uses it on a **real** opportunity for 1–2 weeks, then reviews:
- Time from setup to the first useful proposal. Are agent runs fast enough on the M1 Max?
- **Are the proposals relevant and grounded?** Are citations real and useful? How often is the agent wrong or generic?
- Does the governance panel feel meaningful or ceremonial in solo?
- Are human tasks useful (do they lead to real conversations and evidence) rather than tedious?
- Is the CR budget a meaningful control? Are the caps and prices well-tuned?
- Does the briefing contain enough to decide?
- Confusing screens, impossible states, duplicate rewards, hidden resource operations.

**Decide next:** add a stronger model or roles? Chat? Multiplayer? Simplify?

## Phase 3 MVP: hosted app for several owners (built 2027-01-01, D79–D81; not yet deployed, see DEPLOY.md)

Quick and simple, not production. Decisions made with the owner:

| Question | Decision |
|---|---|
| Where it runs | One small **Fly.io** machine: the existing Node server serves the web app and the API, with SQLite on a Fly volume (`DATA_DIR=/data`). About $5 a month. |
| Claude key | **One shared company key**, set once by the founder as a Fly secret (`ANTHROPIC_API_KEY`). It's never in the database, the repo or a browser. The "paste a key" box is hidden on the hosted app. |
| Web search | The company Brave key is a Fly secret too (`BRAVE_API_KEY`), so today's search code works unchanged. Claude's built-in web search can replace it later. |
| Spend cap | **$5 a day** for the whole company, enforced on the server. Owners can change it in Settings → Models. |
| Cheap model | **Light (Claude Haiku 5.5)** replaces Local on the hosted app; the Team Lead starts on Light (about $0.003 a run). Local is hidden when hosted. A laptop "worker node" that brings Local back is a later, optional step. |
| Getting in | **The company link is the key.** Opening `/join/<secret>` gives that browser access (a long-lived cookie). Then a **Who are you?** screen lists the owners: click your name to sign in, or choose **I'm new** to join. There are no passwords. Anyone with the link can join or act as any owner. That's accepted for now. |
| Invites | Any owner can copy the company link from Settings, and can regenerate it to shut out old copies. The secret lives in its own database table, never in the shared state that is broadcast to browsers. |
| Shares | **Equal split.** A new owner is issued the average current holding, so equal owners stay equal. It's logged in the share journal like any issue. |
| Profiles | **Each owner has their own** founder profile, filled in when they join. The team reads all of them. The idea criteria stay one shared list. |
| Votes | Unchanged: money, shares, the rules and stage changes (Start over included) go to a share-weighted vote. Everything else is any owner's call, as one CEO. |
| Data | **Start fresh** on the hosted app. Local data stays on the founder's Mac. |

Build order:
1. **Who is acting.** Every request carries a session (cookie → member id), and the server passes it as `actorId` to `execute` instead of always using the founder. The web app's "me" comes from `/api/session`, not `founder()`. The last visit is tracked per owner.
2. **Access and sign-in.** A `join_secret` table, `/join/<secret>`, a cookie check on every `/api/*` route (except health and join), `GET/POST /api/session` (pick an owner, or join as new), and a Who are you? page.
3. **Joining.** A `JoinOrganization` command adds the member, issues equalizing shares, queues their profile task and writes to the audit log. Settings gets "Invite link" (copy, regenerate) and the owner list.
4. **Per-owner profiles.** The single profile becomes profiles by member; worker prompts list every owner's profile; each owner edits their own in Settings; the idea criteria move to the organization.
5. **Hosted mode** (`HOSTED=1`): listen on `0.0.0.0`; serve `apps/web/dist`; Claude counts as connected when the env key is set; hide the key box and the Local tier; default the Team Lead to Light; disable `/api/reset`.
6. **Deploy.** A Dockerfile (build the web and server, run one process), `fly.toml` with a volume at `/data`, the secrets, and a short DEPLOY.md runbook.

Later, not in this MVP:
- removing an owner by vote;
- passwords or real sign-in;
- per-owner keys, and the laptop worker node for Local;
- notifications;
- backups beyond Fly volume snapshots.

## Phase 3: Private friend-group multiplayer

Only after the solo tool proves useful:
- hosting
- authentication and membership
- equal initial share split
- concurrent voting
- revisiting the threshold model for casual groups (G2)
- paying owners for their work: see the peer split below (replaces per-task rewards, D68)
- notifications
- a scheduled agent cadence (T2)
- reviewer separation for human tasks

No cash trading or crypto. Solo remains supported.

### [FUTURE] Peer split: paying the owners who do the most work, D68

Once there's more than one owner:
- Each month the owners divide a pool among the **other** owners. Nobody can give to themselves.
- It captures work that never shows up as a task (the idea that got picked, customer conversations, money spent on hosted workers) and is hard to game.
- It takes a few minutes of everyone's time each period.
- **Open:** what the pool is (new shares, or a separate payout share kept apart from voting weight), how big it is each month, and what happens when someone skips their split. Anything in real money needs separate legal review (GUARDRAILS).

### [FUTURE] One company key for Claude, D73
Today the Claude key lives on the one server that runs the app (`secret:` rows in SQLite, never sent to a browser), and all spend is a company cost shown to every owner. In the hosted phase the company's key is held by the hosted core, encrypted at rest. Changing the daily spend cap becomes a share-weighted decision, and an owner who pays the bill can be reimbursed through the treasury.

### [FUTURE] Join with a code, D45

One person creates the organization and goes through setup. Everyone else joins it instead of creating their own:
- The creator gets a short, simple **join code** (for example `VB-7K2Q`) or an invite link to share with friends.
- A friend opens the app, chooses **Join an organization**, enters the code, and fills in their name and founder profile. That is the whole join flow.
- Joining adds them as a member with shares. How many shares new members get is a founding-era decision (equal split, or set by vote), not automatic.
- Codes can expire and be regenerated, and the creator (or a vote) can remove a member.
- Members who join during getting started take part in the idea vote. Each owner's profile (and its idea criteria) feeds the team's ideas.
- Needs Phase 3 hosting and authentication first: today the app runs on one computer.

## Phase 4: Expanded agent capability

Optional, and can come before Phase 3:
- visible specialist roles (e.g. a Skeptic/Finance reviewer)
- agent chat
- a cloud model runtime (e.g. Claude) behind a founder-approved provider policy, with a **real-spend budget separate from CR** and no silent paid fallback
- more read-only tools

External actions (outreach, publishing, sign-ups, payments) come only per-action with human approval and after separate safety work.

### [FUTURE] In-app AI assistant ("Ask"), D42
A text prompt anywhere in the app where a founder can ask a worker to do anything for them: "research our three closest competitors", "draft the interview script", "summarize what we learned this week", "turn this into a proposal".
- **Model:** the founder's own AI provider token (e.g. a Claude or OpenAI API key, vault-stored, with its own spend limit), or the local model. Built on the `ModelProvider` interface (MODEL_HOSTING.md).
- **Guardrails (unchanged):** the assistant can answer, research and draft freely. Anything that changes authority, money, the venture's direction or the outside world still goes through the policy gate as a proposal, human task or explicit per-action approval. "Do anything" means "help with anything", not "act without approval".
- Reads the founder profiles (with their idea criteria) and startup principles, like other workers. Every conversation is logged on the record.
- Replaces the "no chat in v1" limitation (D18) when it ships.

## Phase 5: Real organizational outcomes, if validated

Multiple ventures, customer-facing releases, founder-reported real metrics (unlocking First Dollar, Break Even and similar achievements), philanthropy and hybrid missions. Any real money, equity, compensation or redeemability is a separate legal and product design, not an extension of the virtual ledger.

## Kill/adjust criteria

Don't equate generated proposals or pages with success. If agent output is generic or unreliable on the local model, narrow the scope or move to Phase 4's stronger model before adding features. If the founder stops returning after several real sessions, simplify rather than add. If a real venture shows weak demand, pivot or stop.
