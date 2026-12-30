import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FOUNDING_TITLES, STAGE_LABELS, STAGE_ORDER, purposeText } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

interface Item { kind: string; title: string; link: string; query?: Record<string, string>; }
interface NextAction { text: string; detail?: string; cta: string; link: string; query?: Record<string, string | undefined>; }

/** Deliberately minimal: the venture, the one next action, what's waiting, and the workers in one line. */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page narrow">
      <h1 class="sr-only">Dashboard</h1>

      @if (store.activeVenture(); as v) {
        <a class="card venture" routerLink="/venture">
          <div class="row between">
            <span class="faint small">Venture</span>
            <span class="chip accent">{{ stageLabels[v.stage] }}</span>
          </div>
          <h2>{{ v.name }}</h2>
          <p class="idea">{{ v.hypothesis }}</p>
          <div class="stepper" aria-label="Stage">
            @for (st of stageOrder; track st; let i = $index) {
              <div class="step" [class.done]="i < stageIndex()" [class.current]="i === stageIndex()">{{ stageLabels[st] }}</div>
            }
          </div>
        </a>
      } @else {
        <a class="card venture empty-venture" routerLink="/venture">
          <span class="faint small">Venture</span>
          <h2>No venture yet</h2>
          <p class="muted">{{ candidates() ? candidates() + ' idea' + (candidates() === 1 ? '' : 's') + ' in the pool. Vote to choose one.' : 'Pick one idea to pursue. Everything else organizes around it.' }}</p>
        </a>
      }

      <section class="card accent next" aria-labelledby="next">
        <h2 id="next" class="small muted">Next</h2>
        <p class="lead">{{ next().text }}</p>
        @if (next().detail) { <p class="muted small">{{ next().detail }}</p> }
        <div><a class="btn primary" [routerLink]="next().link" [queryParams]="next().query ?? null">{{ next().cta }}</a></div>
      </section>

      @if (waiting().length > 1) {
        <section class="card" aria-labelledby="waiting">
          <h2 id="waiting" class="small muted" style="margin-bottom:.4rem">Also waiting on you</h2>
          <ul class="list">
            @for (d of waiting().slice(1, 6); track d.link + d.title) {
              <li><a class="item" [routerLink]="d.link" [queryParams]="d.query ?? null"><span class="chip">{{ d.kind }}</span><span class="grow">{{ d.title }}</span><span aria-hidden="true">→</span></a></li>
            }
          </ul>
        </section>
      }

      <a class="workers row" routerLink="/workers">
        <span class="dot" [class.on]="store.agentStatus() === 'working'" [class.warn]="store.agentStatus() === 'paused' || store.agentStatus() === 'offline'" aria-hidden="true"></span>
        <span><strong>Workers:</strong> {{ workerLine() }}</span>
        <span class="grow"></span><span class="faint small">{{ store.credits().available | cr }} available</span>
      </a>
    </div>
  `,
  styles: `
    .narrow { max-width: 760px; gap: 1rem; }
    a.card { color: inherit; text-decoration: none; display: flex; flex-direction: column; gap: .5rem; }
    a.card:hover { border-color: var(--border-strong); }
    .venture h2 { font-size: 1.5rem; }
    .idea { font-size: 1.02rem; color: var(--text-2); }
    .venture .stepper { margin-top: .4rem; }
    .next { display: flex; flex-direction: column; gap: .6rem; }
    .lead { font-size: 1.05rem; }
    .workers { color: var(--text-2); padding: .4rem .2rem; text-decoration: none; }
    .workers:hover { color: var(--text); text-decoration: none; }
    .dot { width: .6rem; height: .6rem; border-radius: 50%; background: var(--text-3); flex: none; }
    .dot.on { background: var(--good); box-shadow: 0 0 0 3px var(--good-soft); }
    .dot.warn { background: var(--warn); }
  `,
})
export class DashboardPage {
  protected store = inject(Store);
  protected stageLabels = STAGE_LABELS;
  protected stageOrder = STAGE_ORDER;

  protected stageIndex = computed(() => {
    const v = this.store.activeVenture();
    if (!v) return -1;
    const st = v.stage === 'PAUSED' ? v.stageBeforePause : v.stage;
    return st ? STAGE_ORDER.indexOf(st) : -1;
  });

  protected candidates = computed(() => (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').length);
  private openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);

  protected waiting = computed<Item[]>(() => {
    const out: Item[] = [];
    for (const p of this.store.openProposals()) out.push({ kind: 'Vote', title: p.title, link: `/proposals/${p.id}` });
    for (const p of this.store.drafts()) out.push({ kind: 'Draft', title: p.title, link: `/proposals/${p.id}` });
    for (const t of this.store.tasksToVerify()) out.push({ kind: 'Verify', title: t.title, link: '/tasks', query: { tab: 'progress' } });
    for (const q of this.store.openQuestions()) out.push({ kind: 'Question', title: q.prompt, link: '/tasks', query: { view: 'questions' } });
    return out;
  });

  protected workerLine = computed(() => {
    const r = this.store.runningRun();
    if (r) return `${purposeText(r.purpose)}. ${this.store.activity() || 'Working…'}`;
    const s = this.store.agentStatus();
    if (s === 'paused') return 'paused';
    if (s === 'offline') return 'offline (see the Workers page)';
    if (s === 'queued') return 'starting soon';
    const last = [...this.store.runs()].reverse().find(x => x.endedAt);
    return last ? `idle · last: ${purposeText(last.purpose).toLowerCase()} (${last.state})` : 'idle';
  });

  protected next = computed<NextAction>(() => {
    const s = this.store.state();
    const profileTask = s.humanTasks.find(t => t.special === 'founder_profile' && t.state === 'claimed');
    if (profileTask) return { text: 'Complete your founder profile.', detail: 'Your first human task. The workers start looking for opportunities from it.', cta: 'Complete profile', link: '/tasks', query: { tab: 'progress' } };
    if (!this.store.foundingComplete()) {
      const open = this.waiting().find(x => x.kind === 'Vote' || x.kind === 'Draft');
      if (open) return { text: `Vote: ${open.title}`, cta: 'Vote', link: open.link };
      const left = this.store.foundingLeft();
      return { text: `Founding decision ${4 - left.length + 1} of 4: ${FOUNDING_TITLES[left[0]]}`, detail: 'Four quick decisions set the direction. Workers start on ventures once they are all decided.', cta: 'Continue founding', link: '/founding' };
    }
    const w = this.waiting()[0];
    if (w) {
      const verb: Record<string, string> = { Vote: 'Vote', Draft: 'Review', Verify: 'Review evidence', Question: 'Answer' };
      return { text: `${w.kind === 'Draft' ? 'Review the draft' : w.kind === 'Vote' ? 'Vote on' : w.kind === 'Verify' ? 'Verify evidence for' : 'Answer'}: ${w.title}`, cta: verb[w.kind] ?? 'Open', link: w.link, query: w.query };
    }
    const v = this.store.activeVenture();
    const open = this.store.activeTasks().find(t => t.special !== 'founder_profile');
    if (open) return { text: `Do the human task: ${open.title}`, detail: 'Real conversations are the strongest evidence a venture can get.', cta: 'Open task', link: '/tasks' };
    if (this.store.org()?.agentPaused && this.store.queuedRuns().length) return { text: `The workers are paused with ${this.store.queuedRuns().length} job${this.store.queuedRuns().length === 1 ? '' : 's'} waiting.`, cta: 'Resume workers', link: '/workers' };
    if (this.store.runningRun() || this.store.queuedRuns().length) return { text: 'The workers are on it. Nothing needs you right now.', cta: 'Watch the workers', link: '/workers' };
    const ballot = this.openBallot();
    if (!v && ballot) {
      const voted = ballot.ballots.some(x => x.memberId === this.store.founder()?.id);
      return { text: voted ? `Idea vote #${ballot.number} is open. Waiting on the other owners.` : `Vote on the ${ballot.round === 2 ? 'runoff' : 'idea vote'}: ${ballot.candidateIds.length} candidates.`, cta: voted ? 'View vote' : 'Vote', link: '/venture' };
    }
    if (!v) return { text: this.candidates() ? `Choose the venture: ${this.candidates()} idea${this.candidates() === 1 ? '' : 's'} in the pool.` : 'Choose the venture: start the idea pool.', detail: 'Add your own ideas or let workers generate them, then open the idea vote.', cta: 'Open idea pool', link: '/venture' };
    return { text: `Keep ${v.name} moving.`, detail: 'Ask the workers for the next step, or propose one yourself.', cta: 'Open Venture', link: '/venture' };
  });
}
