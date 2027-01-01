import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ACHIEVEMENTS, AchievementKey, AgentRun, STAGE_LABELS, autoHold, proofStatus, purposeText } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';
import { holdMessage } from '../../core/team-status';
import { Working } from '../agent/working';
import { CompanyCosts, usd } from '../settings/costs';
import { StartOver } from '../venture/start-over';
import { lockedDown } from '../product/product';

/**
 * D64: the one place you land once the venture is underway. Status, what needs you
 * (actionable right here), the product, what the team is doing, and progress.
 */
interface Milestone { key: 'team' | 'plan' | 'build' | 'proof' | 'move'; title: string; text: string; link: string | null; linkText: string; earns: string | null }

@Component({
  selector: 'app-home',
  imports: [RouterLink, FormsModule, Working, CompanyCosts, StartOver, ...SHARED_PIPES],
  template: `
    <div class="page home">
      @if (store.activeVenture(); as v) {
        <div class="top">
          <header class="head">
            <p class="eyebrow">Current venture</p>
            <div class="title">
              <h1>{{ v.name }}</h1>
              <span class="stage">{{ stageLabels[v.stage] }}</span>
            </div>
            <p class="muted idea">{{ v.hypothesis }}</p>
            <a class="small" routerLink="/records/venture">Venture details</a>
          </header>

          @if (milestone(); as m) {
          <section class="goal" aria-labelledby="goal-h">
            <p class="eyebrow">Driving toward</p>
            <h2 id="goal-h">{{ m.title }}</h2>
            <p class="small muted">{{ m.text }}</p>
            @if (m.key === 'proof') {
              @if (proof(); as pr) {
                <ol class="steps">
                  <li [class.done]="pr.talked >= pr.goal.conversations">
                    <span class="tick" aria-hidden="true"></span>
                    <span class="what">Talk to {{ pr.goal.conversations }} potential customers</span>
                    <span class="prog">{{ pr.talked }} of {{ pr.goal.conversations }}</span>
                  </li>
                  <li [class.done]="pr.confirmed >= pr.goal.confirmations">
                    <span class="tick" aria-hidden="true"></span>
                    <span class="what">{{ pr.goal.confirmations }} of them say the problem is real</span>
                    <span class="prog">{{ pr.confirmed }} of {{ pr.goal.confirmations }}</span>
                  </li>
                  @if (pr.goal.commitments) {
                    <li [class.done]="pr.committed >= pr.goal.commitments">
                      <span class="tick" aria-hidden="true"></span>
                      <span class="what">{{ pr.goal.commitments }} commit for real <span class="faint">(a deposit, a pre-order or trying it)</span></span>
                      <span class="prog">{{ pr.committed }} of {{ pr.goal.commitments }}</span>
                    </li>
                  }
                </ol>
              }
            }
            @if (m.key === 'proof' && proof()?.state === 'missed') { <div class="goal-foot"><app-start-over [prominent]="true" /></div> }
            <div class="row between goal-foot">
              @if (m.link) { <a class="small" [routerLink]="m.link">{{ m.linkText }}</a> } @else { <span></span> }
              @if (m.earns) { <span class="small faint">Earns: {{ m.earns }}</span> }
            </div>
          </section>
          }
        </div>

        @if (lead(); as l) {
        <section class="ask" aria-labelledby="ask-h">
          <div class="sec-head"><h2 id="ask-h">Ask your Team Lead</h2><span class="small muted">Answers here or hands it to the right teammate.</span></div>
          <form class="row answer" (ngSubmit)="askLead()">
            <textarea rows="2" maxlength="600" [(ngModel)]="question" name="question" placeholder="e.g. Why did the last build fail?" aria-label="Ask team lead"></textarea>
            <button type="submit" class="small primary" [disabled]="store.busy() || !question.trim()">Ask</button>
          </form>
          <div class="row wrap suggest" aria-label="Things you can ask">
            @for (sg of suggestions; track sg) { <button type="button" class="ghost small" (click)="question = sg">{{ sg }}</button> }
            <a class="btn ghost small" routerLink="/discussion" [queryParams]="{ new: 1 }">Post a question to the other owners</a>
          </div>
          @if (thread().length) {
            <ul class="list thread">
              @for (t of thread(); track t.run.id) {
                <li>
                  <p class="small"><span class="faint">{{ asker(t.run) }} · {{ t.run.createdAt | ago: later(store.now(), t.run.createdAt) }}</span><br />{{ t.run.instruction }}</p>
                  <div class="reply small">
                    <span class="faint">Team Lead</span>
                    @if (t.run.state === 'queued') { <p class="muted">Waiting its turn{{ t.ahead ? ' (after the current job)' : '' }}…</p> }
                    @else if (t.run.state === 'running') { <p class="muted">Thinking…</p> }
                    @else if (t.run.reply) { <p class="pre">{{ t.run.reply }}</p> }
                    @else { <p class="muted">{{ t.run.blocker || firstLine(t.run.summary) || 'No answer this time. Try asking again.' }}</p> }
                    @if (raised(t.run.id); as d) { <p class="handed">→ Put to all the owners: <a routerLink="/discussion">{{ d.title }}</a></p> }
                    @for (d of t.handed; track d.id) {
                      <p class="handed">→ {{ store.workerRole(d.workerId) }}: {{ d.instruction || purpose(d) }} <span class="faint">· {{ handedState(d) }}</span></p>
                    }
                  </div>
                </li>
              }
            </ul>
          }
        </section>
        }


        <section class="needs" aria-labelledby="needs-h">
          <h2 id="needs-h">Needs you @if (needCount()) { <span class="count">{{ needCount() }}</span> }</h2>
          @if (!needCount()) {
            <p class="muted small none">Nothing needs you right now.</p>
          }
          <ul class="list">
            @for (p of store.openProposals(); track p.id) {
              <li>
                <span class="kind">Vote</span>
                <div class="what">
                  <strong>{{ p.title }}</strong>
                  @if (p.summary) { <p class="small muted clip">{{ p.summary }}</p> }
                  @if (myVote(p.id); as c) { <p class="small faint">You voted {{ c }}. You can change it.</p> }
                </div>
                <div class="acts">
                  <button class="small primary" [disabled]="store.busy() || myVote(p.id) === 'approve'" (click)="vote(p.id, 'approve')">Approve</button>
                  <button class="small" [disabled]="store.busy() || myVote(p.id) === 'reject'" (click)="vote(p.id, 'reject')">Reject</button>
                  <a class="small" [routerLink]="['/records/decisions', p.id]">Details</a>
                </div>
              </li>
            }
            @for (d of store.awaitingMe(); track d.id) {
              <li><span class="kind">Poll</span><div class="what"><strong>{{ d.title }}</strong>@if (d.body) { <p class="small muted clip">{{ d.body }}</p> }</div><div class="acts"><a class="btn small" routerLink="/discussion">Pick</a></div></li>
            }
            @for (p of store.drafts(); track p.id) {
              <li><span class="kind">Draft</span><div class="what">{{ p.title }}</div><div class="acts"><a class="btn small" [routerLink]="['/records/decisions', p.id]">Review</a></div></li>
            }
            @for (q of store.openQuestions(); track q.id) {
              <li>
                <span class="kind">Question</span>
                <div class="what">
                  <p>{{ q.prompt }}</p>
                  <div class="row answer">
                    <textarea rows="1" [(ngModel)]="answers[q.id]" [name]="'a' + q.id" [placeholder]="q.options.length ? 'Or in your own words' : 'Your answer'" [attr.aria-label]="'Answer: ' + q.prompt"></textarea>
                    <button class="small" [disabled]="store.busy() || !answers[q.id]?.trim()" (click)="answer(q.id, answers[q.id])">Send</button>
                  </div>
                </div>
                @if (q.options.length) {
                  <div class="acts">
                    @for (o of q.options; track o) { <button class="small" [disabled]="store.busy()" (click)="answer(q.id, o)">{{ o }}</button> }
                  </div>
                }
              </li>
            }
            @for (t of store.tasksToVerify(); track t.id) {
              <li><span class="kind">Verify</span><div class="what">{{ t.title }}</div><div class="acts"><a class="btn small" routerLink="/tasks" [queryParams]="{ tab: 'progress' }">Review evidence</a></div></li>
            }
            @for (t of openTasks(); track t.id) {
              <li><span class="kind">Task</span><div class="what">{{ t.title }}</div><div class="acts"><a class="btn small" routerLink="/tasks">Open</a></div></li>
            }
          </ul>
        </section>

        <div class="cols">
          <section class="work" aria-labelledby="work-h">
            <div class="sec-head"><h2 id="work-h">Team status</h2><a class="small" routerLink="/team">Team</a></div>
            @if (busy()) { <app-working /> }
            @else {
              <p class="small state"><span class="dot" [class.stuck]="hold() === 'stuck'" aria-hidden="true"></span>{{ holdText() }}
                @if (hold() === 'paused') { <button class="small primary" style="margin-left:.5rem" [disabled]="store.busy()" (click)="resume()">Resume the team</button> }
                @if (hold() === 'stuck') { <a class="small" routerLink="/team">Open Team</a> }
              </p>
            }
            @if (upNext().length) {
              <h3 class="small muted sub-h">Up next</h3>
              <ul class="list small runs">
                @for (r of upNext(); track r.id) {
                  <li><strong>{{ store.workerRole(r.workerId) }}</strong> · {{ purpose(r) }}<span class="faint"> · {{ r.trigger }}</span></li>
                }
              </ul>
            }
            <h3 class="small muted sub-h">Done lately</h3>
            @if (recent().length) {
              <ul class="list small runs">
                @for (r of recent(); track r.id) {
                  <li>
                    <div class="row between"><span><strong>{{ store.workerRole(r.workerId) }}</strong> · {{ purpose(r) }}@if (r.state !== 'completed') { <span class="chip warn"> · {{ r.state }}</span> }</span><span class="faint nowrap">@if (store.runCostLabel(r); as c) { <span class="cost" [class.free]="c === 'free'">{{ c }}</span> · }{{ r.endedAt | ago: later(store.now(), r.endedAt!) }}</span></div>
                    @if (headline(r); as h) { <p class="muted clip">{{ h }}</p> }
                  </li>
                }
              </ul>
            } @else { <p class="small muted">Nothing finished yet.</p> }
            @if (store.state().modelSettings.connected) { <p class="small faint">Claude spend today: {{ usd(store.spend().today) }} of the {{ usd(store.spend().capUsd) }} daily cap.</p> }
          </section>

          <section class="product" aria-labelledby="prod-h">
            <div class="sec-head"><h2 id="prod-h">Product</h2>
              @if (latest(); as b) { <span class="small muted">Version {{ builds().length }}{{ builds().length === 1 ? ' (MVP)' : '' }} · {{ b.at | ago: later(store.now(), b.at) }}@if (building()) { · a new version is being built } · <a routerLink="/product">Open</a></span> }
            </div>
            @if (latest()) {
              <iframe class="preview" title="Latest build of the product" sandbox="allow-scripts allow-forms allow-modals" [srcdoc]="doc()"></iframe>
              <div class="row answer">
                <textarea rows="1" [(ngModel)]="changes" name="changes" placeholder="Ask for changes, e.g. make the questions harder" aria-label="Ask for changes"></textarea>
                <button class="small" [disabled]="store.busy() || !changes.trim()" (click)="ask()">Send</button>
              </div>
            } @else {
              <p class="muted small">{{ building() ? 'Your team is building the MVP.' : 'No MVP yet.' }}</p>
              @if (!building()) { <div><button class="primary small" [disabled]="store.busy()" (click)="build()">Build the MVP</button></div> }
            }
          </section>

        </div>
        <app-company-costs [compact]="true" />
      }
    </div>
  `,
  styles: `
    .suggest { gap: .35rem; margin-top: .4rem; }
    .cost { font-variant-numeric: tabular-nums; color: var(--text-2); }
    .cost.free { color: var(--text-3); }
    .home { gap: 2.25rem; }
    .top { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 2.5rem; align-items: start; }
    .head { display: flex; flex-direction: column; gap: .3rem; align-items: flex-start; }
    .title { display: flex; align-items: baseline; gap: .75rem; flex-wrap: wrap; }
    .stage { color: var(--text-2); }
    .idea { max-width: 64ch; }
    .goal { background: var(--accent-soft); border-radius: var(--radius); padding: 1rem 1.2rem 1.1rem; display: flex; flex-direction: column; gap: .35rem; }
    .goal .eyebrow { color: var(--accent); font-weight: 600; }
    .goal h2 { font-size: 1.25rem; }
    .goal-foot { margin-top: .5rem; }
    .steps { list-style: none; margin: .4rem 0 0; padding: 0; display: flex; flex-direction: column; gap: .4rem; font-size: .9rem; }
    .steps li { display: flex; align-items: baseline; gap: .6rem; }
    .steps .what { flex: 1; min-width: 0; }
    .steps .prog { color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; font-size: .85rem; }
    .tick { flex: none; width: .8rem; height: .8rem; border-radius: 50%; border: 1.5px solid var(--accent); position: relative; top: .1rem; }
    .steps li.done .tick { background: var(--accent); }
    .steps li.done .what { color: var(--text-2); text-decoration: line-through; text-decoration-color: var(--text-3); }
    h2 { display: flex; align-items: center; gap: .5rem; }
    section > h2 { margin-bottom: .6rem; }
    .sec-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; margin-bottom: .6rem; flex-wrap: wrap; }
    .ask .answer { margin-top: 0; }
    .needs .none { padding: .6rem 0; border-top: 1px solid var(--border); }
    .needs .list > li { display: flex; align-items: flex-start; gap: 1rem; padding: .8rem 0; border-top: 1px solid var(--border); }
    .needs .list > li:first-child { padding-top: .8rem; }
    .needs .list > li:last-child { border-bottom: 1px solid var(--border); }
    .kind { flex: none; width: 5rem; color: var(--accent); font-size: .85rem; font-weight: 500; padding-top: .1rem; }
    .what { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .3rem; }
    .acts { display: flex; gap: .4rem; align-items: center; flex-wrap: wrap; justify-content: flex-end; max-width: 45%; }
    .answer { gap: .4rem; align-items: flex-end; flex-wrap: nowrap; margin-top: .5rem; }
    .clip { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    textarea { flex: 1; min-width: 0; resize: vertical; min-height: 2.4rem; }
    .cols { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 3rem; align-items: start; }
    .dot { display: inline-block; width: .5rem; height: .5rem; border-radius: 50%; background: var(--text-3); margin-right: .45rem; vertical-align: middle; }
    .dot.stuck { background: var(--warn); }
    .state { padding: .2rem 0; }
    .sub-h { margin: 1.1rem 0 .2rem; }
    .runs > li { padding: .55rem 0; }
    .runs p { margin-top: .15rem; }
    .preview { width: 100%; height: 420px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: #fff; display: block; }
    .thread { margin-top: .9rem; }
    .thread > li { display: flex; flex-direction: column; gap: .35rem; }
    .reply { padding-left: .8rem; border-left: 2px solid var(--border); }
    .reply p { margin: .15rem 0 0; }
    .pre { white-space: pre-wrap; }
    .handed { color: var(--text-2); }
    @media (max-width: 900px) { .top, .cols { grid-template-columns: 1fr; } .preview { height: 340px; } .needs .list > li { flex-wrap: wrap; } .acts { max-width: none; justify-content: flex-start; } }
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
  /** The last thing owners asked the team lead, with the work it handed out. Home keeps it to one so Needs you stays high. */
  protected thread = computed(() => {
    const runs = this.store.runs();
    return runs.filter(r => r.purpose === 'lead_request').slice(-1)
      .map(run => ({ run, ahead: run.state === 'queued' && !!this.store.runningRun(), handed: runs.filter(x => x.delegatedFrom === run.id) }));
  });

  protected hold = computed(() => autoHold(this.store.state(), this.store.now()));
  protected holdText = computed(() => holdMessage(this.hold()));
  protected busy = computed(() => !!this.store.runningRun() || (this.store.queuedRuns().length > 0 && !this.store.org()?.agentPaused));

  protected openTasks = computed(() => this.store.activeTasks().filter(t => t.special !== 'founder_profile'));
  protected needCount = computed(() => this.store.decisionCount() + this.openTasks().length + this.store.awaitingMe().length);
  /** D72: starting points for the Ask box. */
  protected readonly suggestions = ['What should we focus on next?', 'What did the team get done today?', 'Change the MVP: '];
  protected asker(r: AgentRun) { return r.requestedBy && r.requestedBy !== this.myId() ? this.store.memberName(r.requestedBy) : 'You'; }
  protected raised(runId: string) { return (this.store.state().discussions ?? []).find(d => d.runId === runId) ?? null; }
  protected usd = usd;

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

  private finished = computed(() => this.store.runs().filter(r => r.endedAt && r.state !== 'queued' && r.state !== 'running' && r.state !== 'cancelled').reverse());
  protected recent = computed(() => this.finished().slice(0, 6));
  /** Waiting work, except the one the live status already shows when nothing is running. */
  protected upNext = computed(() => this.store.queuedRuns().slice(this.store.runningRun() ? 0 : 1, 5));
  protected proof = computed(() => { const v = this.store.activeVenture(); return v ? proofStatus(this.store.state(), v.id) : null; });
  /**
   * The one thing the venture is working toward now, in the order a venture goes: a team that can
   * do the work, the team lead's kickoff plan, the MVP, proof that people want it, then the move to Build (D71).
   */
  protected milestone = computed<Milestone | null>(() => {
    const v = this.store.activeVenture();
    if (!v) return null;
    const have = new Set(this.store.state().achievements.filter(a => a.memberId === this.myId()).map(a => a.key));
    const earns = (key: AchievementKey) => (have.has(key) ? null : ACHIEVEMENTS.find(a => a.key === key)?.name ?? null);
    const doers = this.store.workers().filter(w => w.state === 'active' && w.job !== 'team_lead');
    if (!doers.length) return { key: 'team', title: 'Build your team', text: 'Only your Team Lead is on the team. Hire someone who can build and research, and the work starts.', link: '/team', linkText: 'Hire a worker', earns: earns('team_assembled') };
    const kicking = this.store.state().agentRuns.some(r => r.purpose === 'kickoff' && (r.state === 'queued' || r.state === 'running'));
    if (!v.kickoff && kicking) return { key: 'plan', title: 'Kickoff plan', text: 'Your Team Lead is writing a short plan: who it\u2019s for, the riskiest assumption, and what the MVP does and leaves out.', link: '/venture', linkText: 'See the venture', earns: null };
    if (!this.builds().length) return { key: 'build', title: 'Build the MVP', text: v.kickoff ? `The smallest version that tests the riskiest assumption: ${v.kickoff.mvp}` : 'A minimum viable product: the smallest page that lets real people try the core job.', link: v.kickoff ? '/venture' : null, linkText: 'Kickoff plan', earns: earns('first_build') };
    const p = this.proof();
    if (p?.state === 'met') return { key: 'move', title: 'Move to Build', text: 'The proof goal is met. Propose moving the venture to Build.', link: '/records/decisions/new', linkText: 'Propose it', earns: earns('evidence_based') };
    if (p?.state === 'missed') return { key: 'proof', title: 'Decide: pivot or stop', text: `${p.talked} conversations without enough people confirming the problem. Time to change the idea or stop it.`, link: '/records/decisions/new', linkText: 'Propose a pivot or stop', earns: earns('pivot') };
    return { key: 'proof', title: 'Prove people want it', text: 'Real conversations with potential customers, before building more.', link: '/tasks', linkText: 'Tasks', earns: earns('evidence_based') };
  });

  protected purpose(r: AgentRun) { return purposeText(r.purpose); }
  protected headline(r: AgentRun) { return (r.summary ?? '').split('\n\nRecorded:')[0].split('\n')[0].slice(0, 200); }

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
  protected build() { void this.store.dispatch({ type: 'RequestBuild' }, 'Your team is building the MVP.'); }
  protected async ask() {
    if (await this.store.dispatch({ type: 'RequestBuild', instruction: this.changes }, this.building() ? 'Added to the next build.' : 'Your team is building a new version.')) this.changes = '';
  }
}
