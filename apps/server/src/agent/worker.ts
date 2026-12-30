import { spawn, ChildProcess } from 'node:child_process';
import { Store } from '../store';
import { ModelProvider } from './model';
import { runAgent } from './runtime';

/** Runs queued agent runs one at a time, in order. Nothing runs when the queue is empty or the agent is paused. */
export class Worker {
  private looping = false;
  private current: { runId: string; abort: AbortController } | null = null;

  constructor(private store: Store, private model: ModelProvider) {}

  poke() {
    if (!this.looping) void this.loop();
  }

  abortCurrent() {
    this.current?.abort.abort();
  }

  private async loop() {
    this.looping = true;
    try {
      for (;;) {
        const s = this.store.state;
        if (!s.organization || s.organization.agentPaused) break;
        if (s.agentRuns.some(r => r.state === 'running')) break;
        const next = s.agentRuns.find(r => r.state === 'queued');
        if (!next) break;
        try {
          this.store.dispatch({ type: 'StartAgentRun', runId: next.id });
        } catch {
          break;
        }
        const abort = new AbortController();
        this.current = { runId: next.id, abort };
        const awake = keepAwake();
        try {
          await runAgent(this.store, this.model, next.id, abort.signal);
        } finally {
          awake?.kill();
          this.current = null;
        }
      }
    } finally {
      this.looping = false;
    }
  }
}

/**
 * macOS: prevent idle sleep only while a run is in progress (like a download),
 * so a run isn't cut off when the Mac dozes. Released as soon as the run ends,
 * and automatically if this server exits (-w).
 */
function keepAwake(): ChildProcess | null {
  if (process.platform !== 'darwin') return null;
  try {
    const p = spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
    p.on('error', () => undefined);
    return p;
  } catch {
    return null;
  }
}
