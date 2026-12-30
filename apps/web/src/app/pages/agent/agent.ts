import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AgentRun, purposeText } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

@Component({
  selector: 'app-agent',
  imports: [RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:1000px">
      <div class="page-head">
        <div>
          <h1>Workers</h1>
          <p class="sub">AI workers running on a local model. They research, then draft proposals, human tasks and questions for you to decide on. They have no authority of their own.</p>
        </div>
        <div class="row">
          <button (click)="nextStep()" [disabled]="store.busy() || !!store.runningRun() || store.queuedRuns().length > 0">Ask for the next step</button>
          <button (click)="togglePause()" [disabled]="store.busy()">{{ store.org()?.agentPaused ? 'Resume workers' : 'Pause workers' }}</button>
        </div>
      </div>

      @if (problems().length) {
        <section class="card warn">
          <div class="card-head"><h2>Needs attention</h2><button class="small" (click)="store.refreshHealth()">Check again</button></div>
          <ul class="list small">@for (p of problems(); track p) { <li>{{ p }}</li> }</ul>
        </section>
      }

      <div class="tabs" role="tablist" aria-label="Workers sections">
        <button role="tab" [attr.aria-selected]="tab() === 'now'" (click)="tab.set('now')">Now</button>
        <button role="tab" [attr.aria-selected]="tab() === 'history'" (click)="tab.set('history')">Run history <span class="faint">{{ history().length }}</span></button>
        <button role="tab" [attr.aria-selected]="tab() === 'setup'" (click)="tab.set('setup')">Setup &amp; limits</button>
      </div>

      @if (tab() === 'now') {
      <section class="card" [class.accent]="!!store.runningRun()">
        <div class="card-head"><h2>Now</h2><span class="chip" [class.good]="store.agentStatus() === 'working'" [class.warn]="store.agentStatus() === 'paused' || store.agentStatus() === 'offline'" [class.info]="store.agentStatus() === 'queued'">{{ store.agentStatus() }}</span></div>
        @if (store.runningRun(); as r) {
          <p><strong>{{ purpose(r) }}</strong> <span class="faint small">· started {{ r.startedAt | ago: store.now() }} · {{ r.creditsUsed | cr }} used · {{ r.steps.length }} steps</span></p>
          <p class="muted" style="margin-top:.4rem" aria-live="polite">{{ store.activity() || 'Working…' }}</p>
          <button class="danger small" style="margin-top:.6rem" (click)="cancel(r)">Cancel run</button>
        } @else if (store.org()?.agentPaused) {
          <p class="muted">Paused. Queued work waits until you resume.</p>
        } @else {
          <p class="muted">Idle. Workers start when you submit your profile, approve a proposal, reject a worker draft with feedback, verify a human task, answer its question, or ask for the next step.</p>
        }
        @if (store.queuedRuns().length) {
          <h3 class="small muted" style="margin:.9rem 0 .3rem">Queued</h3>
          <ul class="list small">@for (q of store.queuedRuns(); track q.id) { <li class="row between"><span>{{ purpose(q) }} <span class="faint">· {{ q.trigger }}</span></span><button class="ghost small" (click)="cancel(q)">Cancel</button></li> }</ul>
        }
      </section>

      } @else if (tab() === 'history') {
      <section class="card" aria-labelledby="runs">
        <div class="card-head"><h2 id="runs">Run history</h2></div>
        @if (history().length) {
          <ul class="list">
            @for (r of history(); track r.id) {
              <li>
                <button class="ghost run" (click)="toggle(r.id)" [attr.aria-expanded]="open() === r.id">
                  <span class="chip" [class.good]="r.state === 'completed'" [class.bad]="r.state === 'failed'" [class.warn]="r.state === 'blocked' || r.state === 'interrupted'">{{ r.state }}</span>
                  <strong>{{ purpose(r) }}</strong><span class="faint small">{{ r.trigger }}</span>
                  <span class="grow"></span><span class="small">{{ r.creditsUsed | cr }}</span><span class="faint small nowrap">{{ (r.endedAt ?? r.createdAt) | ago: store.now() }}</span>
                </button>
                @if (r.summary) { <p class="small pre" style="margin:.4rem 0 0 .2rem">{{ r.summary }}</p> }
                @if (r.blocker) { <p class="notice warn small" style="margin-top:.4rem">Blocker: {{ r.blocker }}</p> }
                @if (r.state === 'interrupted' || r.state === 'failed' || r.state === 'blocked' || r.state === 'cancelled') {
                  <button class="small" style="margin-top:.4rem" (click)="retry(r)" [disabled]="store.busy()">Retry</button>
                }
                @if (open() === r.id) {
                  <div class="table-wrap" style="margin-top:.6rem"><table>
                    <thead><tr><th>#</th><th>Step</th><th>Input</th><th>Result</th><th class="num">Credits</th></tr></thead>
                    <tbody>
                      @for (st of r.steps; track st.seq) {
                        <tr [class.refused]="st.status !== 'ok'">
                          <td class="faint">{{ st.seq }}</td><td><span class="chip">{{ st.kind }}</span></td>
                          <td class="small pre">{{ st.input }}</td><td class="small pre muted">{{ st.result }}</td><td class="num">{{ st.cost }}</td>
                        </tr>
                      } @empty { <tr><td colspan="5" class="muted">No steps recorded.</td></tr> }
                    </tbody>
                  </table></div>
                }
              </li>
            }
          </ul>
        } @else { <div class="empty"><p>No runs yet. Every search, page read, credit cost and output will be listed here.</p></div> }
      </section>

      } @else {
      <div class="grid cols-2">
        <section class="card" aria-labelledby="env">
          <div class="card-head"><h2 id="env">Environment</h2><button class="ghost small" (click)="store.refreshHealth()">Refresh</button></div>
          <ul class="list small">
            <li class="row between"><span>Ollama running locally</span><span class="chip" [class.good]="store.health()?.ollama?.ok" [class.bad]="store.health() && !store.health()!.ollama.ok">{{ store.health() ? (store.health()!.ollama.ok ? 'ok' : 'not running') : '…' }}</span></li>
            <li class="row between"><span>Model <code>{{ store.health()?.model ?? 'qwen3:14b' }}</code></span><span class="chip" [class.good]="store.health()?.modelPresent" [class.bad]="store.health() && !store.health()!.modelPresent">{{ store.health() ? (store.health()!.modelPresent ? 'downloaded' : 'missing') : '…' }}</span></li>
            <li class="row between"><span>Brave Search API key</span><span class="chip" [class.good]="store.health()?.brave?.configured" [class.warn]="store.health() && !store.health()!.brave.configured">{{ store.health() ? (store.health()!.brave.configured ? 'configured' : 'not set') : '…' }}</span></li>
          </ul>
        </section>
        <section class="card" aria-labelledby="limits">
          <div class="card-head"><h2 id="limits">Limits from your charter</h2><a routerLink="/settings" class="small">Charter →</a></div>
          <dl class="facts small">
            <dt>Costs</dt><dd>{{ rules().creditPrices.modelCall }} credits per model call · {{ rules().creditPrices.pageRead }} per page read · {{ rules().creditPrices.webSearch }} per search</dd>
            <dt>Per run</dt><dd>{{ rules().runCaps.toolCalls }} searches/page reads · {{ rules().runCaps.modelCalls }} model calls · {{ rules().runCaps.minutes }} min</dd>
            <dt>Searches per day</dt><dd>{{ rules().dailySearchCap }}</dd>
            <dt>Authority</dt><dd>None. Workers can't vote, approve, change rules or spend beyond a budget you approved. Web pages are treated as untrusted data.</dd>
          </dl>
        </section>
      </div>
      }
    </div>
  `,
  styles: `
    .run { width: 100%; padding: 0; justify-content: flex-start; gap: .6rem; color: var(--text); }
    tr.refused td { color: var(--warn); }
  `,
})
export class AgentPage {
  protected tab = signal<'now' | 'history' | 'setup'>('now');
  protected store = inject(Store);
  protected open = signal<string | null>(null);
  protected rules = computed(() => this.store.charter()!.rules);
  protected history = computed(() => this.store.runs().filter(r => r.state !== 'queued' && r.state !== 'running').reverse());
  protected problems = computed(() => {
    const h = this.store.health();
    if (!h) return [];
    const out: string[] = [];
    if (!h.ollama.ok) out.push('Ollama is not running. Open the Ollama app (or run "ollama serve").');
    else if (!h.modelPresent) out.push(`The model isn't downloaded yet. Run: ollama pull ${h.model}`);
    if (!h.brave.configured) out.push('Web search is off: add BRAVE_API_KEY=… to the .env file in the project folder and restart. Workers still run, but only from the model’s own knowledge, labeled as assumptions.');
    return out;
  });

  protected purpose(r: AgentRun) { return purposeText(r.purpose); }
  protected toggle(id: string) { this.open.set(this.open() === id ? null : id); }
  protected cancel(r: AgentRun) { void this.store.dispatch({ type: 'CancelAgentRun', runId: r.id }, 'Run cancelled.'); }
  protected retry(r: AgentRun) { void this.store.dispatch({ type: 'RetryAgentRun', runId: r.id }, 'Queued again.'); }
  protected nextStep() { void this.store.dispatch({ type: 'RequestNextStep' }, 'Workers will look for the next step.'); }
  protected togglePause() {
    const paused = !this.store.org()!.agentPaused;
    void this.store.dispatch({ type: 'SetAgentPaused', paused }, paused ? 'Workers paused. A running run stops at its next step.' : 'Workers resumed.');
  }
}
