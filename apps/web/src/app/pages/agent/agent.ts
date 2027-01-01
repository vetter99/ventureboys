import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AUTO_RUNS_PER_DAY, AgentRun, autoHold, purposeText, waitingOnOwners } from '@cw/domain';
import { Store } from '../../core/store';
import { usd } from '../settings/costs';
import { SHARED_PIPES } from '../../core/format';
import { WorkerTeam } from './team';
import { RunLog } from './run-log';

@Component({
  selector: 'app-agent',
  imports: [RouterLink, WorkerTeam, RunLog, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:1000px">
      <div class="page-head">
        <div>
          <h1>Your team</h1>
          <p class="sub">Your AI team. Local workers run free on this computer; Standard and Advanced workers use Claude once you connect it. They work on the venture by themselves, taking turns, and stop when something needs you. Give any worker a specific assignment to jump the line. They have no authority of their own.</p>
        </div>
        <div class="row">
          <button (click)="togglePause()" [disabled]="store.busy()">{{ store.org()?.agentPaused ? 'Resume the team' : 'Pause the team' }}</button>
        </div>
      </div>

      @if (problems().length) {
        <section class="card warn">
          <div class="card-head"><h2>Needs attention</h2><button class="small" (click)="store.refreshHealth()">Check again</button></div>
          <ul class="list small">@for (p of problems(); track p) { <li>{{ p }}</li> }</ul>
        </section>
      }

      <div class="tabs" role="tablist" aria-label="Your team sections">
        <button role="tab" [attr.aria-selected]="tab() === 'team'" (click)="tab.set('team')">Team <span class="faint">{{ store.workers().length }}</span></button>
        <button role="tab" [attr.aria-selected]="tab() === 'log'" (click)="tab.set('log')">Work log <span class="faint">{{ history().length }}</span></button>
        <button role="tab" [attr.aria-selected]="tab() === 'setup'" (click)="tab.set('setup')">Setup &amp; limits</button>
      </div>

      @if (tab() === 'team') {
      <section class="card" [class.accent]="!!store.runningRun()" aria-labelledby="now-h" style="margin-bottom:1rem">
        <div class="card-head"><h2 id="now-h">Right now</h2><span class="chip" [class.good]="store.agentStatus() === 'working'" [class.warn]="store.agentStatus() === 'paused' || store.agentStatus() === 'offline'" [class.info]="store.agentStatus() === 'queued'">{{ store.agentStatus() }}</span></div>
        @if (store.runningRun(); as r) {
          <p><strong>{{ store.workerName(r.workerId) }}</strong> is working on <strong>{{ purpose(r) }}</strong> <span class="faint small">· started {{ r.startedAt | ago: store.now() }}</span></p>
          @if (r.instruction) { <p class="small" style="margin-top:.2rem">Assignment: “{{ r.instruction }}”</p> }
          <app-run-log [run]="r" style="margin-top:.5rem" />
          <button class="danger small" style="margin-top:.8rem" (click)="cancel(r)">Stop this work</button>
        } @else if (store.org()?.agentPaused) {
          <p class="muted">Paused. Queued work waits until you resume.</p>
        } @else {
          <p class="muted">{{ holdText() }}</p>
          @if (hold() === 'waiting') {
            <div class="row small" style="flex-wrap:wrap; gap:.4rem .9rem; margin-top:.5rem">
              @if (waiting().votes) { <a routerLink="/proposals">{{ waiting().votes }} vote{{ waiting().votes === 1 ? '' : 's' }} →</a> }
              @if (waiting().questions) { <a routerLink="/tasks">{{ waiting().questions }} question{{ waiting().questions === 1 ? '' : 's' }} →</a> }
              @if (waiting().tasks) { <a routerLink="/tasks">{{ waiting().tasks }} human task{{ waiting().tasks === 1 ? '' : 's' }} →</a> }
            </div>
          }
        }
        @if (store.queuedRuns().length) {
          <h3 class="small muted" style="margin:1rem 0 .3rem">Up next</h3>
          <ul class="list small">
            @for (q of store.queuedRuns(); track q.id) {
              <li class="row between" style="align-items:flex-start">
                <span><strong>{{ store.workerName(q.workerId, false) }}</strong> · {{ purpose(q) }} <span class="faint">· {{ q.trigger }}</span>
                  @if (q.assignedBecause) { <span class="faint" style="display:block">{{ q.assignedBecause }}</span> }</span>
                <button class="ghost small" (click)="cancel(q)">Cancel</button>
              </li>
            }
          </ul>
        }
      </section>

      <app-worker-team />

      <section class="card" aria-labelledby="recent-h" style="margin-top:1rem">
        <div class="card-head"><h2 id="recent-h">Recent work</h2>@if (history().length > 5) { <button class="ghost small" (click)="tab.set('log')">Full work log →</button> }</div>
        @if (history().length) {
          <ul class="list">
            @for (r of history().slice(0, 5); track r.id) {
              <li>
                <div class="row small" style="flex-wrap:wrap; gap:.4rem .6rem">
                  <strong>{{ store.workerName(r.workerId) }}</strong><span>{{ purpose(r) }}</span>
                  <span class="chip" [class.good]="r.state === 'completed'" [class.bad]="r.state === 'failed'" [class.warn]="r.state === 'blocked' || r.state === 'interrupted'">{{ stateText(r) }}</span>
                  <span class="grow"></span><span class="faint nowrap">{{ (r.endedAt ?? r.createdAt) | ago: store.now() }}</span>
                </div>
                @if (headline(r); as h) { <p class="small muted" style="margin:.3rem 0 0">{{ h }}</p> }
                <button class="ghost small" style="margin-top:.2rem; padding-left:0" (click)="openInLog(r)">See what they did →</button>
              </li>
            }
          </ul>
        } @else { <div class="empty"><p>No work yet. Everything your workers do will be listed here, with who did it and what they found.</p></div> }
      </section>

      } @else if (tab() === 'log') {
      <section class="card" aria-labelledby="log-h">
        <div class="card-head"><h2 id="log-h">Work log</h2></div>
        @if (filters().length > 1) {
          <div class="row" role="group" aria-label="Show work by" style="flex-wrap:wrap; gap:.4rem; margin-bottom:.9rem">
            <button class="small" [class.ghost]="who() !== 'all'" (click)="who.set('all')">Everyone</button>
            @for (f of filters(); track f.id) { <button class="small" [class.ghost]="who() !== f.id" (click)="who.set(f.id)">{{ f.label }}</button> }
          </div>
        }
        @if (logRuns().length) {
          <ul class="list">
            @for (r of logRuns(); track r.id) {
              <li>
                <button class="ghost run" (click)="toggle(r.id)" [attr.aria-expanded]="open() === r.id">
                  <span class="chip" [class.good]="r.state === 'completed'" [class.bad]="r.state === 'failed'" [class.warn]="r.state === 'blocked' || r.state === 'interrupted'">{{ stateText(r) }}</span>
                  <strong>{{ store.workerName(r.workerId) }}</strong><span>{{ purpose(r) }}</span>
                  <span class="grow"></span>@if (r.costUsd) { <span class="chip small nowrap" title="Claude spend for this run">{{ usd(r.costUsd) }}</span> } @else { <span class="faint small nowrap">Free</span> }<span class="faint small nowrap">{{ (r.endedAt ?? r.createdAt) | ago: store.now() }}</span>
                </button>
                <p class="faint small" style="margin:.2rem 0 0 .2rem">{{ r.trigger }}</p>
                @if (r.summary) { <p class="small pre" style="margin:.4rem 0 0 .2rem">{{ r.summary }}</p> }
                @if (r.blocker) { <p class="notice warn small" style="margin-top:.4rem"><span>Problem: {{ r.blocker }}</span></p> }
                @if (r.state === 'interrupted' || r.state === 'failed' || r.state === 'blocked' || r.state === 'cancelled') {
                  <button class="small" style="margin-top:.4rem" (click)="retry(r)" [disabled]="store.busy()">Retry</button>
                }
                @if (open() === r.id) {
                  <div style="margin-top:.7rem"><app-run-log [run]="r" /></div>
                  <button class="ghost small" style="margin-top:.5rem; padding-left:0" (click)="tech.set(tech() === r.id ? null : r.id)" [attr.aria-expanded]="tech() === r.id">{{ tech() === r.id ? 'Hide' : 'Show' }} technical details</button>
                  @if (tech() === r.id) {
                    <div class="table-wrap" style="margin-top:.4rem"><table>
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
                }
              </li>
            }
          </ul>
        } @else { <div class="empty"><p>No work yet. Every search, page read, credit cost and result will be listed here.</p></div> }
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
  protected tab = signal<'team' | 'log' | 'setup'>('team');
  protected tech = signal<string | null>(null);
  protected who = signal<string>('all');
  protected store = inject(Store);
  protected open = signal<string | null>(null);
  protected rules = computed(() => this.store.charter()!.rules);
  protected history = computed(() => this.store.runs().filter(r => r.state !== 'queued' && r.state !== 'running').reverse());
  /** Filter buttons: every worker who has done work (including ones let go), plus general staff. */
  protected filters = computed(() => {
    const ids = [...new Set(this.history().map(r => r.workerId ?? 'staff'))];
    return ids.map(id => ({ id, label: id === 'staff' ? 'General staff' : this.store.workerName(id, false) }));
  });
  protected logRuns = computed(() => (this.who() === 'all' ? this.history() : this.history().filter(r => (r.workerId ?? 'staff') === this.who())));
  protected usd = usd;
  protected hold = computed(() => autoHold(this.store.state(), this.store.now()));
  protected waiting = computed(() => waitingOnOwners(this.store.state()));
  protected holdText = computed(() => {
    switch (this.hold()) {
      case 'paused': return 'The team is paused. Waiting work starts again when you resume.';
      case 'no_venture': return 'Nobody is working right now. Once you have a venture, the team works on it by itself. You can still give a worker an assignment.';
      case 'no_team': return 'Nobody is hired yet. Hire a worker below and the team starts working by itself.';
      case 'waiting': return 'The team is waiting on you before it moves on:';
      case 'stuck': return 'The last piece of work ran into a problem, so the team stopped. Check the Work log and retry it, or give a worker an assignment.';
      case 'staffing': return 'Your venture is chosen. Pick its team and press Start work; nothing runs on it until then.';
      case 'spend_cap': return 'Daily spend cap reached, resumes tomorrow. Only hosted workers are on the team right now; hire a Local worker or raise the cap in Settings → Models to keep going today.';
      case 'not_connected': return 'Claude isn\u2019t connected, so the hosted workers are waiting. Connect it in Settings → Models, or hire a Local worker.';
      case 'hosted_limit': return 'The hosted workers did their automatic turns for today. Assignments still run, and Local workers keep going.';
      case 'daily_limit': return `The team did its ${AUTO_RUNS_PER_DAY} turns for today and picks up again tomorrow. Assignments still run.`;
      default: return 'Nobody is working right now.';
    }
  });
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
  protected stateText(r: AgentRun) {
    return ({ completed: 'Done', blocked: 'Stuck', failed: 'Failed', interrupted: 'Interrupted', cancelled: 'Stopped', running: 'Working', queued: 'Waiting' } as Record<string, string>)[r.state] ?? r.state;
  }
  /** First line of the worker's own summary, without the tally we append. */
  protected headline(r: AgentRun) { return (r.summary ?? '').split('\n\nRecorded:')[0].split('\n')[0].slice(0, 220); }
  protected openInLog(r: AgentRun) { this.who.set('all'); this.open.set(r.id); this.tab.set('log'); }
  protected toggle(id: string) { this.open.set(this.open() === id ? null : id); }
  protected cancel(r: AgentRun) { void this.store.dispatch({ type: 'CancelAgentRun', runId: r.id }, 'Run cancelled.'); }
  protected retry(r: AgentRun) { void this.store.dispatch({ type: 'RetryAgentRun', runId: r.id }, 'Queued again.'); }
  protected togglePause() {
    const paused = !this.store.org()!.agentPaused;
    void this.store.dispatch({ type: 'SetAgentPaused', paused }, paused ? 'Team paused. Current work stops at its next step.' : 'Team resumed.');
  }
}
