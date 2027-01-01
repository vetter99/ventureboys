import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ACHIEVEMENTS, AgentRun, jobTitle, STAGE_LABELS, autoHold, proofCriteria, proofStatus, purposeText } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';
import { holdMessage } from '../../core/team-status';
import { Working } from '../agent/working';
import { CompanyCosts } from '../settings/costs';
import { lockedDown } from '../product/product';

/**
 * D64: the one place you land once the venture is underway. Status, what needs you
 * (actionable right here), the product, what the team is doing, and progress.
 */
@Component({
  selector: 'app-home',
  imports: [RouterLink, FormsModule, Working, CompanyCosts, ...SHARED_PIPES],
  template: `
    <div class="page home">
      @if (store.activeVenture(); as v) {
        <header class="head">
          <p class="eyebrow">Current venture</p>
          <div class="row" style="gap:.6rem; flex-wrap:wrap">
            <h1>{{ v.name }}</h1>
            <span class="chip accent">{{ stageLabels[v.stage] }}</span>
            <a class="small" routerLink="/records/venture">Venture details →</a>
          </div>
          <p class="muted idea">{{ v.hypothesis }}</p>
          <div class="status">
            @if (busy()) { <app-working /> }
            @else {
              <p class="small muted"><span class="dot" aria-hidden="true"></span>{{ holdText() }}
                @if (hold() === 'paused') { <button class="small primary" style="margin-left:.5rem" [disabled]="store.busy()" (click)="resume()">Resume the team</button> }
                @if (hold() === 'stuck') { <a class="small" routerLink="/team">Open Team →</a> }
              </p>
            }
          </div>
        </header>

        <div class="grid">
          <div class="col">
            <section class="card" aria-labelledby="needs-h">
              <div class="card-head"><h2 id="needs-h">Needs you</h2>
                @if (needCount()) { <span class="chip warn">{{ needCount() }}</span> }
              </div>
              @if (!needCount()) {
                <p class="muted small">Nothing needs you right now. The team keeps going on its own.</p>
              }
              <ul class="list needs">
                @for (p of store.openProposals(); track p.id) {
                  <li>
                    <div class="row between" style="gap:.5rem; align-items:flex-start">
                      <span><span class="chip">Vote</span> <strong>{{ p.title }}</strong></span>
                      <a class="small" [routerLink]="['/records/decisions', p.id]">Details</a>
                    </div>
                    @if (p.summary) { <p class="small muted clip">{{ p.summary }}</p> }
                    <div class="row" style="gap:.4rem">
                      @if (myVote(p.id); as c) { <span class="small faint">You voted {{ c }}. You can change it.</span> }
                      <button class="small primary" [disabled]="store.busy() || myVote(p.id) === 'approve'" (click)="vote(p.id, 'approve')">Approve</button>
                      <button class="small" [disabled]="store.busy() || myVote(p.id) === 'reject'" (click)="vote(p.id, 'reject')">Reject</button>
                    </div>
                  </li>
                }
                @for (p of store.drafts(); track p.id) {
                  <li class="row between"><span><span class="chip">Draft</span> {{ p.title }}</span><a class="btn small" [routerLink]="['/records/decisions', p.id]">Review</a></li>
                }
                @for (q of store.openQuestions(); track q.id) {
                  <li>
                    <p><span class="chip">Question</span> {{ q.prompt }}</p>
                    @if (q.options.length) {
                      <div class="row" style="gap:.4rem; flex-wrap:wrap">
                        @for (o of q.options; track o) { <button class="small" [disabled]="store.busy()" (click)="answer(q.id, o)">{{ o }}</button> }
                      </div>
                    }
                    <div class="row" style="gap:.4rem; align-items:flex-end">
                      <textarea rows="1" [(ngModel)]="answers[q.id]" [name]="'a' + q.id" [placeholder]="q.options.length ? 'Or in your own words' : 'Your answer'" [attr.aria-label]="'Answer: ' + q.prompt"></textarea>
                      <button class="small" [disabled]="store.busy() || !answers[q.id]?.trim()" (click)="answer(q.id, answers[q.id])">Send</button>
                    </div>
                  </li>
                }
                @for (t of store.tasksToVerify(); track t.id) {
                  <li class="row between"><span><span class="chip">Verify</span> {{ t.title }}</span><a class="btn small" routerLink="/tasks" [queryParams]="{ tab: 'progress' }">Review evidence</a></li>
                }
                @for (t of openTasks(); track t.id) {
                  <li class="row between"><span><span class="chip">Human task</span> {{ t.title }}</span><a class="btn small" routerLink="/tasks">Open</a></li>
                }
              </ul>
            </section>

            <section class="card" aria-labelledby="prod-h">
              <div class="card-head"><h2 id="prod-h">Product</h2>
                @if (latest()) { <a class="small" routerLink="/product">Full view →</a> }
              </div>
              @if (latest(); as b) {
                <iframe class="preview" title="Latest build of the product" sandbox="allow-scripts allow-forms allow-modals" [srcdoc]="doc()"></iframe>
                <p class="small faint">Version {{ builds().length }} · {{ b.at | ago: later(store.now(), b.at) }}@if (building()) { · a new version is being built }</p>
                <div class="row" style="gap:.4rem; align-items:flex-end">
                  <textarea rows="2" [(ngModel)]="changes" name="changes" placeholder="Ask for changes, e.g. make the questions harder" aria-label="Ask for changes"></textarea>
                  <button class="small" [disabled]="store.busy() || !changes.trim()" (click)="ask()">Ask</button>
                </div>
              } @else {
                <p class="muted small">{{ building() ? 'Your team is building the first version.' : 'No version yet.' }}</p>
                @if (!building()) { <div><button class="primary small" [disabled]="store.busy()" (click)="build()">Build the first version</button></div> }
              }
            </section>
          </div>

          <div class="col">
            @if (lead(); as l) {
            <section class="card ask" aria-labelledby="ask-h">
              <div class="card-head"><h2 id="ask-h">Ask team lead</h2></div>
              <p class="small muted">{{ l.name }}, your Team Lead, answers here or hands it to the right teammate.</p>
              <form class="row" style="gap:.4rem; align-items:flex-end" (ngSubmit)="askLead()">
                <textarea rows="2" maxlength="600" [(ngModel)]="question" name="question" placeholder="e.g. Why did the last build fail? Or: make the quiz harder on bunker shots." aria-label="Ask team lead"></textarea>
                <button type="submit" class="small primary" [disabled]="store.busy() || !question.trim()">Ask</button>
              </form>
              @if (thread().length) {
                <ul class="list thread">
                  @for (t of thread(); track t.run.id) {
                    <li>
                      <p class="small"><span class="faint">You · {{ t.run.createdAt | ago: later(store.now(), t.run.createdAt) }}</span><br />{{ t.run.instruction }}</p>
                      <div class="reply small">
                        <span class="faint">Team lead</span>
                        @if (t.run.state === 'queued') { <p class="muted">Waiting its turn{{ t.ahead ? ' (after the current job)' : '' }}…</p> }
                        @else if (t.run.state === 'running') { <p class="muted">Thinking…</p> }
                        @else if (t.run.reply) { <p class="pre">{{ t.run.reply }}</p> }
                        @else { <p class="muted">{{ t.run.blocker || firstLine(t.run.summary) || 'No answer this time. Try asking again.' }}</p> }
                        @for (d of t.handed; track d.id) {
                          <p class="handed">→ {{ store.workerName(d.workerId, false) }}: {{ d.instruction || purpose(d) }} <span class="faint">· {{ handedState(d) }}</span></p>
                        }
                      </div>
                    </li>
                  }
                </ul>
              }
            </section>
            }
            <section class="card" aria-labelledby="team-h">
              <div class="card-head"><h2 id="team-h">Team</h2><a class="small" routerLink="/team">Team →</a></div>
              <ul class="list small">
                @for (w of team(); track w.id) {
                  <li>
                    <div class="row between"><strong>{{ w.name }}</strong><span class="chip" [class.good]="w.status === 'Working now'">{{ w.status }}</span></div>
                    <span class="faint">{{ w.job }}</span>
                    @if (w.last) { <p class="muted clip">{{ w.last }}</p> }
                  </li>
                } @empty { <li class="muted">Nobody is on the team yet.</li> }
              </ul>
              @if (recent().length) {
                <h3 class="small muted" style="margin:.9rem 0 .3rem">Lately</h3>
                <ul class="list small">
                  @for (r of recent(); track r.id) {
                    <li><span class="faint">{{ r.endedAt | ago: later(store.now(), r.endedAt!) }}</span> · <strong>{{ store.workerName(r.workerId, false) }}</strong> · {{ purpose(r) }}<span class="faint"> · {{ r.state === 'completed' ? 'done' : r.state }}</span></li>
                  }
                </ul>
              }
            </section>

            <section class="card" aria-labelledby="prog-h">
              <div class="card-head"><h2 id="prog-h">Progress</h2></div>
              @if (proof(); as pr) {
                <p class="small"><strong>Proof goal:</strong> {{ pr.confirmed }} of {{ pr.goal.confirmations }} confirmations · {{ pr.committed }} of {{ pr.goal.commitments }} commitments · {{ pr.talked }} of {{ pr.goal.conversations }} conversations</p>
                <div class="bar" role="progressbar" [attr.aria-valuenow]="pr.confirmed" aria-valuemin="0" [attr.aria-valuemax]="pr.goal.confirmations" aria-label="Confirmations toward the proof goal"><span [style.width.%]="proofPct()"></span></div>
                <p class="small faint">Success: {{ criteria()?.success }}.</p>
              }
              @if (nextAchievement(); as a) {
                <p class="small" style="margin-top:.6rem"><strong>Next achievement:</strong> {{ a.name }} <span class="muted">({{ a.description }})</span></p>
              }
              <div style="margin-top:.6rem"><app-company-costs [compact]="true" /></div>
            </section>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .home { max-width: 1180px; gap: 1.1rem; }
    .head h1 { font-size: 1.6rem; }
    .eyebrow { font-size: .72rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--text-3); margin-bottom: .25rem; }
    .idea { margin-top: .3rem; max-width: 70ch; }
    .status { margin-top: .6rem; }
    .dot { display: inline-block; width: .5rem; height: .5rem; border-radius: 50%; background: var(--text-3); margin-right: .45rem; vertical-align: middle; }
    .grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
    .col { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
    .needs > li { display: flex; flex-direction: column; gap: .4rem; }
    .clip { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    textarea { flex: 1; min-width: 0; resize: vertical; min-height: 2.5rem; }
    .preview { width: 100%; height: 420px; border: 1px solid var(--border); border-radius: 8px; background: #fff; }
    .bar { height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; margin: .35rem 0; }
    .bar span { display: block; height: 100%; background: var(--accent); }
    .chip.good { color: var(--good); }
    .thread > li { display: flex; flex-direction: column; gap: .35rem; }
    .reply { border-left: 2px solid var(--accent); padding-left: .7rem; }
    .reply p { margin: .15rem 0 0; }
    .pre { white-space: pre-wrap; }
    .handed { color: var(--text-2); }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .preview { height: 340px; } }
  `,
})
export class HomePage {
  protected store = inject(Store);
  private sanitizer = inject(DomSanitizer);
  protected stageLabels = STAGE_LABELS;
  protected answers: Record<string, string> = {};
  protected changes = '';
  protected question = '';

  protected lead = computed(() => this.store.workers().find(w => w.job === 'team_lead') ?? null);
  /** The last few things owners asked the team lead, newest first, with the work it handed out. */
  protected thread = computed(() => {
    const runs = this.store.runs();
    return runs.filter(r => r.purpose === 'lead_request').slice(-3).reverse()
      .map(run => ({ run, ahead: run.state === 'queued' && !!this.store.runningRun(), handed: runs.filter(x => x.delegatedFrom === run.id) }));
  });

  protected hold = computed(() => autoHold(this.store.state(), this.store.now()));
  protected holdText = computed(() => holdMessage(this.hold()));
  protected busy = computed(() => !!this.store.runningRun() || (this.store.queuedRuns().length > 0 && !this.store.org()?.agentPaused));

  protected openTasks = computed(() => this.store.activeTasks().filter(t => t.special !== 'founder_profile'));
  protected needCount = computed(() => this.store.decisionCount() + this.openTasks().length);

  private myId = computed(() => this.store.founder()?.id ?? null);
  protected myVote(proposalId: string) {
    return this.store.state().votes.find(v => v.proposalId === proposalId && v.memberId === this.myId())?.choice ?? null;
  }

  protected builds = computed(() => {
    const v = this.store.activeVenture();
    return v ? (this.store.state().builds ?? []).filter(b => b.ventureId === v.id) : [];
  });
  protected latest = computed(() => this.builds().at(-1) ?? null);
  protected doc = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(lockedDown(this.latest()?.html ?? '')));
  protected building = computed(() => this.store.runs().some(r => r.purpose === 'build' && (r.state === 'queued' || r.state === 'running')));

  private finished = computed(() => this.store.runs().filter(r => r.endedAt && r.state !== 'queued' && r.state !== 'running').reverse());
  protected recent = computed(() => this.finished().slice(0, 5));
  protected team = computed(() => {
    const running = this.store.runningRun();
    const queued = this.store.queuedRuns();
    return this.store.workers().map(w => {
      const last = this.finished().find(r => r.workerId === w.id);
      const status = running?.workerId === w.id ? 'Working now' : queued.some(q => q.workerId === w.id) ? 'Up next' : 'Idle';
      return { id: w.id, name: w.name, job: jobTitle(w.job), status, last: last ? this.headline(last) : '' };
    });
  });

  protected proof = computed(() => { const v = this.store.activeVenture(); return v ? proofStatus(this.store.state(), v.id) : null; });
  protected criteria = computed(() => { const p = this.proof(); return p ? proofCriteria(p.goal) : null; });
  protected proofPct = computed(() => { const p = this.proof(); return p && p.goal.confirmations ? Math.min(100, (p.confirmed / p.goal.confirmations) * 100) : 0; });
  protected nextAchievement = computed(() => {
    const have = new Set(this.store.state().achievements.filter(a => a.memberId === this.myId()).map(a => a.key));
    return ACHIEVEMENTS.find(a => !a.locked && !have.has(a.key)) ?? null;
  });

  protected purpose(r: AgentRun) { return purposeText(r.purpose); }
  private headline(r: AgentRun) { return (r.summary ?? '').split('\n\nRecorded:')[0].split('\n')[0].slice(0, 200); }

  protected vote(proposalId: string, choice: 'approve' | 'reject') {
    void this.store.dispatch({ type: 'CastVote', proposalId, choice, feedback: null }, choice === 'approve' ? 'Approved.' : 'Rejected.');
  }
  protected async answer(questionId: string, text: string | undefined) {
    if (!text?.trim()) return;
    if (await this.store.dispatch({ type: 'AnswerQuestion', questionId, answer: text }, 'Answer sent to the team.')) delete this.answers[questionId];
  }
  protected async askLead() {
    if (await this.store.dispatch({ type: 'AskTeamLead', message: this.question }, 'Sent to your team lead.')) this.question = '';
  }
  /** The clock ticks each minute, so a just-sent question can look newer than "now". */
  protected later(a: string, b: string) { return a > b ? a : b; }
  protected firstLine(t: string | null | undefined) { return (t ?? '').split('\n\nRecorded:')[0].split('\n')[0].slice(0, 240); }
  protected handedState(r: AgentRun) {
    return ({ queued: 'waiting', running: 'working on it', completed: 'done', blocked: 'stuck', failed: 'failed', interrupted: 'interrupted', cancelled: 'stopped' } as Record<string, string>)[r.state] ?? r.state;
  }
  protected resume() { void this.store.dispatch({ type: 'SetAgentPaused', paused: false }, 'The team is back at work.'); }
  protected build() { void this.store.dispatch({ type: 'RequestBuild' }, 'Your team is building the first version.'); }
  protected async ask() {
    if (await this.store.dispatch({ type: 'RequestBuild', instruction: this.changes }, this.building() ? 'Added to the next build.' : 'Your team is building a new version.')) this.changes = '';
  }
}
