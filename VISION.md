# Commonwealth — Product Vision

**Status:** Founder's solo MVP brief · revised during the 2026-12-29 spec review (see REVIEW.md)  
**Name:** Commonwealth is a working title, not a final brand.

> Labels: **[CONFIRMED]** founder decision · **[ASSUMPTION]** working default, open to change · **[RECOMMENDATION]** reviewer suggestion not yet adopted · **[FUTURE]** out of scope for the first build.

## Core proposition

Commonwealth is a multiplayer-oriented strategy platform in which humans create, govern, and direct an AI workforce toward meaningful organizational objectives. The initial experience is a private, single-player prototype for the founder. The end goal is a compelling collaborative experience for friends and, if validated, other groups.

Humans are the players and strategic decision-makers. AI is the workforce, not a second class of shareholders. The human experience draws inspiration from the strategic responsibility of Civilization's advisors and from the accessible, transparent proposal-and-voting process of Helium governance. These are conceptual references, not interfaces, names, art, game assets or mechanics to copy exactly.

The long-term aspiration is for organizations to accomplish real things: build useful products, operate businesses, or create social impact. **[CONFIRMED 2026-12-29]** The first prototype is a real tool: a single AI agent runs on a local model, does real research (including read-only web search) and drafts real proposals and human tasks. The **economy stays virtual**: credits (CR) are an agent-work budget and shares (SH) are voting weight. Neither is money, and SH is not equity. No money movement, crypto, token trading, payments or external actions such as outreach, publishing or sign-ups are implemented in the MVP. Agents never act in the outside world except to read public web pages.

## What success means

The platform's primary objective is **an engaging experience for people directing an organization**. The organization's purpose is separately chosen by its founders:
- For-profit: seek sustainable net economic value.
- Philanthropy: pursue measurable positive impact.
- Hybrid: combine revenue-generating activity and impact.
- Experimental: explore capabilities and learn.

The initial solo organization is for-profit. Mission settings constrain agency; they do not guarantee success.

Three dimensions of success:
1. **Player engagement:** people return because decisions matter, progress is legible, and contributions are rewarding.
2. **Operational usefulness:** agents produce deliverables and respond to human priorities instead of generating busywork.
3. **Real-world effectiveness (future):** validated customer demand, paying customers, net revenue after costs, retention and/or verified impact.

## Founder's decisions (authoritative)

| Area | Decision |
|---|---|
| Launch sequence | Solo founder first; private multiplayer for friends next; eventual broader product only if validated |
| Initial mission | ~~For-profit~~ **[CONFIRMED 2026-12-30, D40]** Decided by vote as the first founding decision; not preset |
| Opportunity discovery | Founder-market-fit discovery first, then validated opportunities |
| Founding process | ~~Founder settings only; no mandatory startup votes blocking the solo setup~~ **[CONFIRMED 2026-12-30, D40, revised]** Setup stays minimal. The founders then vote through a fixed **founding track** (mission, where we look, idea selection criteria, validation bar), with worker recommendations, before workers start venture work |
| Shares | 1,000 initially issued; sole founder receives all; future founding cohorts divide initial shares equally |
| Treasury | 10,000 virtual credits at initialization |
| Governance | Share-weighted by default, majority ordinary proposals, higher constitutional threshold; configurable rules |
| Voting | Close early when approval threshold and quorum requirements are satisfied; implicit abstention for non-voters; configurable quorum |
| Agency | Agents discover opportunities and seek human approval for major steps; routine work within approved scope |
| Cadence | Event-driven operation and daily briefings. **[CONFIRMED 2026-12-29]** No simulated clock or "days": in solo every decision resolves as soon as the founder makes it, and agents work when triggered |
| Rewards | Predefined task reward tiers; AI can recommend exceptions for human approval |
| Participation | ~~Tiny capped share reward for casting an eligible vote~~ **[CONFIRMED 2026-12-29: removed]**; human verification of task evidence |
| Communication | Organization-wide and direct agent conversations, **[FUTURE]**. **[CONFIRMED 2026-12-29]** No chat in v1 |
| Human roles | Founders/shareholders have identical baseline responsibilities; no role-based voting privilege in MVP |
| First prototype | **[CONFIRMED 2026-12-29, replaces "simulated agents first"]** A real tool, not a scripted story or game. Agents are powered by a **local model** on the founder's Mac (M1 Max, 32 GB, Ollama installed) and do real discovery and drafting work. No fictional scenario, no synthetic evidence |
| Model policy | A founding decision about model/provider, no-cost vs. paid model access, and orchestration. **[CONFIRMED 2026-12-29]** The first prototype uses a local model. Paid or cloud models are **[FUTURE]** |
| Human tasks & Questions | **[CONFIRMED 2026-12-29]** The agent can ask for two things. (1) **Human tasks**: real-world actions only a human can do (talk to a potential customer, form an LLC and sign documents), with evidence and a share reward. (2) **Questions**: on-screen judgment calls (choose an interview approach, review a draft), with no reward. Replaces the term "missions" |
| Employees **[FUTURE]** | The workforce should eventually feel like staff the founders **hire** (distinct agent types with roles, budgets and possibly models), not a generic "agent". See AI_WORKFORCE.md |
| Visual direction | ~~Premium strategy experience blended with a clean governance platform~~ **[CONFIRMED 2026-12-29, revised]** Plain, functional, closer to Helium governance than the mockups. Light gamification only. It must feel like a real business tool, not a game |
| Agent workforce (v1) | **[CONFIRMED 2026-12-29]** One agent, hardcoded `qwen3:14b` via Ollama, event-driven bounded runs, Brave Search + limited page reading, no chat. See REVIEW.md D5–D18 |
| Credits & shares | **[CONFIRMED 2026-12-29]** CR = agent work budget (every agent action costs CR). The SH ledger plus human task rewards are kept, and the vote-participation reward is removed. The term "shares" is kept, with a disclaimer that they aren't equity |

## Founder-market fit and startup discipline

Onboarding should ask the founder to describe skills, professional or domain familiarity, interests, problems they have personally encountered, access to potential customers, resources and constraints. Avoid forcing a founder to pick a market without context. AI later uses these answers to prioritize areas of genuine understanding and reachable customers, not merely hot trends.

Use a lean startup loop, inspired by Y Combinator's publicly available startup education:
1. Identify a specific recurring problem and customer group.
2. Challenge assumptions with conversations or other credible demand evidence.
3. Select a narrow hypothesis; ask the humans to approve the experiment.
4. Build the smallest useful deliverable.
5. Test it with potential users and be willing to change course.
6. Measure outcomes rather than agent output volume.
7. Decide whether to continue, pivot, stop, or invest further.

The prototype itself should follow this approach: learn through an approachable, working solo loop rather than build the final economic or agent ecosystem prematurely.

Reference reading:
- [YC's essential startup advice](https://www.ycombinator.com/library/4D-yc-s-essential-startup-advice)
- [How to plan an MVP](https://www.ycombinator.com/library/6f-how-to-plan-an-mvp)
- [How to pick a startup idea](https://www.ycombinator.com/library/Ri-how-to-pick-a-startup-idea)
- [How to talk to users](https://www.ycombinator.com/library/Iq-how-to-talk-to-users)
- [Helium modular governance overview](https://modular-governance.helium.com/docs/overview)

## Non-goals for the first build

- Public marketplace of organizations, public share trading, blockchain, real financial instruments or cash-out.
- An unrestricted autonomous company with bank accounts, live ads, email, sign-ups or external publishing. Agents only *read* the public web.
- Multiple agent roles or a multi-agent coordination platform, custom foundation model, cloud/paid model providers, or expensive always-on infrastructure.
- A model-selection wizard. The model is hardcoded.
- Agent chat. Steering happens through proposals, feedback, human tasks and the founder profile.
- A fully implemented multiplayer network, social platform, game story or business simulator.
- Optimizing for number of agents, proposals or achievements rather than useful progress.

Build the first loop, make it *useful*, and validate with the founder.
