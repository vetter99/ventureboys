# Product Requirements — Solo MVP

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** not yet adopted · **[FUTURE]** out of scope for v1. Decision IDs (D#) refer to REVIEW.md.

## Experience design

**[CONFIRMED D24]** **Plain, functional and trustworthy, closer to Helium's governance site than to the mockups.** The mockups were directionally decent but overdone and too game-like ("too much like Call of Duty"). The product should **feel like a real business tool**: the user should never forget that the ventures, research and human tasks are real.

- **Light gamification is welcome**: visible progress through venture stages, milestones, a small set of achievements, a clear "what's next". These should feel like a well-run project tool, not a video game.
- **Avoid:** hero landscape art, photo cards, cinematic atmosphere, military/strategy-game styling, leaderboards and rank badges, invented progress percentages, crypto or trading-terminal visuals, fake status badges.
- **[ASSUMPTION]** Clean neutral surfaces, one restrained accent color, readable typography, generous whitespace, simple original icons. Charts only where the data warrants them, such as CR usage or ownership. **[CONFIRMED D66]** One light look: a burnt-orange accent (#c2410c), the system font, sections divided by thin rules rather than boxed cards. No dark mode.
- **[CONFIRMED D20]** Desktop-first. No dedicated mobile layout in v1, but nothing should break at narrower widths. Basic accessibility: keyboard navigation, visible focus, semantic labels, sufficient contrast, reduced motion.

The mockups ([command center](mockups/command-center.png), [governance](mockups/governance.png), [contributions](mockups/contributions.png)) are reference for **layout ideas only**. Specifically, **don't copy**:
- human role badges ("Strategy", "Treasury", "Venture Lead")
- progress percentages
- shares allocated per venture
- votes shown as a percentage of votes cast (use eligible weight)
- leaderboard and rank
- member counts
- hero art and photos
- "AI Co-Strategist" or other sidebar variants

Every number shown must come from stored state.

## Screens (v1)

One consistent sidebar and top bar. **[ASSUMPTION]** Eight areas:

1. **Setup** (first run only). A short wizard (organization → rules → start path). **[CONFIRMED D32]** The founder profile is *not* a setup step: setup creates it as the first human task, "Complete your founder profile" (2 SH, prefilled). The wizard covers:
   - organization name
   - mission (For-profit, shown and fixed)
   - a review of governance defaults (read-only summary)
   - confirm the 500 CR founding allowance
   - choose a start path: **"Find opportunities for me"** or **"I have an idea"** (with an idea description field) (D21)
   - finish: the charter activates and the agent's first run starts

   Also includes a notice that **search queries and page requests leave the machine**, so don't put secrets in the profile. ~~Model configuration step~~ is removed (D8).
2. **Dashboard.**
   - "Since your last visit" briefing
   - decisions waiting (proposals, questions)
   - active venture card (stage, hypothesis, evidence counts, budget left)
   - agent status (idle, running with live step progress, queued, blocked with the fix)
   - open human tasks
   - CR available/reserved and your SH
   - recent achievements
   - **Pause/Resume agent** control

   Every item links to its detail.
3. **Proposals.** A list filtered by draft/open/resolved and category.

   Detail page:
   - author/source, summary, rationale, typed action and its exact effect, CR requested, citations, risks, success and stop criteria
   - agent self-review notes
   - founder comments
   - **full governance panel** (D15): eligible weight, your weight and percentage, approve percentage *of eligible weight*, quorum progress, threshold
   - Approve / Reject (with feedback) / Abstain, with confirmation when CR is committed
   - status and execution status, linked execution history
   - "What this authorizes / what does not change"

   Drafts offer **Sponsor & open** or **Dismiss**. Founders can also write their own proposal.
4. **Venture.**
   - the active venture: name, stage, customer and problem, hypothesis, validation plan, success and stop criteria
   - **findings** grouped as founder evidence, web-sourced (with links) and hypotheses
   - artifacts, human tasks, budget (reserved/spent), linked proposals
   - **"Next step"** button (asks the agent to assess and propose)
   - archive of stopped or completed ventures

   Stages: DISCOVERY → VALIDATION → BUILD → PILOT, plus PAUSED, STOPPED, COMPLETED. Every stage change goes through a proposal. One active venture at a time (D19).
5. **Human tasks & Questions.**
   - **Human tasks**: real-world work only you can do (tier and reward, evidence requirements, claim → submit evidence → verify/reject/request revision)
   - **Questions**: the agent needs your judgment (answer options or free text, no reward)

   Verification records the `self_verified` flag in solo. Shows the remaining reward reserve. Errors such as reserve exhausted or already verified are explained in plain language.
6. **Agent** (the workforce view).
   - status and queue
   - run history: each run's trigger, steps, **every search query and URL read**, CR consumed, outputs and outcome
   - Pause/Resume, cancel a run, **Retry** an interrupted or failed run
   - environment health: Ollama reachable, model present, Brave key configured

   No chat (D18).
7. **Treasury & Shares.**
   - CR: available, reserved (by reservation), spent, journal (filter by venture/run)
   - SH: outstanding supply, ownership, reward reserve, issuance ledger

   CR and SH are visually separate. A permanent note says: virtual, no cash value, SH is not equity.
8. **Settings / Charter.**
   - edit the founder profile
   - current charter rules and version history
   - "Propose a change" (creates an `AMEND_CHARTER` draft)
   - environment info
   - **Start over** (D20): typed confirmation, wipes the local organization

**Achievements** **[CONFIRMED D20]** appear as a Dashboard panel with a "view all" list.

**[FUTURE]** History timeline screen, org/agent chat, multiple active ventures, mobile layout, member management.

## Primary happy path

1. The founder completes setup with real profile answers and picks "Find opportunities". The charter activates with 10,000 CR (500 reserved as the founding allowance) and 1,000 SH.
2. The agent's discovery run (with live progress) searches the web and reads pages, then drafts 2–3 `CREATE_VENTURE` proposals with citations, hypotheses, validation plans and CR requests, each self-reviewed.
3. The founder reads them, rejects one with feedback, then sponsors and opens another. They approve it, confirm the CR commitment, and the vote resolves instantly. The venture is created and its CR is reserved exactly once.
4. The agent's execution run researches deeper, records findings and artifacts (e.g. an interview script), and requests a **human task** ("Interview 3 people who …", medium, 5 SH) and asks a **question** ("Which segment can you reach fastest?").
5. The founder answers the question, conducts the interviews in real life, submits a written report, verifies it (flagged self-verified) and receives 5 SH exactly once.
6. The agent incorporates the evidence and proposes the next step: continue to BUILD, pivot or stop, with explicit evidence labels. The founder decides.
7. The founder closes and reopens the app. Everything persists, and a "Since your last visit" briefing summarizes what happened.

Alternative flows to support:
- "I have an idea" start
- reject with feedback → redraft
- insufficient CR (blocked open; failed execution)
- reservation exhausted mid-run
- explicit abstain
- pause during a run
- run interrupted by app close → the team asks to pick it back up (D66)
- Ollama down, model missing or Brave key missing → blocked with a fix
- duplicate clicks (idempotent)
- charter change by constitutional vote
- reward reserve exhausted
- negative evidence → pivot or stop

## Achievements (event-driven)

**[ASSUMPTION]** A small curated set, each awarded once with a link to the triggering event:
- **Founder**: charter activated.
- **First Vote**: first explicit vote cast.
- **First Venture**: first venture created by an approved proposal.
- **Field Work**: first human task verified.
- **Evidence-Based**: first venture stage change backed by founder evidence.
- **Pivot**: an authorized pivot or stop after a negative or inconclusive result.
- Locked, **[FUTURE]**: **First Dollar**, **Break Even**, **Greater Good**. These require real, founder-reported outcome metrics and are never awarded from agent output.

Achievements are separate from shares and never grant SH unless a charter rule says so. No streaks, loot or manipulative engagement mechanics.

## Acceptance criteria

- First run uses founder settings only, with no pre-seeded votes or demo data.
- Runs locally with no signup or real money. Required external dependencies:
  - Ollama with `qwen3:14b`
  - a Brave Search API key in `.env`
  - internet access for search and page reading

  If any of these is missing, the app stays usable for governance, human tasks and ledgers and clearly reports what's missing.
- No control appears functional without behavior. Empty, loading and error states are meaningful.
- Actions persist and stay consistent across views. Values derive from stored ledgers and journals.
- Agent runs show live progress. Every search and URL is visible afterwards.
- Clear distinction between web-sourced findings, hypotheses and founder-verified evidence, and between agent suggestions and human authority.
- Start over is explicit, confirmed by typing, and leaves no residue.
