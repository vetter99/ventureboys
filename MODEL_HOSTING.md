# Model Hosting After Publishing — [FUTURE]

> **Label: [FUTURE].** Nothing in this file is in scope for the first prototype. v1 uses one hardcoded local model (`qwen3:14b` via Ollama on the founder's Mac; see REVIEW.md D8, D11). This file records how the architecture should evolve once Commonwealth is **published**, meaning hosted so friends (and maybe others) can use it, while still running on a **local or free model** rather than paid APIs. The one small v1 implication is at the end.

## The problem

In v1, the server, the agent loop and Ollama all run on one Mac. Once the app is hosted:
- A hosted server **can't reach** a user's laptop Ollama (`localhost` means the server's own machine).
- The founder's Mac shouldn't silently become everyone's GPU.
- "Free" models come with quotas, rate limits, availability changes and sometimes data-use terms. Free doesn't mean unlimited.

## Goals

1. Keep the agent loop, tools, CR metering and policy gate **on the server**, so authority never moves to an untrusted machine.
2. Make **only model inference** pluggable.
3. Support zero-cost operation, with honest limits shown to users.
4. **Never silently fall back to a paid model** (GUARDRAILS.md).

## Options

| Option | How it works | Cost | Pros | Cons |
|---|---|---|---|---|
| **A. Founder-hosted model** | The founder's Mac (or a home server) runs Ollama. A small **inference worker** connects *outbound* to the hosted app (no open ports) and serves model calls. | Free (electricity) | Simple, private, good for a small friend group | Only available while the machine is on. Queues up when several people use it. One model at a time |
| **B. Bring your own local model** | Each member can run the same inference worker against their own Ollama. The server routes an organization's runs to a worker owned by a member of that organization. | Free | Scales with members' hardware. Data stays with members | Setup friction for each user. Model quality varies by hardware |
| **C. Free-tier hosted APIs** | Server-side adapters for providers that offer free tiers of open-weight or other models (for example OpenRouter free variants, Groq, Google's Gemini API free tier, Cloudflare Workers AI). Verify current terms when this phase starts, because they change often. | Free within quotas | No hardware needed. Usually fast | Rate and daily limits. Free tiers may use prompts for training (privacy check needed). Can disappear |
| **D. Bring your own API key** | An organization supplies its own key for any supported provider, stored in a server-side vault. | User pays (or uses their free tier) | Flexible, puts cost with the user | Key custody. Real-spend controls required |
| **E. Self-hosted GPU** | Open model on rented GPU or serverless inference (e.g. vLLM). | Paid (low) | Full control, consistent quality | Not free. Operations work |

**[RECOMMENDATION]** Start with **A** for the friend group (a worker on the founder's machine), add **C** as an opt-in alternative per organization, then **B** if friends want their own hardware. Keep D and E behind real-spend controls.

## Target architecture

```
Hosted app server
  ├─ Agent loop + tools (search, read_page) + CR meter + policy gate   ← authority stays here
  └─ ModelGateway ── selects provider per org model policy ──┬─ RemoteWorkerProvider ◀── outbound connection ── Inference worker ── Ollama (founder's / member's machine)
                                                             ├─ FreeTierProvider(s)   (server-side API adapters)
                                                             └─ ByoKeyProvider        (vault-held keys, spend limits)
```

- **ModelProvider interface:** `chat(messages, tools, outputSchema, options) → response` plus `capabilities()` (tool calling, JSON-schema output, context length, rough speed). The agent loop only knows this interface.
- **Inference worker (A/B):** a small installable process. It authenticates with an organization-scoped token, keeps an outbound connection (WebSocket or long-poll), leases one inference job at a time, heartbeats, and returns raw model output. **Workers are untrusted.** They never get tools, secrets, database access or authority. The server validates everything they return exactly as it validates local output today. Workers only do model calls, so web fetching and SSRF protection stay centralized.
- **Organization model policy (brings back the spec's earlier `modelPolicy`, now charter-governed):** allowed providers and models, a preferred order, and fallback rules (`free_only` / `allow_paid_with_cap`). Changes are constitutional proposals. Shown to all members.
- **Capability gate:** before a model is enabled for an organization, run a short smoke task (a tool call and a schema-valid output). Disable models that fail.
- **Quotas and honesty:** track per-provider usage and limits. When a free quota runs out, runs are BLOCKED ("free quota exhausted, resets at …") rather than falling back to paid. Real cost (if any) has its own ledger, separate from CR.
- **Privacy labels:** each provider shows where prompts go and whether free-tier terms allow training on them. The founder profile and evidence are only sent to providers the organization approved.
- **Scheduling:** with shared workers, runs queue per worker, the UI shows queue position, and one organization can't starve others.

## Open questions (decide when this phase starts)

- Which free providers currently meet tool calling + JSON schema + acceptable terms?
- Does every organization need its own worker, or can the founder's worker serve several organizations?
- Is a minimum model capability required for publishing (e.g. reject models that can't produce cited, schema-valid drafts)?
- Should CR prices vary by model (a bigger model costs more CR)?

## v1 implication (the only thing to do now)

**[ASSUMPTION]** In the prototype, the agent loop calls a **`ModelProvider` interface** rather than the Ollama client directly. The only v1 implementation is `LocalOllamaProvider` with the hardcoded model. That's a few lines of indirection and no extra features, and it makes options A–E pluggable later without touching the loop, the tools or the policy gate.
