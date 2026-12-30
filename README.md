# ventureboys: Commonwealth spec bundle

**Commonwealth** (working title) is a platform where humans govern an AI workforce toward real organizational goals. It starts as a private, local tool for one founder and is meant to grow into a shared one for a group of friends.

**Status:** Phase 1b: a local server plus a real local agent (Ollama `qwen3:14b`, Brave web search).

## Run it

Requires Node 22+ and [Ollama](https://ollama.com).

```sh
ollama pull qwen3:14b          # once, ~9 GB
cp .env.example .env           # then add your BRAVE_API_KEY (web search; optional but recommended)
npm run setup                  # once: installs dependencies
npm start                      # server + app; open http://localhost:4200
```

- Data: `data/commonwealth.db` (SQLite) on this machine. **Start over** is in Settings.
- The agent runs locally. Only its web searches (Brave) and the public pages it reads leave your computer. Every query and URL is listed on the Agent page.
- Code: `packages/domain` holds every rule (governance, ledgers, human tasks, the agent policy gate). `apps/server` is the local API plus the agent. `apps/web` is the Angular UI.

## Phase 1a checkpoint

Use it for a few days on a real idea. Write proposals yourself, or paste a draft from Claude or ChatGPT as an **agent draft** (the "Wizard of Oz" test). Then decide whether the structure helps before Phase 1b adds the local agent.

## Spec files See [REVIEW.md](REVIEW.md) for findings, the decision log (D1–D31) and open items.

| File | Purpose |
|---|---|
| [REVIEW.md](REVIEW.md) | Review findings, decision log, adopted defaults, open questions. **Takes precedence over older text elsewhere** |
| [VISION.md](VISION.md) | Founder decisions and product philosophy |
| [CONSTITUTION.md](CONSTITUTION.md) | Governance, typed proposal actions, credits (agent budget) and shares |
| [PRODUCT.md](PRODUCT.md) | Screens, happy path, achievements, acceptance criteria, visual direction |
| [AI_WORKFORCE.md](AI_WORKFORCE.md) | The local agent: triggers, bounded runs, tools, outputs, discovery policy |
| [GUARDRAILS.md](GUARDRAILS.md) | Policy matrix, web-access and SSRF rules, abuse tests |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack (Angular + Node + SQLite + Ollama), data model, testing |
| [MODEL_HOSTING.md](MODEL_HOSTING.md) | **[FUTURE]** Running on a local or free model once the app is hosted |
| [ROADMAP.md](ROADMAP.md) | Phases, build order, validation questions |
| [BUILD_PROMPT.md](BUILD_PROMPT.md) | Implementation brief, on hold until approval |
| [mockups/](mockups/) | Early visual concepts. Layout reference only; see PRODUCT.md for what not to copy |

Credits (CR) and shares (SH) are virtual. They have no cash value, and SH is not equity.
