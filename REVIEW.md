# Specification Review & Decision Log

**Started:** 2026-12-29 · **Status:** Review complete. **Founder approved Phase 1a development on 2026-12-29.**

This file tracks the pre-build review of the Commonwealth spec bundle: what we found, what we decided and what's still open. When a decision is made, it goes into the log below and into the spec file it affects.

**Labels used across the spec files**
- **[CONFIRMED]**: the founder has decided this explicitly.
- **[ASSUMPTION]**: a working assumption we are building on. It still needs a playtest or a decision to confirm it.
- **[RECOMMENDATION]**: the reviewer's suggestion. Not yet adopted.
- **[FUTURE]**: out of scope for the first prototype. Recorded so the design leaves room for it.

---

## 1. Overall assessment

The bundle is careful and safe, and its rules hold together. Governance math, ledger invariants, guardrails and the audit trail are specified better than in most early projects. The weak points are in **product and game design**, not engineering:

1. **The solo loop has almost no real decisions or stakes.** The founder holds 100% of shares, so every vote passes with one click. Credits are plentiful (10,000 CR against 500 CR experiments). The clock is player-controlled. There's no failure state and only one scripted scenario. Governance, which is the most fully specified system, has no gameplay effect in solo.
2. **The prototype hasn't settled whether it's a game or a tool.** Onboarding collects *real* founder skills, problems and customer access. Meanwhile the agents are *scripted* and the evidence is *synthetic*. A deterministic script can't turn free-text founder answers into proposals that feel relevant, yet ROADMAP Phase 2 measures exactly that. Missions ask the founder to "interview customers" and then self-verify placeholder text for a reward that has no effect in solo.
3. **The MVP is too big for a vertical slice.** It covers 9 screens, full quorum/timer/constitutional governance, two ledgers, a reward reserve, 7 venture stages, 5 agent roles with chat, a model-policy wizard, achievements, charter amendments, demo reset, accessibility and mobile. Most of that complexity can't be seen in solo play.

None of these are fatal. The domain core (governance, ledgers, policy gate, audit) is the right foundation whichever way the open questions are answered.

---

## 2. Findings

Severity: **High** means it shapes the first prototype. **Med** means it should be settled before building that area. **Low** is cleanup or a note.

### Product & engagement
| # | Sev | Finding | Recommendation |
|---|---|---|---|
| P1 | High | Solo voting is a confirm button. Shares, vote weight, quorum and participation rewards all have no effect with one member. | Keep the governance engine (it's needed for multiplayer and is tested with 4-member fixtures). Make solo decisions *interesting* through trade-offs, not ceremony. |
| P2 | High | No scarcity, risk or failure. 10,000 CR covers about 20 experiments, and nothing pressures the founder to choose. | Add a stakes mechanic (e.g. runway/burn, limited agent capacity, opportunities that expire). |
| P3 | High | "Agents respond to the founder profile" isn't defined for a deterministic simulator. Scripted proposals will feel generic. | Decide game vs tool (Q1.1). A real LLM drafting adapter may be needed *before* the playtest, not in Phase 4. |
| P4 | High | Free-text chat with scripted agents will feel broken, because canned replies don't match arbitrary input. | Use a real LLM for chat, or replace chat with structured "directives" in sim mode. |
| P5 | High | What the human actually does in a mission isn't defined (a real-world action, or in-game?). Self-verified placeholder evidence earns a reward with no effect. | Decide the meaning of missions (Q1.2). |
| P6 | Med | There's one scenario and no replay value. | Use seeded scenario variety, or real-world usefulness, depending on Q1.1. |
| P7 | Med | Agent roles are passive labels. Inspired by Civ advisors, they could *disagree* and force judgment calls. | Have agents give conflicting recommendations (Finance says cut, Growth says invest). |
| P8 | Low | The achievements are reasonable but won't drive engagement on their own. | Keep the small set. Low priority. |

### Governance & economy
| # | Sev | Finding | Recommendation |
|---|---|---|---|
| G1 | Med | **Quorum is redundant.** Approval needs >50% of *eligible* weight (or ≥2/3 for constitutional), which already implies ≥50% participation. Quorum only decides EXPIRED vs REJECTED at the deadline. | Keep it as a label distinction, or drop it. Document the redundancy either way. |
| G2 | Med | **Absolute-majority denominator vs a casual friend group.** Every absent friend counts as "not approve," so busy groups will stall. | [FUTURE] Revisit before multiplayer (e.g. a threshold based on participation, with a quorum floor). |
| G3 | Med | **Credit reservation timing is inconsistent.** CONSTITUTION reserves "when the proposal executes". PRODUCT reserves at approval. It's unclear when the over-budget check runs. | Check at OPEN, then re-check and reserve atomically in the resolution transaction. If funds are short at that point, the proposal is APPROVED with execution FAILED(insufficient_credits). |
| G4 | Med | **Participation rewards encourage rubber-stamp voting**, and abstentions count as explicit votes, so members can farm rewards by abstaining. They have no effect in solo. | Remove them from the MVP. Revisit for multiplayer. |
| G5 | Med | **Reward reserve soft-lock.** 100 SH runs out after about 10 large missions, and the only fix is a constitutional proposal. | Fine for a prototype. Show reserve health in the UI. [FUTURE] Add a refill policy. |
| G6 | Med | **Entrenchment.** Share-weighted rewards plus majority approval of rewards lets a majority holder reward themselves and dilute others. | [FUTURE] Before multiplayer, add conflict-of-interest rules (no votes on own reward, a different reviewer). |
| G7 | Med | **"Shares" implies equity.** Among friends who may later build a real business, the word sets expectations and carries legal risk. | Consider another term ("Stake", "Influence", "Voice"). |
| G8 | Low | Close-early on approval makes vote revision pointless for approvers. In solo, a misclick instantly approves spending. | Add a confirm step for votes that commit credits. |
| G9 | Med | The executable `requestedAction` isn't defined. It's the main extension point for both the simulator and real agents. | Define a closed set of typed actions (AllocateCredits, CreateVenture, ChangeVentureStage, PublishMission, AmendCharter, RewardException, ...). |
| G10 | Low | Too many state machines without a single list (proposal, execution, reservation, venture, mission, agent task). | Collect all of them in one state-machine appendix. |

### AI workforce & real-agent transition
| # | Sev | Finding | Recommendation |
|---|---|---|---|
| A1 | High | The model-policy wizard is overbuilt for a feature that does nothing in the MVP. It has paid/free/hybrid modes, per-role mapping, a router and a spend ceiling, and changing it needs a constitutional vote. It also conflicts with "keep onboarding concise". | Cut it to a single runtime setting, or tie it to the outcome of Q1.1. |
| A2 | High | A scripted *scenario* (research → mission → signal) encodes the story in code. Real agents won't follow that script. | The simulator should be a "scripted agent" that emits the same generic typed outputs a real agent would. No scenario logic in the domain layer. |
| A3 | Med | CR's role once agents are real isn't defined. There would be two budgets (virtual CR and real $), and CR may become meaningless. | [FUTURE] Consider CR as an abstract "effort budget" that live mode can calibrate. Not money. |
| A4 | Med | The founder's profile data will be sent to a model provider once agents are real. | Add a privacy notice when live mode is enabled. |
| A5 | Low | Five roles for one scenario is a lot. | Start with 3 visible roles (Coordinator, Research, Builder). Add the others later. |

### Architecture & scalability
| # | Sev | Finding | Recommendation |
|---|---|---|---|
| T1 | Med | Next.js isn't a good fit for in-process auto-tick or background loops (dev hot-reload, serverless-oriented). | Use turn-based time, which removes background jobs, or Vite SPA + a small Node server. |
| T2 | Med | **The clock model conflicts with multiplayer.** In solo the player advances time manually, but in a group nobody can own the clock. | Abstract the clock: manual advance (solo/sim) or a scheduled tick (multiplayer/live). |
| T3 | Med | The spec mixes "derive from journal" (event-sourcing language) with CRUD tables. | CRUD tables, plus append-only ledgers (CR, SH) and an audit log. Not full event sourcing. |
| T4 | Low | The domain core should not depend on the web framework, so it can move to hosted Postgres later. | A pure TS domain package with a storage interface. |
| T5 | Low | The local-only design is fine now, but friends' multiplayer needs hosting. | [FUTURE] Pick a deploy target when Phase 3 starts. |

### Spec hygiene
| # | Sev | Finding |
|---|---|---|
| H1 | Low | The mockups contradict the spec in several places: human role badges ("Strategy", "Treasury", "Venture Lead"), made-up progress percentages, shares per venture, vote % counted against votes cast rather than eligible weight, leaderboard/rank, 24,800 CR treasury, "AI Co-Strategist" nav. The spec already says mockups are illustrative. These should be listed explicitly so the implementer doesn't copy them. |
| H2 | Low | The mockups use photographic imagery. The asset source isn't specified. |
| H3 | Low | `README copy.md` duplicates the purpose of `README.md`. Merge them. |
| H4 | Low | BUILD_PROMPT.md says "Start implementing now", which conflicts with the current review gate. Update it at the end of the review. |

---

## 3. Question plan

| Group | Topic | Status |
|---|---|---|
| 1 | Prototype identity: game vs tool, missions, time, stakes | **Done** (D1–D4) |
| 2 | Local-model runtime: agent triggers, web access, test double, model settings | **Done** (D5–D8) |
| 2b | Web search provider, page reading, which model, autonomy per run | **Done** (D9–D12) |
| 3 | Economy & governance in a real-tool world: meaning of credits, solo rewards, what needs a proposal, terminology | **Done** (D13–D16) |
| 4 | MVP scope: agent roles, chat, ventures, optional features | **Done** (D17–D20) |
| 5 | First loop, stack, agent plumbing, visuals | **Done** (D21–D24) |
| — | Final approval of the reviewed spec | **Approved 2026-12-29** (Phase 1a) |

### Items for the founder to confirm at approval
1. ~~Test stub vs D7~~. Moot after D25: there's no test suite.
2. ✅ **Founding allowance of 500 CR.** Confirmed (D30). It solves a chicken-and-egg problem: the first discovery run needs a budget before any proposal exists.
3. ✅ **Questions carry no SH reward.** Confirmed (D30). This avoids rewarding clicks.
4. ✅ Confirmed (D30). **CR prices** (model call 1, page read 2, search 5) and **run caps** (10 tools / 20 model calls / 10 min). These are starting values to tune during build.
5. ✅ **Fastify + Drizzle** accepted for Phase 1b. Phase 1a has no server (D31).

### Still deferred (no decision needed for v1)
Multiplayer threshold model (G2), conflict of interest (G6), reserve refill (G5), hosting (T5), visible roles and chat, cloud models and real-spend budgets, real-outcome metrics, legal structure.

Deferred on purpose (not needed for the first prototype): multiplayer voting thresholds, delegation, notifications, auth, hosting, real spend controls, refill policy, leaderboards, legal structure.

---

## 4. Decision log

| ID | Date | Decision | Affects |
|---|---|---|---|
| D1 | 2026-12-29 | The first prototype is a **real tool** powered by a **local model** (Ollama on M1 Max / 32 GB). The scripted simulator story is dropped. Resolves P3, P4, P6; makes A2 moot. | VISION, AI_WORKFORCE, ARCHITECTURE, PRODUCT, GUARDRAILS, ROADMAP, BUILD_PROMPT |
| D2 | 2026-12-29 | Human missions are either real-world actions (customer conversations, forming an LLC) or on-screen decisions/input. Resolves P5. | VISION, PRODUCT, CONSTITUTION §4 |
| D3 | 2026-12-29 | No simulated clock or days. Solo decisions resolve instantly; agents run when triggered. Resolves T1, the solo half of T2. | VISION, AI_WORKFORCE, ARCHITECTURE |
| D4 | 2026-12-29 | No game-style stakes mechanic (runway/burn). Engagement comes from real usefulness. Resolves P2 (dropped). | REVIEW |

| D5 | 2026-12-29 | **Event-driven agents.** Agents run right after an approval, message or mission submission. They stop when the step is done, blocked or needs input. A "since your last visit" briefing appears when the app opens. Nothing runs when idle. | AI_WORKFORCE, ARCHITECTURE, PRODUCT |
| D6 | 2026-12-29 | **Web search from the start**, read-only. The provider and the page-reading scope are open questions (Group 2b). Adds a prompt-injection surface, see GUARDRAILS. | AI_WORKFORCE, GUARDRAILS, ARCHITECTURE |
| D7 | 2026-12-29 | **Simulator dropped entirely.** Note: governance/economy tests are pure logic and don't involve a model. Only agent tests need Ollama running, and they go in a separate, slower suite. | ARCHITECTURE, AI_WORKFORCE |
| D8 | 2026-12-29 | **One hardcoded local model.** No model-selection wizard and no per-role models. The model-policy onboarding step, charter `modelPolicy` and constitutional-vote requirement are all removed from the prototype. Resolves A1. | PRODUCT, CONSTITUTION §1, ARCHITECTURE, AI_WORKFORCE, GUARDRAILS |

| D9 | 2026-12-29 | **Brave Search API** is the search provider. The key lives in a local `.env` (gitignored). It never enters model context or the database. If the key is missing or the quota runs out, the app says so plainly and agents report a blocker. | ARCHITECTURE, GUARDRAILS |
| D10 | 2026-12-29 | **Agents may read full pages, with limits.** Read-only GET over http(s), no logins, forms or cookies, text extraction with a size cap, every URL logged and cited. Page content is untrusted data. | GUARDRAILS, AI_WORKFORCE |
| D11 | 2026-12-29 | **Hardcoded model: Qwen3 14B via Ollama** (`qwen3:14b`), defined as a single config constant. | ARCHITECTURE |
| D12 | 2026-12-29 | **Bounded runs.** Each triggered run does a capped amount of work inside the approved scope (about 10 tool calls; exact caps to be set during build), then reports. New ventures, more budget or human tasks become proposals or missions. | AI_WORKFORCE, GUARDRAILS |

| D13 | 2026-12-29 | **CR is the agent work budget.** Every agent action costs CR: model run, search, page read (exact prices set during build). An approved proposal authorizes a capped CR reservation, and agents can't act once it's used up. CR is still never money. Resolves A3; G3 handling becomes load-bearing. | CONSTITUTION §4, AI_WORKFORCE, GUARDRAILS, ARCHITECTURE |
| D14 | 2026-12-29 | **1,000 SH ledger + mission reward tiers kept. Vote-participation reward removed.** Resolves G4. | CONSTITUTION §4, PRODUCT |
| D15 | 2026-12-29 | **Full governance UI in solo.** The proposal detail shows weights, quorum, thresholds and deadline, as in the governance mockup. Deadlines are wall-clock (there's no simulated clock). Solo approval still resolves instantly. | PRODUCT, CONSTITUTION §3 |
| D16 | 2026-12-29 | **Keep the term "shares"**, with a permanent "virtual, no cash value, not equity" disclaimer. Closes G7 (risk accepted). | — |

| D17 | 2026-12-29 | **One agent, no visible roles in v1.** [ASSUMPTION, reviewer default] Before submitting any proposal, the agent runs an internal **self-review pass** (citations present, facts vs assumptions separated, budget ask justified). Visible roles are [FUTURE]. Resolves A5, P7 (deferred). | AI_WORKFORCE, PRODUCT |
| D18 | 2026-12-29 | **No chat in v1.** The founder steers through the founder profile, approve/reject **with written feedback** on proposals (fed to the agent's next run) and missions. The org channel and DMs are [FUTURE]. | PRODUCT, AI_WORKFORCE, ARCHITECTURE |
| D19 | 2026-12-29 | **One active venture at a time.** Pivot/stop happens by proposal. Past ventures are archived with their evidence. The data model supports many. | PRODUCT, CONSTITUTION §2 |
| D20 | 2026-12-29 | **Extras in v1: start-over reset and achievements.** No dedicated History screen (the audit log still exists and feeds achievements and ledgers). Desktop-first, no mobile layout. Basic accessibility (keyboard, focus, contrast) remains. | PRODUCT |

| D21 | 2026-12-29 | **First loop: discovery or own idea.** After setup the founder either (a) has the agent research the profile + web and draft 2–3 Create-venture proposals, or (b) enters their own idea, and the agent drafts a validation proposal. Either path ends with one active venture. | PRODUCT, AI_WORKFORCE |
| D22 | 2026-12-29 | **Frontend: modern Angular** (current stable, standalone components and signals). [ASSUMPTION] Backend: TypeScript on Node 22 with SQLite; the domain rules live in a framework-free TS package. | ARCHITECTURE |
| D23 | 2026-12-29 | **Own thin agent loop** on the official Ollama JS client behind an `AgentRuntime` interface. Every tool call and output goes through the policy gate and the CR meter. | ARCHITECTURE, AI_WORKFORCE |
| D24 | 2026-12-29 | **Visuals: plain and functional, closer to Helium governance than the mockups.** The mockups felt overdone and game-like ("too much like Call of Duty"). Light gamification (progress, milestones, achievements) is welcome, but the UI must read as a **real business tool, not a fake game**. No hero art or photo cards. Resolves H1, H2. | PRODUCT, VISION |

| D25 | 2026-12-29 | **No automated or unit test suites and no code-quality tooling as deliverables.** Claude may use quick checks while building to verify its own work, and runs the real app through the flows. | ARCHITECTURE, BUILD_PROMPT, ROADMAP, GUARDRAILS |
| D26 | 2026-12-29 | **New [FUTURE] side spec MODEL_HOSTING.md** covers running on a local or free model once the app is published. Its only v1 effect: the agent loop calls a `ModelProvider` interface (one `LocalOllamaProvider`). | MODEL_HOSTING, ARCHITECTURE, AI_WORKFORCE |

| D27 | 2026-12-29 | **"Missions" renamed.** Real-world actions are now **Human tasks**. On-screen judgment calls are now **Questions**, a separate entity. "Input request" is also retired. The organization's *mission* (For-profit) keeps its name. | All spec files |
| D28 | 2026-12-29 | **[FUTURE] Employees.** Founders will "hire employees": distinct agent types or roles with budgets and possibly their own models, hired by proposal. This replaces the generic "agent" framing. [RECOMMENDATION, not adopted] Label the single v1 agent as the first employee with a job title. | AI_WORKFORCE, VISION |

| D29 | 2026-12-29 | **UI before model integration.** Phase 1a: the full app with no AI, where the founder writes proposals, human tasks and questions by hand, plus a usage checkpoint. Phase 1b: the local agent. Prerequisites (Ollama model, Brave key) aren't needed until 1b. | ROADMAP, BUILD_PROMPT |
| D31 | 2026-12-29 | **Phase 1a is Angular-only.** The domain package runs in the browser, with IndexedDB persistence and no server. Phase 1b adds Node (Fastify) + SQLite (Drizzle) and moves the domain server-side. Phase 1a data isn't migrated. | ARCHITECTURE, ROADMAP, BUILD_PROMPT |
| D32 | 2026-12-29 | **The founder profile is the first human task, not a setup step.** Setup creates "Complete your founder profile" (small tier, 2 SH), already claimed by the founder, with a built-in profile form prefilled from founder defaults (Josh, VentureBoys, software engineer, sports). It's a deliberate exception to "human tasks = real-world work". Guardrails: it creates no founder-evidence finding and doesn't unlock Field Work. In Phase 1b, discovery runs only once the profile is submitted. | PRODUCT, AI_WORKFORCE, CONSTITUTION |
| D33 | 2026-12-29 | **"Command Center" renamed "Dashboard".** | PRODUCT, app |
| D34 | 2026-12-29 | **Founder skipped the Phase 1a usage checkpoint** and asked to start Phase 1b right away. Claude runs shell commands autonomously in this project (founder request). | ROADMAP |
| D35 | 2026-12-30 | **Phase 1b as built (implementation choices, simpler than planned):** the server uses plain `node:http` (no Fastify) and the built-in `node:sqlite` (no Drizzle or native modules). The only server dependency is the dev runner `tsx`. Ollama is called over its HTTP API with `fetch`, behind the `ModelProvider` interface (no client library). The state is one SQLite row written in a transaction per command, the same `execute` as Phase 1a. Page text is capped at 4,000 characters and `num_ctx` is 12,288 (the spec said ~20k characters). Measured on the founder's M1 Max on battery: a 24K context dropped generation to about 3 tokens/s; 8–12K reached about 18 tokens/s when the machine wasn't throttled. The server holds a macOS `caffeinate` lock only during runs, so idle sleep (set to 1 minute) can't cut a run off. Each model call has a 5-minute ceiling. | ARCHITECTURE |
| D36 | 2026-12-30 | **"Commonwealth" removed from the app.** The product is called VentureBoys in the UI and code. The database file is now `data/ventureboys.db`, with a one-time rename of the old file. The spec files still use the old working title. | app, README |
| D37 | 2026-12-30 | **The agent is called "Workers" in the UI** (nav, Workers page at `/workers`, status, messages). The internal code identifiers are unchanged. | PRODUCT, AI_WORKFORCE |
| D38 | 2026-12-30 | **Design overhaul around one central venture.** The Dashboard is minimal: the venture card, one next action, what else is waiting, and a one-line worker status. The **Venture** tab is the hub, with sub-tabs: Overview (the idea statement, customer, problem, why us, test plan, evidence counts, budget), Founder context (profile, interview evidence, answers to workers, vote feedback and comments), Evidence, Work (human tasks, proposals, documents) and History (versions of the idea across pivots, plus a timeline). Achievements moved to Treasury & Shares. "Venture" is the preferred term for the idea being pursued. | PRODUCT |
| D39 | 2026-12-30 | **Fewer things per page: sub-tabs everywhere.** Treasury & Shares became **Finances** (Treasury, Shares; achievements live under Shares, and `/treasury` redirects). Human tasks: Tasks, Questions. Workers: Now, Run history, Setup & limits. Settings: Founder profile, Charter, System. | PRODUCT |
| D40 | 2026-12-30 | **Founding track (reverses "no mandatory startup votes"):** after the founder profile, the founders make **four fixed founding decisions by vote** (constitutional threshold): **Mission** (for-profit / philanthropy / hybrid / experimental; no longer preset), **Where we look** (1–3 focus areas), **Idea selection criteria**, and **Validation bar** (N of M conversations confirm the problem). Each shows fixed best-practice guidance. Workers make one advice run, recommending each decision from the profile (stored as advice only; it can't decide anything). **Workers can't do venture work until all four are decided.** Completing the track queues discovery, and every later run treats the decisions as binding context. A decision can be changed later by another founding-decision vote. The "For-profit" label was removed from the top bar. | VISION, CONSTITUTION, PRODUCT, AI_WORKFORCE |
| D41 | 2026-12-30 | **Startup principles as guardrails and permanent context.** Twelve principles paraphrased from Paul Graham's essays and closely related YC advice (make something people want; notice ideas, don't brainstorm them; avoid sitcom ideas; a deep, narrow well; don't fear schleps; do things that don't scale; talk to users and count commitments, not compliments; launch early; a specific user; growth; stay default alive; be good) are in **every worker run** and in the self-review checklist. They're visible on the Founding page and in Settings → Principles. **Founding questions reviewed against them:** "Where we look" reframed as *problems and communities we know from the inside* (not industries), with sitcom and tar-pit warnings; criteria rewritten around urgency, a deep well, testing by doing things that don't scale, and growth potential; the validation bar gained **commitments**. **Every founding decision has "Your own additions"**, free-text context from the founders that all workers receive. Focus areas go up to 5. | CONSTITUTION, AI_WORKFORCE, PRODUCT |
| D42 | 2026-12-30 | **[FUTURE] In-app AI assistant ("Ask").** A text prompt where a founder asks a worker to do anything for them (research, drafting, analysis), powered by the founder's own AI provider token or the local model. Guardrails: it uses the same policy gate, so anything affecting authority, budget or the outside world still becomes a proposal, human task or explicit approval; costs come from CR (local) or a separate real-spend budget (own token); conversations are logged. See ROADMAP Phase 4. | ROADMAP, AI_WORKFORCE, MODEL_HOSTING |
| D43 | 2026-12-30 | **Idea pool and idea vote replace "Create venture" proposals.** After the founding track, workers **suggest ideas** (each with an honest check: strong, mixed or weak, plus notes and cited sources). Founders add their own ideas, which workers then check. "Generate more ideas" asks the workers for more. **An owner opens the idea vote** (freezing the candidate list and setting the winner's starting budget). Each owner **approves one or more ideas**; ideas approved by a share-weighted majority qualify, and the most-supported wins. **A tie at the top opens a pick-one runoff** (a tie in the runoff goes to the earliest-added idea). The winner becomes the venture automatically, inheriting the validation bar as its success and stop criteria, and workers start. Workers can no longer draft Create-venture proposals. Stopping a venture returns you to the pool. Note: the local model's checks run optimistic, so treat them as input, not a verdict. | PRODUCT, CONSTITUTION, AI_WORKFORCE |
| D44 | 2026-12-30 | **The app is for a simple, solid side business, not a high-growth startup.** The startup principles became **side business principles**: steady profit from a few paying customers; delivered with technology and run entirely online (no in-person work by the owners); fits a few hours a week around day jobs; get paid early; start with a service and productize later; spend little. The relevant Paul Graham and Mom Test advice stays; growth-focused advice was dropped. Default idea criteria, founding-track guidance and every worker instruction now favor online, low-cost, quickly-paying ideas (examples: redoing websites for local businesses, software that helps identify talent). Human tasks must be doable online (video call, email, message). Founding decisions already voted on are unchanged. | VISION, AI_WORKFORCE, GUARDRAILS |
| D45 | 2026-12-30 | **[FUTURE] Join with a code.** One person creates the organization; the others join with a short join code or invite link, then enter their name and founder profile. The share allocation for new members is decided by the owners (equal split or by vote), not automatic. Codes expire and can be regenerated; members can be removed. Depends on Phase 3 hosting and authentication. See ROADMAP Phase 3. | ROADMAP, PRODUCT |
| D46 | 2026-12-30 | **No free shares from self-made tasks.** Human tasks owners create for themselves carry **no share reward**. Rewarded tasks come only from worker requests (small, medium or large, tied to venture work) or from a **Rewarded task** proposal the owners approve (formerly "Reward exception"). **With more than one owner, nobody verifies their own task**; another owner must. Solo self-verification stays allowed and labeled, since it changes no voting weight. The founder profile is onboarding and exempt. The reward reserve cap remains the outer limit. [FUTURE] A per-person cap (for example no one earns more than a third of the reserve). | CONSTITUTION, PRODUCT, GUARDRAILS |
| D47 | 2026-12-30 | **New getting-started order: ideas first, founding decisions after the vote.** Setup now ends with the founder profile (replacing "How do you want to start?"; no separate profile task). After setup you land on gathering ideas: ask the workers for ideas or add your own (nothing starts automatically). Then the idea vote picks the venture. Then the four founding decisions are made for that venture, with worker advice queued automatically when the venture is chosen. Venture work (and the rest of the app) opens once all four are decided; the venture inherits the validation bar as its success and stop criteria at that point. Before the founding decisions exist, workers judge ideas by the side business principles and the default criteria. Supersedes the D40 order. | PRODUCT, AI_WORKFORCE |
| D48 | 2026-12-30 | **Withdraw reasons teach the workers.** Withdrawing an idea asks why. The reason is required for worker ideas and optional for your own. The last 10 withdrawn ideas and their reasons go into every worker run while no venture is active, so "Ask workers for more ideas" avoids those ideas and the problems behind them. | PRODUCT, AI_WORKFORCE |
| D49 | 2026-12-30 | **Direction before ideas.** Mission, Where we look and Idea selection criteria are open together right after setup, and workers advise on them first. Ideas, the idea vote and worker idea searches unlock once those three are decided, so ideas fit the direction. The Validation bar is set after the idea vote, for the chosen venture. Venture work starts when all four are decided. Supersedes the order in D47. | PRODUCT, GOVERNANCE |
| D50 | 2026-12-30 | **Proof goal per venture replaces the validation bar.** The validation bar left the founding track, which is now three decisions; the venture opens right after the idea vote. Each venture has a proof goal (default: talk to 10 potential customers, 5 confirm the problem, 2 commit by paying a deposit, pre-ordering or trying a done-by-hand version). Owners log each conversation on the venture page, and a live tally tracks it against the goal. Workers suggest a goal for the specific idea; changing it is an ordinary vote, with a warning when it lowers the bar after results are in. A move from Discovery/Validation to Build or Pilot is refused until the goal is met, for owners and workers alike. When it is met (or all conversations are done without meeting it), the venture page offers build / keep testing / stop (or pivot). Saved data is upgraded: a decided validation bar becomes the active venture’s goal. Supersedes the validation-bar part of D49. | PRODUCT, GOVERNANCE, AI_WORKFORCE |
| D51 | 2026-12-31 | **Votes are for decisions, not tasks.** Discovery and Validation merged into one stage, Testing (both meant "proving demand" once ventures had a proof goal), so the remaining stage votes are real decisions: build, pivot, pause, stop. Workers may draft only budget and stage-change proposals; record-only proposals are refused ("use a human task or a question"), as is a stage change that changes nothing. Worker instructions say that while testing, the next step is almost always a customer-conversation task. A draft that still fails self-review after its one revision per run is held back instead of shown to the owners. Saved data is upgraded: ventures in Discovery/Validation become Testing, and open votes that only moved between those two stages are cancelled with a note. | PRODUCT, GOVERNANCE, AI_WORKFORCE |
| D30 | 2026-12-29 | **Confirmed:** 500 CR founding allowance; Questions carry no SH reward; starting CR prices (model 1 / page 2 / search 5) and run caps (10 tools / 20 model calls / 10 min), all tunable. | CONSTITUTION, AI_WORKFORCE |

**Adopted defaults (reviewer recommendations, not asked; override any time):**
- G3: check CR availability when a proposal OPENs, then re-check and reserve atomically in the resolution transaction. If funds are short at resolution, the proposal is APPROVED with execution FAILED(`insufficient_credits`).
- G1: keep quorum. Its only effect is labelling the deadline outcome EXPIRED vs REJECTED. Document that it's redundant under the eligible-weight denominator.
- G8: votes that commit CR show a confirmation step.
- G9: proposals carry one of a closed set of typed actions (see CONSTITUTION §2).

**Spec rewrite:** done 2026-12-29. Every spec file now reflects D1–D24. README.md has absorbed `README copy.md`. The copy is untracked and was left in place; delete it when convenient.
