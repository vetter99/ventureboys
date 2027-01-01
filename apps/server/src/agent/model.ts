import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config';

export interface ToolCall {
  /** Set by hosted providers; tool results must quote it back. */
  id?: string;
  function: { name: string; arguments: Record<string, unknown> | string };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: ToolCall[];
  tool_name?: string;
  /** For tool results: which call this answers (hosted providers). */
  tool_call_id?: string;
  /** A hosted provider's own content blocks for an assistant turn, passed back unchanged (thinking blocks). */
  raw?: unknown;
  /** Tokens used by the call that produced this message (hosted providers). */
  usage?: ModelUsageTokens;
}

export interface ModelUsageTokens {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface ToolDef {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ChatOptions {
  tools?: ToolDef[];
  /** JSON schema for a structured (non-tool) answer. */
  format?: Record<string, unknown>;
  signal?: AbortSignal;
  /** Context window for this call (defaults to config.numCtx). Builds need more room. */
  numCtx?: number;
  /** How long one answer may take, in ms (default 5 minutes). */
  timeoutMs?: number;
  /** Longest answer allowed, in tokens (hosted providers). */
  maxTokens?: number;
}

export class ModelError extends Error {
  constructor(public readonly kind: 'unreachable' | 'missing_model' | 'bad_response' | 'auth' | 'refused', message: string) {
    super(message);
  }
}

/**
 * The only thing the agent loop knows about models. v1 has one implementation
 * (local Ollama). Hosted, free-tier or remote-worker providers plug in here
 * later (MODEL_HOSTING.md).
 */
export interface ModelProvider {
  readonly name: string;
  chat(messages: ChatMessage[], opts?: ChatOptions): Promise<ChatMessage>;
  health(): Promise<{ reachable: boolean; modelPresent: boolean; error?: string }>;
}

export class LocalOllamaProvider implements ModelProvider {
  readonly name = `ollama:${config.model}`;

  async chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatMessage> {
    let res: Response;
    try {
      res = await fetch(`${config.ollamaHost}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(opts.timeoutMs ?? 300_000)]) : AbortSignal.timeout(opts.timeoutMs ?? 300_000),
        body: JSON.stringify({
          model: config.model,
          messages,
          tools: opts.tools,
          format: opts.format,
          stream: false,
          think: false,
          options: { num_ctx: opts.numCtx ?? config.numCtx, temperature: 0.4 },
        }),
      });
    } catch (e) {
      if ((e as Error).name === 'TimeoutError') throw new ModelError('bad_response', `The model took longer than ${Math.round((opts.timeoutMs ?? 300_000) / 60_000)} minutes to answer. Plugging in the Mac usually speeds it up a lot.`);
      if ((e as Error).name === 'AbortError') throw e;
      throw new ModelError('unreachable', `Ollama isn't reachable at ${config.ollamaHost}. Start the Ollama app, then retry.`);
    }
    if (res.status === 404) throw new ModelError('missing_model', `The model ${config.model} isn't downloaded. Run: ollama pull ${config.model}`);
    if (!res.ok) throw new ModelError('bad_response', `Ollama returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { message?: ChatMessage };
    if (!body.message) throw new ModelError('bad_response', 'Ollama returned no message.');
    return { role: 'assistant', content: body.message.content ?? '', tool_calls: body.message.tool_calls };
  }

  async health() {
    try {
      const res = await fetch(`${config.ollamaHost}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { reachable: false, modelPresent: false, error: `Ollama returned ${res.status}` };
      const { models } = (await res.json()) as { models?: { name: string }[] };
      return { reachable: true, modelPresent: !!models?.some(m => m.name === config.model || m.name === `${config.model}:latest`) };
    } catch {
      return { reachable: false, modelPresent: false, error: `Not reachable at ${config.ollamaHost}` };
    }
  }
}

// ---------- D60: Claude through the official SDK ----------

/** Structured outputs need every object schema closed. */
function closeSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(closeSchema);
  if (!s || typeof s !== 'object') return s;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) o[k] = closeSchema(v);
  if (o['type'] === 'object' && !('additionalProperties' in o)) o['additionalProperties'] = false;
  return o;
}

type Block = Anthropic.ContentBlockParam;

/** Our chat shape to the Messages API: system pulled out, tool results grouped into one user turn, assistant turns passed back as they came. */
function toAnthropic(messages: ChatMessage[]): { system: string; messages: Anthropic.MessageParam[] } {
  const system: string[] = [];
  const out: Anthropic.MessageParam[] = [];
  const pushUser = (blocks: Block[]) => {
    const last = out[out.length - 1];
    if (last?.role === 'user' && Array.isArray(last.content)) (last.content as Block[]).push(...blocks);
    else out.push({ role: 'user', content: blocks });
  };
  for (const m of messages) {
    if (m.role === 'system') {
      if (!out.length) system.push(m.content);
      else pushUser([{ type: 'text', text: `Note from the system: ${m.content}` }]);
    } else if (m.role === 'user') {
      pushUser([{ type: 'text', text: m.content || '(empty)' }]);
    } else if (m.role === 'tool') {
      if (m.tool_call_id) pushUser([{ type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content || '(empty)' }]);
      else pushUser([{ type: 'text', text: `Result of ${m.tool_name ?? 'tool'}: ${m.content}` }]);
    } else if (Array.isArray(m.raw)) {
      out.push({ role: 'assistant', content: m.raw as Block[] });
    } else {
      const blocks: Block[] = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const c of m.tool_calls ?? []) if (c.id) blocks.push({ type: 'tool_use', id: c.id, name: c.function.name, input: typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments });
      out.push({ role: 'assistant', content: blocks.length ? blocks : [{ type: 'text', text: '(no reply)' }] });
    }
  }
  return { system: system.join('\n\n'), messages: out };
}

export interface AnthropicCredentials {
  /** An API key saved in Settings; when absent, the SDK looks for ANTHROPIC_API_KEY, then an `ant auth login` sign-in. */
  apiKey: string | null;
}

export function anthropicClient(creds: AnthropicCredentials): Anthropic {
  // maxRetries: the SDK retries rate limits and overloads a couple of times on its own.
  return creds.apiKey ? new Anthropic({ apiKey: creds.apiKey, maxRetries: 2 }) : new Anthropic({ maxRetries: 2 });
}

function mapError(e: unknown): Error {
  if (e instanceof Anthropic.APIUserAbortError) { const a = new Error('Stopped.'); a.name = 'AbortError'; return a; }
  if (e instanceof Anthropic.AuthenticationError) return new ModelError('auth', 'Claude rejected the sign-in or API key. Reconnect in Settings → Models.');
  if (e instanceof Anthropic.PermissionDeniedError) return new ModelError('auth', 'This Claude account isn\u2019t allowed to use that model. Check the account in the Anthropic Console.');
  if (e instanceof Anthropic.RateLimitError) return new ModelError('bad_response', 'Claude is rate-limiting this account right now. Retry in a few minutes.');
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new ModelError('bad_response', 'Claude took too long to answer. Retry.');
  if (e instanceof Anthropic.APIConnectionError) return new ModelError('unreachable', 'Can\u2019t reach Claude. Check the internet connection, then retry.');
  if (e instanceof Anthropic.APIError) {
    const msg = String(e.message ?? '');
    if (/credit balance|billing/i.test(msg)) return new ModelError('auth', 'The Anthropic account has no credit left, or hit its monthly limit. Check billing in the Anthropic Console.');
    return new ModelError('bad_response', `Claude returned an error (${e.status ?? 'unknown'}): ${msg.slice(0, 300)}`);
  }
  if (e instanceof Error && /credential|api key|apiKey|authToken/i.test(e.message)) return new ModelError('auth', 'Claude isn\u2019t connected: no sign-in or API key found. Connect it in Settings → Models.');
  return e instanceof Error ? e : new Error(String(e));
}

function usageOf(u: Anthropic.Usage | undefined): ModelUsageTokens {
  return {
    inputTokens: u?.input_tokens ?? 0,
    outputTokens: u?.output_tokens ?? 0,
    cacheReadTokens: u?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u?.cache_creation_input_tokens ?? 0,
  };
}

export class AnthropicProvider implements ModelProvider {
  readonly name: string;

  constructor(
    private readonly model: string,
    private readonly effort: 'low' | 'medium' | 'high',
    private readonly client: () => Anthropic,
  ) {
    this.name = `anthropic:${model}`;
  }

  async chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<ChatMessage> {
    const { system, messages: msgs } = toAnthropic(messages);
    // No server-side fallbacks on purpose (D60): owners asked that a paid model never switch to another one silently.
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: this.model,
      max_tokens: opts.maxTokens ?? 16_000,
      system,
      messages: msgs,
      thinking: { type: 'adaptive' },
      output_config: { effort: this.effort, ...(opts.format ? { format: { type: 'json_schema', schema: closeSchema(opts.format) as Record<string, unknown> } } : {}) },
      cache_control: { type: 'ephemeral' },
      ...(opts.tools?.length && !opts.format ? {
        tools: opts.tools.map(t => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters as Anthropic.Tool.InputSchema })),
        tool_choice: { type: 'auto' as const },
      } : {}),
    };
    let res: Anthropic.Message;
    try {
      // Streamed so long answers (whole pages) don't hit the request timeout; the SDK assembles the final message.
      res = await this.client().messages.stream(params, { signal: opts.signal, timeout: opts.timeoutMs ?? 600_000 }).finalMessage();
    } catch (e) {
      throw mapError(e);
    }
    const usage = usageOf(res.usage);
    if (res.stop_reason === 'refusal') {
      const err = new ModelError('refused', 'Claude declined this request. Rephrase the task or give it to a Local worker.');
      (err as ModelError & { usage?: ModelUsageTokens }).usage = usage;
      throw err;
    }
    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('\n');
    const calls: ToolCall[] = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      .map(b => ({ id: b.id, function: { name: b.name, arguments: (b.input ?? {}) as Record<string, unknown> } }));
    return { role: 'assistant', content: text, tool_calls: calls.length ? calls : undefined, raw: res.content, usage };
  }

  /** One tiny call to prove the connection works. Returns the tokens it used so the cost is recorded too. */
  async test(): Promise<ModelUsageTokens> {
    try {
      const res = await this.client().messages.create({
        model: this.model, max_tokens: 64, thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
        messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      });
      return usageOf(res.usage);
    } catch (e) {
      throw mapError(e);
    }
  }

  async health() {
    return { reachable: true, modelPresent: true };
  }
}
