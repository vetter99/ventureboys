import { ModelTier, tierDef } from '@cw/domain';
import { Store } from '../store';
import { AnthropicProvider, LocalOllamaProvider, ModelProvider, anthropicClient } from './model';

const KEY = 'anthropic-api-key';

/**
 * D60: one place that knows which provider runs each tier, and holds the Claude credentials.
 * The API key lives only in the server's database; the browser only ever learns "connected" and the last 4 characters.
 */
export class ModelHub {
  readonly local = new LocalOllamaProvider();
  private hosted = new Map<ModelTier, AnthropicProvider>();

  constructor(private store: Store) {}

  private apiKey(): string | null {
    return this.store.db.getSecret(KEY);
  }

  forTier(tier: ModelTier): ModelProvider {
    const def = tierDef(tier);
    if (def.provider === 'ollama') return this.local;
    let p = this.hosted.get(tier);
    if (!p) {
      p = new AnthropicProvider(def.model, def.effort ?? 'medium', () => anthropicClient({ apiKey: this.apiKey() }));
      this.hosted.set(tier, p);
    }
    return p;
  }

  /** What the Settings page may see. Never the key itself. */
  status() {
    const key = this.apiKey();
    const envKey = process.env['ANTHROPIC_API_KEY'];
    return {
      source: key ? 'saved_key' : envKey ? 'env_key' : 'sign_in_or_none',
      keyLast4: key ? key.slice(-4) : envKey ? envKey.slice(-4) : null,
    } as const;
  }

  saveKey(key: string) {
    const k = key.trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) throw new Error('That doesn\u2019t look like an Anthropic API key (it starts with sk-ant-).');
    this.store.db.setSecret(KEY, k);
  }

  forgetKey() {
    this.store.db.deleteSecret(KEY);
  }

  /** One tiny call on the Standard tier. */
  async test() {
    return (this.forTier('standard') as AnthropicProvider).test();
  }
}
