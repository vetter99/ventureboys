# AI Workforce — Operating Model (v1: one local agent)

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** not yet adopted · **[FUTURE]** out of scope for v1. Decision IDs (D#) refer to REVIEW.md.

## Humans govern; the agent executes

**[CONFIRMED]** Humans are the players and decision-makers. The AI is the workforce: it holds no shares, never votes, cannot authorize spending and cannot change policy. Everything it produces is a *candidate* output that the policy gate validates and a human decides on.

**[CONFIRMED D1, D17]** v1 has **one agent** (UI name: "Agent"), not a team of roles. It runs on a real local model and does real work. There is no scripted scenario and no synthetic evidence.

**[ASSUMPTION D17]** Before submitting any proposal, the agent runs an internal **self-review pass**. This is a second model call that checks the draft:
- every factual claim has a citation (a URL or task evidence) or is labeled an assumption;
- facts are kept separate from hypotheses;
- the CR request is justified by the planned steps;
- stop/pivot criteria are present.

If the check fails, the agent revises the draft once. If it still fails, the agent submits it with the review notes attached so the human can see them.

**[FUTURE]** Visible specialist roles (e.g. a Skeptic/Finance reviewer that openly disagrees), organization chat and direct agent conversations (D18).

**[CONFIRMED D41] Startup principles.** Every run's system prompt includes the twelve principles in `STARTUP_PRINCIPLES` (packages/domain catalog), paraphrased from Paul Graham's essays and related YC advice. The self-review checks drafts against them: a specific user, a deep narrow well, no sitcom or tar-pit ideas, and validation by talking to users and doing things that don't scale. The founders' decisions, including their own additions, are binding context in every run.

**[CONFIRMED D72] The team belongs to the company.** Workers have no boss among the owners: any owner can hire, edit or let go of any worker, with one limit for the whole team (`MAX_TEAM_SIZE`, the Team Lead not counted). A worker's *focus* is set by the owners and never overrides the kickoff plan (D71). Every instruction reaches the team through the Team Lead; an owner's "give this to Jordan" becomes a request to the lead. The lead sees every owner's recent requests and the open and decided discussions. With more than one owner, a request that contradicts the plan, an owner decision or another owner's request is not handed out: the lead raises it with all owners as a share-weighted poll in Discussion, and picks the work back up once they decide.

**[FUTURE D42]** An in-app "Ask" assistant (founder's own AI token or the local model). See ROADMAP Phase 4.

## Model and runtime

| Item | Decision |
|---|---|
| Model | **[CONFIRMED D11]** `qwen3:14b` via local Ollama, hardcoded as one config constant. No wizard, no per-role models, no cloud fallback (D8). |
| Host | **[CONFIRMED]** Founder's Mac (M1 Max, 32 GB). Ollama 0.18 already installed and running. The model must be pulled once (`ollama pull qwen3:14b`, ~9 GB). |
| Context | **[ASSUMPTION]** Set `num_ctx` explicitly (~16–32k) because Ollama's default is small. Tune during build. |
| Output | **[CONFIRMED D23]** Tool calling + JSON-schema-constrained outputs, validated server-side with the same schemas. A malformed output counts as a failed step, never a partial effect. |
| Concurrency | **[ASSUMPTION]** One agent run at a time (a persisted FIFO queue). A local model handles parallel requests poorly. |
| Health | The app checks at startup and before each run that Ollama is reachable, the model is present and the Brave key is configured. Anything missing produces a clear, actionable message (e.g. "Run `ollama pull qwen3:14b`") and a blocked run. Never a silent failure. |

**[FUTURE]** The `ModelProvider` and `AgentRuntime` interfaces (see ARCHITECTURE.md) let hosted, free-tier, remote-worker or cloud models slot in once the app is published. See **MODEL_HOSTING.md**. Real-cost budgets, provider allowlists and the "free-only must never fall back to paid" rule apply at that point (see GUARDRAILS.md, Future).

## Triggers: when the agent works

**[CONFIRMED D5]** Event-driven. Nothing runs while idle, and nothing runs while the app is closed.

| Trigger | Run purpose |
|---|---|
| Setup completed, "Find opportunities" path (D21a) | Discovery: research the founder profile + web, then draft 2–3 `CREATE_VENTURE` proposals |
| Setup completed, "I have an idea" path (D21b) | Validation planning: research the idea, then draft one `CREATE_VENTURE` proposal with a validation plan |
| Proposal APPROVED with an executable scope | Execute the approved scope inside its CR reservation |
| Proposal REJECTED with written feedback | Optionally redraft, taking the feedback into account (a new proposal; the original stays REJECTED) |
| Task evidence submitted and verified | Incorporate the evidence, update the venture's findings, propose the next step |
| Founder clicks **"Next step"** on the active venture | Assess state and propose what to do next (paid from the venture's current reservation or the founding allowance) |
| Run interrupted (app closed, crash, Ollama down) | Not automatic. Marked INTERRUPTED, and the team asks in *Needs you*: **Pick it back up** or **Skip it** (D66). Blocked and failed runs ask the same way, with **Try again** |

**Briefing:** when the founder opens the app and something has happened since their last visit, a "Since your last visit" briefing is generated (see Briefing format). **[ASSUMPTION]** Briefings use no tools and cost 0 CR.

## Bounded runs

**[CONFIRMED D12]** Each run is bounded. **[CONFIRMED D30]** Starting caps (tune during build, store in the charter):

| Cap | Default |
|---|---|
| Tool calls per run (search + page reads) | 10 |
| Model calls per run (including self-review) | 20 |
| Wall-clock time per run | 10 minutes |
| Automatic retries of a failed step | 2 |
| CR per run | Whatever remains in the run's reservation. The run stops when it's exhausted |

At the end of a run the agent must emit exactly one `finish` output stating the outcome (completed scope, needs decision, blocked, budget exhausted) and a short summary. Any run that hits a cap ends with the reason recorded. **Nothing keeps running on its own.**

## Tools (the only capabilities the agent has)

| Tool | Behavior | CR cost [CONFIRMED D30, starting value] |
|---|---|---|
| `web_search(query)` | Brave Search API (D9). Returns titles, URLs and snippets. | 5 |
| `read_page(url)` | Read-only fetch of one public page, text extracted and truncated (D10; limits in GUARDRAILS.md). | 2 |
| (model call) | Each model inference inside a run. | 1 |

There are no other tools: no shell, no file system, no email, no forms, no posting, no sign-ups, no payments.

## Typed outputs (the only way the agent affects state)

The agent cannot call domain commands. It emits typed outputs that the **policy gate** validates (schema, scope, budget, organization) before the domain layer persists them:

| Output | Effect if accepted |
|---|---|
| `draft_proposal` | Creates a DRAFT proposal carrying one typed action (see CONSTITUTION §2), rationale, citations, CR request, risks, success and stop criteria, and self-review notes |
| `request_human_task` | Creates a human task within the current approved scope. Tasks pay no shares (D68). Exceptional-tier rewards need a `REWARD_EXCEPTION` proposal |
| `ask_question` | Asks the founder a **Question** (options or free text). The run can continue or finish with outcome `needs_input` |
| `record_finding` | Adds a finding to the active venture, labeled `web-sourced` (with URL), `founder-evidence` (with human task or question reference) or `hypothesis` (no source) |
| `create_artifact` | Saves a document (interview script, competitor table, landing page copy, MVP outline) to the venture |
| `report_blocker` | Records why the run can't continue and what the human needs to do |
| `finish` | Ends the run with outcome and summary |

Anything that changes authority, resources or direction must be a `draft_proposal`: a new venture, more budget, a stage change, pivot/stop or a charter change. Routine research and artifacts inside an approved scope need no vote. An approved proposal is not blanket permission for unrelated work.

## Discovery and validation policy

Read the founder profile: skills, domain experience, problems personally encountered, communities and customer access, assets, interests, constraints. Then:
- Prefer **narrow** opportunities with a specific customer, a recurring painful problem, founder advantage and a way to get feedback within days.
- Use the web to check whether the problem is real and what alternatives exist. Treat search popularity and hype as weak signals, not proof.
- For each opportunity, record the target customer and problem, the founder's relevance, the evidence so far (with citations), a testable hypothesis and validation plan (who, how, measurable criterion), the CR estimate, main risks, alternatives considered and stop/pivot conditions.
- Propose validation **before** building. Human tasks (talking to real potential customers) are the strongest evidence and should come early.
- Web research is **evidence about the world**, not proof of demand. Only founder-submitted task evidence from real people counts as demand validation. Label each finding accordingly.

YC-style discipline: talk to users, keep the scope narrow, ship the smallest useful thing, measure outcomes rather than output volume, and be willing to pivot or stop. Avoid generic business-plan output.

## Human tasks and Questions

**[CONFIRMED D2, D27]** The agent can ask the founder for two separate things. ("Mission" and "input request" are retired terms.)
- **Human task**: a real-world action only a human can take: interview a potential customer, visit a competitor, form an LLC and sign documents. Evidence is a written report (and optionally a reference to a local file). Verified once, and the reward follows the tiers.
- **Question**: an on-screen judgment call, e.g. "pick an interview approach" or "which of these 3 segments do you know best?". Shown with options or a text answer. **[CONFIRMED D30]** Questions carry **no SH reward**, to avoid rewarding clicks.

The agent requests human tasks and asks questions. It never claims to have done something a human must do.

**[FUTURE, D28] Employees instead of "the agent".** The founder would like the workforce to feel like **staff the organization hires**, not a generic "agent": "our Research Analyst has a question for you". The future direction:
- founders **hire employees** through a proposal
- each employee is a distinct agent type or role (e.g. Researcher, Skeptic/Finance, Builder) with its own instructions, its own CR budget (a "salary") and possibly its own model
- an employee can be let go

This brings back the specialist roles deferred in D17. **[RECOMMENDATION, not adopted]** For v1, label the single agent as the organization's first employee with a job title (e.g. "Founding Analyst") instead of "Agent". The cost is wording only.

## Briefing format ("Since your last visit")

- Active venture and stage. What changed since the last visit, with links.
- Decisions waiting (proposals, questions).
- Evidence: verified founder evidence vs web-sourced vs hypotheses, kept separate.
- CR: available / reserved / spent since the last visit. Human task status.
- Agent status: idle, running, queued, blocked (and why).
- Suggested next 1–3 actions with rationale. Nothing executes from the briefing.

## Failure behavior

- If Ollama is down, the model is missing, the Brave key is missing or invalid, or the quota is exceeded, the run is BLOCKED with an exact fix.
- Malformed model output: retry the step (up to 2), then fail the run with a reason. No partial effects.
- Prompt injection in page content can at worst produce a bad *draft*, which a human reviews. Pages and search results never reach the policy gate as instructions (see GUARDRAILS.md).
- Budget exhausted: the run ends with `budget_exhausted`, and the agent may propose an `AUTHORIZE_BUDGET` on its next run.
