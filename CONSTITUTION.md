# Constitution — Governance and Virtual Economy

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** not yet adopted · **[FUTURE]** out of scope for v1. Decision IDs (D#) refer to REVIEW.md.

This is the product's rules specification. It is not a legal constitution or an investment offering. Credits (CR) and shares (SH) have **no cash value, redemption, transferability or claim on any real business. SH is not equity.** **[CONFIRMED D16]** The term "shares" is kept, and the UI shows this disclaimer wherever SH appears.

Numbers marked [ASSUMPTION] are proposed defaults that make the prototype testable. They live in the charter and can be changed by constitutional proposal.

## 1. Organization setup

**[CONFIRMED]** A founder creates one private organization through founder settings only. There's no startup vote. The founder holds 100% of the 1,000 initially issued SH. The charter becomes active when setup completes. **[FUTURE]** A multiplayer founding cohort splits the initial shares equally.

Charter contents:
- Name, mission (For-profit, fixed in v1), founder profile (editable directly; it's descriptive input, not a rule).
- Governance rules: voting mode (share-weighted), thresholds, quorum.
- Agent limits: run caps and CR action prices (see AI_WORKFORCE.md). **[ASSUMPTION]**
- Founding allowance (see §4). **[CONFIRMED D30]**
- Reward tiers and reserve.
- ~~AI model policy~~. **[CONFIRMED D8]** Removed from v1: the model is hardcoded and not a charter setting.

After activation, changes to governance rules, agent limits, reward rules or reserves are **constitutional proposals**, governed by the rules in effect when the proposal opened. The agent can draft such a proposal. It can never apply one or change its own authority.

## 2. Proposals

**Sources:** human or agent. A human can create and open a proposal directly. An agent proposal starts as a DRAFT. **[CONFIRMED D15]** In solo, **Sponsor & open** is a single click, and the founder then votes in the full governance panel.

**States:** DRAFT → OPEN → APPROVED / REJECTED / EXPIRED, or CANCELLED before resolution. A draft can also be DISMISSED without opening. Approved proposals have a separate execution status: PENDING → EXECUTING → COMPLETED / FAILED(reason). The approval outcome is immutable and independent of the execution outcome.

**Every proposal has** a title, summary, rationale, proposer and source, category (ordinary or constitutional), evidence and citations, expected outcome, risks, success criteria, stop/pivot criteria, discussion notes (founder comments), the vote snapshot and the linked execution history. Agent proposals also carry their self-review notes.

**Typed actions** **[ASSUMPTION, resolves G9]**. Each proposal carries exactly one action from a closed set. The action is what executes on approval:

| Action | Category | Effect on approval |
|---|---|---|
| `CREATE_VENTURE` | Ordinary | Creates the venture (only if no other venture is active, D19) and reserves its initial CR budget |
| `AUTHORIZE_BUDGET` | Ordinary | Reserves additional CR for the active venture (or for operations) with an allowed use and an expiry |
| `CHANGE_VENTURE_STAGE` | Ordinary | Moves the venture between stages, including PIVOT (new hypothesis, same venture) and STOP (archive, release remaining CR) |
| `REWARD_EXCEPTION` | Ordinary | Publishes a human task at the exceptional tier, or another non-standard reward, within the reserve |
| `AMEND_CHARTER` | Constitutional | Applies the listed charter changes as a new charter version |
| `RECORD_DECISION` | Ordinary | No execution effect. A documented decision for the record |

The UI states plainly what an approval authorizes, what happens next and what does **not** change.

## 3. Voting

**[CONFIRMED]** Share-weighted. Ordinary approval requires a majority of eligible weight, constitutional approval a higher threshold. Voting closes early when the threshold and quorum are met.

**[ASSUMPTION] Defaults:**
- Ordinary approval: approve weight **> 50% of eligible snapshotted weight**. Integer check: `2 × approve > eligible`.
- Constitutional approval: **≥ 2/3 of eligible weight**. Integer check: `3 × approve ≥ 2 × eligible`.
- Quorum: 50% of eligible weight explicitly participating (approve, reject or abstain). Note (G1): with an eligible-weight denominator, meeting the approval threshold already implies quorum. Quorum's only practical effect is labelling a failed deadline outcome EXPIRED vs REJECTED. It's kept for clarity and for future rule changes.
- **[CONFIRMED D67]** No vote deadline. A vote stays open until it's decided (early close below) or an owner cancels it. Idea votes close once everyone has voted.

**Semantics:**
- Weights, rules and the charter version freeze into a **snapshot** when the proposal opens. Later share issuance never affects an open vote.
- One vote per member per proposal, revisable only while OPEN. Votes lock at resolution.
- Explicit abstention counts toward quorum, not approval. Non-voters count as neither.
- Early close as APPROVED as soon as the threshold and quorum are met. Early close as REJECTED only when every eligible member has voted and the threshold isn't met. At the deadline: threshold met → APPROVED; quorum not met → EXPIRED; otherwise → REJECTED. With no deadline, the only exits are approval, all-voted rejection or cancellation with a recorded reason. Silence never passes a proposal.
- **[CONFIRMED D15]** The solo UI shows the full panel: weights, percentage of eligible weight, quorum progress, threshold. A single approve resolves the proposal instantly.
- **[ASSUMPTION, G8]** A vote that commits CR shows a confirmation step ("This reserves 300 CR for …").
- **Reject with feedback:** a reject vote can carry written feedback, which goes to the agent as input (D18).
- Idempotency keys and unique constraints prevent double votes, double resolution and double execution. A passed vote never executes anything that policy forbids.

**[FUTURE]** Before multiplayer, revisit the absolute-majority denominator for casual groups (G2), delegation, notifications and conflict-of-interest rules (G6).

## 4. Two separate ledgers

### Credits (CR): the agent work budget
**[CONFIRMED D13]** CR is the agent's work budget, not money. The treasury starts with **10,000 CR**, in integer units. **Every agent action costs CR** (prices in AI_WORKFORCE.md, [CONFIRMED D30, starting values] model call 1 · page read 2 · web search 5). The agent can only work inside a **reservation** that a human authorized. When the reservation is empty, the agent stops.

- `available = balance − outstanding reservations`. Never negative.
- **[CONFIRMED D30] Founding allowance:** setup creates one reservation of **500 CR** for operations: initial discovery, drafting and "Next step" assessments when no venture reservation applies. The founder confirms it in setup (founder settings, no vote). Top-ups require an `AUTHORIZE_BUDGET` proposal for operations.
- **Reservation timing [ASSUMPTION, resolves G3]:** a proposal can't open if its requested CR exceeds `available`. At resolution, availability is re-checked and the CR is reserved **in the same transaction**. If CR is insufficient at that moment, the proposal is APPROVED with execution FAILED(`insufficient_credits`) and nothing is reserved.
- Agent actions **consume** from the run's reservation. Each action is a journal entry (cause, run, actor, timestamp, idempotency key). Unused CR is **released** when the venture stops, the reservation expires or the scope completes.
- The CR journal is append-only. Balances derive from it. Available, reserved and spent are all displayed.
- CR is never converted into SH or money and is never purchased.
- **[FUTURE]** Live cloud models: CR may be calibrated to real API cost through a charter-defined rate, but real spend always has its own separate budget and authorization.

### Shares (SH): voting weight
**[CONFIRMED]** 1,000 SH issued at setup, all to the solo founder. SH sets vote weight and is never spent. Tracked in integer tenths (1,000 SH = 10,000 units). Future equal splits handle remainders deterministically at the smallest unit.

**[ASSUMPTION] Reward reserve:** up to **90 SH** of unissued shares for verified human tasks, separate from the initial 1,000. Reserved shares carry no votes until issued. Issuing increases outstanding supply. In multiplayer this dilutes the others; in solo, the founder's count rises but their percentage stays 100%. The UI explains both. Changing the reserve requires a constitutional proposal (no unlimited issuance). **[FUTURE]** A refill policy (G5).

**[CONFIRMED D14] Removed:** the participation reward for voting (it encourages rubber-stamping and abstention farming).

### Human task rewards

> **[CONFIRMED D68] Removed.** Human tasks pay no shares, and there is no reward reserve, no reward tiers and no Rewarded task decision. It's too early to pay for work. The planned replacement is a monthly **peer split** (ROADMAP, Phase 3). The rules below are kept only as history.
- **[ASSUMPTION] Tiers** for **human tasks**: small 2 SH · medium 5 SH · large 10 SH · exceptional 20 SH (exceptional needs a `REWARD_EXCEPTION` proposal). **Questions** carry no reward.
- The tier and reward are fixed before the human task can be claimed. The reward is reserved from the reserve when the human task is published. If the reserve can't cover it, the human task can't be published and the error explains why.
- Evidence is required. The reward is issued **once, on human verification**, never on claim or submission. It's released if the human task is cancelled or rejected without resubmission.
- **[CONFIRMED D32] Exception:** the onboarding task "Complete your founder profile" is a human task paying the small tier, even though it's on-screen work. It adds no founder evidence and doesn't count as field work.
- **Solo self-verification** is allowed and recorded with an explicit `self_verified` audit flag. **[FUTURE]** Multiplayer requires a different reviewer or an approved conflict-of-interest policy.
- Rewards aren't retroactive to existing vote snapshots, can't be cashed out or bought with CR, and can't be transferred.
- The share ledger records units, recipient, reason, human task/proposal ID, reviewer, timestamp and idempotency key. The UI shows total issued, remaining reserve and each member's weight.

### Example (multiplayer reference)
Four members hold 250 SH each (25%). A 500 CR venture authorization reserves 500 CR and changes no ownership. One member earns a 20 SH reward: their weight on future proposals becomes 270/1,020 = 26.47%. Solo uses the same rules with one member.

## 5. Human authority and audit

All humans start with identical responsibilities. They differ only in shares where governance uses them. There are no role classes and no human role badges.

Human controls: **pause/resume the agent** (organization-wide), cancel a queued or running run, cancel an eligible proposal, cancel a human task. The agent may draft, research and request. It may never approve, vote, mutate authority, assume consent or exceed a reservation.

Audit everything: proposals, votes, resolutions and executions, CR reservations, consumption and releases, share issuance, charter versions, human task lifecycle, agent runs (every tool call with its query or URL, every output, its CR cost), pauses, cancellations and resets.
