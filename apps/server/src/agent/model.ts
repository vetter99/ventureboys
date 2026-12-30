import { config } from '../config';

export interface ToolCall {
  function: { name: string; arguments: Record<string, unknown> | string };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: ToolCall[];
  tool_name?: string;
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
}

export class ModelError extends Error {
  constructor(public readonly kind: 'unreachable' | 'missing_model' | 'bad_response', message: string) {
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
        signal: opts.signal ? AbortSignal.any([opts.signal, AbortSignal.timeout(300_000)]) : AbortSignal.timeout(300_000),
        body: JSON.stringify({
          model: config.model,
          messages,
          tools: opts.tools,
          format: opts.format,
          stream: false,
          think: false,
          options: { num_ctx: config.numCtx, temperature: 0.4 },
        }),
      });
    } catch (e) {
      if ((e as Error).name === 'TimeoutError') throw new ModelError('bad_response', 'The model took longer than 5 minutes to answer. Plugging in the Mac usually speeds it up a lot.');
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
