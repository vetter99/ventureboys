import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ACTION_LABELS, Finding, IdeaBallot, IdeaDraft, STAGE_LABELS, STAGE_ORDER, Venture, outstanding } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, safeUrl, statusTone, TERMS } from '../../core/format';

type Tab = 'overview' | 'context' | 'evidence' | 'work' | 'history';

@Component({
  selector: 'app-venture',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page">
      @if (store.activeVenture(); as v) {
        <header class="stack tight">
          <div class="row between">
            <span class="faint small">Venture · created {{ v.createdAt | ago: store.now() }}</span>
            <div class="row">
              <button class="small" (click)="nextStep()" [disabled]="workersBusy()">Ask workers for the next step</button>
              <a class="btn small" routerLink="/proposals/new" [queryParams]="{ kind: 'CHANGE_VENTURE_STAGE' }">Change stage / pivot</a>
            </div>
          </div>
          <h1>{{ v.name }}</h1>
          <p class="idea">{{ v.hypothesis }}</p>
          <div class="stepper" aria-label="Stage" style="margin-top:.5rem">
            @for (st of stageOrder; track st; let i = $index) {
              <div class="step" [class.done]="i < stageIndex(v)" [class.current]="i === stageIndex(v)">{{ stageLabels[st] }}</div>
            }
          </div>
          @if (v.stage === 'PAUSED') { <p class="notice warn">Paused. Resuming needs a stage-change proposal.</p> }
          @if (store.runningRun()) { <p class="faint small">Workers: {{ store.activity() || 'working…' }}</p> }
        </header>

        <div class="tabs" role="tablist" aria-label="Venture sections">
          @for (t of tabs; track t.key) {
            <button role="tab" [attr.aria-selected]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }} @if (t.count !== undefined) { <span class="faint">{{ t.count() }}</span> }</button>
          }
        </div>

        @switch (tab()) {
          @case ('overview') {
            <div class="grid main-side">
              <section class="card">
                <dl class="facts">
                  <dt>Customer</dt><dd>{{ v.customer }}</dd>
                  <dt>Problem</dt><dd>{{ v.problem }}</dd>
                  @if (v.founderFit) { <dt>Why us</dt><dd>{{ v.founderFit }}</dd> }
                  @if (v.validationPlan) { <dt>How we test it</dt><dd>{{ v.validationPlan }}</dd> }
                  @if (v.successCriteria) { <dt>Success looks like</dt><dd>{{ v.successCriteria }}</dd> }
                  @if (v.stopCriteria) { <dt>Stop if</dt><dd>{{ v.stopCriteria }}</dd> }
                </dl>
              </section>
              <aside class="stack">
                <section class="card">
                  <div class="stat"><span class="label">Evidence</span></div>
                  <div class="row small" style="margin-top:.4rem">
                    <span><span class="label-founder">●</span> {{ count('founder_evidence') }} from people</span>
                    <span><span class="label-web">●</span> {{ count('web_sourced') }} web</span>
                    <span><span class="label-hyp">●</span> {{ count('hypothesis') }} guesses</span>
                  </div>
                </section>
                <section class="card">
                  <div class="stat"><span class="label">Budget left <app-tip label="budget left" [text]="terms.credits" /></span><span class="value">{{ budgetLeft() | cr }}</span></div>
                  <a class="small" routerLink="/proposals/new" [queryParams]="{ kind: 'AUTHORIZE_BUDGET' }">Request more budget →</a>
                </section>
              </aside>
            </div>
          }

          @case ('context') {
            <p class="muted">Everything the founders have said that shapes this venture. Workers read this before every run.</p>
            <div class="grid two">
              <section class="card">
                <div class="card-head"><h2>Founder profile</h2><a routerLink="/settings" class="small">Edit →</a></div>
                <dl class="facts small">
                  @if (store.org()?.idea) { <dt>Original idea</dt><dd>{{ store.org()?.idea }}</dd> }
                  @for (f of profileFacts(); track f.label) { <dt>{{ f.label }}</dt><dd>{{ f.value }}</dd> }
                </dl>
              </section>
              <section class="card">
                <div class="card-head"><h2>From real conversations</h2></div>
                <ul class="list small">
                  @for (f of founderEvidence(); track f.id) { <li><p class="pre">{{ f.statement }}</p><span class="faint">{{ f.createdAt | ago: store.now() }}</span></li> }
                  @empty { <li class="muted">No verified interview evidence yet. Complete a human task to add some.</li> }
                </ul>
              </section>
              <section class="card">
                <div class="card-head"><h2>Your answers to workers</h2></div>
                <ul class="list small">
                  @for (q of answers(); track q.id) { <li><p class="faint">{{ q.prompt }}</p><p>{{ q.answer }}</p></li> }
                  @empty { <li class="muted">No answered questions yet.</li> }
                </ul>
              </section>
              <section class="card">
                <div class="card-head"><h2>Your feedback &amp; notes</h2></div>
                <ul class="list small">
                  @for (n of feedback(); track n.key) { <li><p class="pre">{{ n.text }}</p><a class="faint" [routerLink]="['/proposals', n.proposalId]">on {{ n.title }}</a></li> }
                  @empty { <li class="muted">Feedback you give when voting, and comments on proposals, show up here.</li> }
                </ul>
              </section>
            </div>
          }

          @case ('evidence') {
            <section class="card">
              <div class="card-head"><h2>What we know</h2><button class="small" (click)="addingFinding.set(!addingFinding())">{{ addingFinding() ? 'Close' : 'Add finding' }}</button></div>
              <p class="faint small" style="margin-bottom:.75rem">Only evidence from real people validates demand. Web sources describe the world; guesses are unproven.</p>
              @if (addingFinding()) {
                <div class="card tinted flat stack" style="margin-bottom:1rem">
                  <div class="row">
                    <label class="checkbox"><input type="radio" name="fl" value="web_sourced" [(ngModel)]="findingLabel" /><span>Web-sourced</span></label>
                    <label class="checkbox"><input type="radio" name="fl" value="hypothesis" [(ngModel)]="findingLabel" /><span>Guess / hypothesis</span></label>
                  </div>
                  <label class="field"><span>Finding</span><textarea [(ngModel)]="findingText" name="ft" rows="2"></textarea></label>
                  @if (findingLabel === 'web_sourced') { <label class="field"><span>Source URL</span><input type="url" [(ngModel)]="findingUrl" name="fu" placeholder="https://" /></label> }
                  <div class="row end"><button class="primary small" (click)="addFinding()" [disabled]="store.busy()">Save finding</button></div>
                </div>
              }
              @for (g of findingGroups(); track g.label) {
                <h3 class="small" [class]="g.cls" style="margin:.8rem 0 .3rem">● {{ g.title }} <span class="faint">({{ g.items.length }})</span></h3>
                @if (g.items.length) {
                  <ul class="list small">
                    @for (f of g.items; track f.id) {
                      <li><p class="pre">{{ f.statement }}</p>
                        @if (f.sourceUrl && link(f.sourceUrl); as url) { <a [href]="url" target="_blank" rel="noopener noreferrer" class="small">{{ f.sourceUrl }}</a> }</li>
                    }
                  </ul>
                } @else { <p class="faint small">{{ g.empty }}</p> }
              }
            </section>
          }

          @case ('work') {
            <div class="grid cols-2">
              <section class="card">
                <div class="card-head"><h2>Human tasks</h2><a routerLink="/tasks" class="small">Manage →</a></div>
                <ul class="list small">
                  @for (t of tasks(); track t.id) { <li class="row between"><span>{{ t.title }}</span><span class="chip">{{ t.state }}</span></li> }
                  @empty { <li class="muted">None yet.</li> }
                </ul>
              </section>
              <section class="card">
                <div class="card-head"><h2>Proposals</h2></div>
                <ul class="list small">
                  @for (p of related(); track p.id) {
                    <li><a [routerLink]="['/proposals', p.id]" class="row between"><span>{{ p.number | pnum }} {{ p.title }}</span><span [class]="'chip ' + tone(p.status)">{{ p.status.toLowerCase() }}</span></a></li>
                  }
                </ul>
              </section>
              <section class="card full-span">
                <div class="card-head"><h2>Documents</h2><button class="small" (click)="addingArtifact.set(!addingArtifact())">{{ addingArtifact() ? 'Close' : 'Add document' }}</button></div>
                @if (addingArtifact()) {
                  <div class="card tinted flat stack" style="margin-bottom:1rem">
                    <div class="form-grid">
                      <label class="field"><span>Title</span><input type="text" [(ngModel)]="artTitle" name="at" maxlength="140" /></label>
                      <label class="field"><span>Type</span><input type="text" [(ngModel)]="artType" name="aty" list="art-types" maxlength="60" />
                        <datalist id="art-types"><option value="Interview script"></option><option value="Competitor table"></option><option value="Landing page copy"></option><option value="MVP outline"></option><option value="Notes"></option></datalist></label>
                    </div>
                    <label class="field"><span>Content</span><textarea [(ngModel)]="artContent" name="ac" rows="6"></textarea></label>
                    <div class="row end"><button class="primary small" (click)="addArtifact()" [disabled]="store.busy()">Save document</button></div>
                  </div>
                }
                <ul class="list">
                  @for (a of artifacts(); track a.id) {
                    <li>
                      <button class="ghost expand" (click)="toggle(a.id)" [attr.aria-expanded]="open() === a.id"><span class="chip">{{ a.type }}</span> <strong>{{ a.title }}</strong><span class="grow"></span><span class="faint small">{{ a.createdAt | ago: store.now() }}</span></button>
                      @if (open() === a.id) { <div class="pre small card tinted flat" style="margin-top:.5rem">{{ a.content }}</div> }
                    </li>
                  } @empty { <li class="muted small">Interview scripts, competitor tables and MVP outlines go here.</li> }
                </ul>
              </section>
            </div>
          }

          @case ('history') {
            <div class="grid cols-2">
              <section class="card">
                <div class="card-head"><h2>Versions of the idea</h2></div>
                <ol class="versions">
                  @for (ver of versions(); track $index) {
                    <li [class.current]="ver.current"><span class="faint small">v{{ $index + 1 }}{{ ver.current ? ' · current' : '' }}{{ ver.at ? ' · ' + (ver.at | ago: store.now()) : '' }}</span><p>{{ ver.text }}</p></li>
                  }
                </ol>
              </section>
              <section class="card">
                <div class="card-head"><h2>Timeline</h2></div>
                <ul class="list small">
                  @for (e of timeline(); track e.id) { <li class="row between"><span>{{ e.summary }}</span><span class="faint nowrap">{{ e.at | ago: store.now() }}</span></li> }
                </ul>
              </section>
            </div>
          }
        }
      } @else {
        <header class="stack tight">
          <h1>Choose the venture</h1>
          <p class="sub">One venture at a time. Collect ideas, then vote. The winner becomes the venture and the workers start. You can always pivot later.</p>
        </header>

        @if (!store.foundingComplete()) {
          <section class="card"><div class="empty"><h3>Founding decisions first</h3><p>They define where to look and how ideas are judged.</p><a class="btn primary" routerLink="/founding">Continue founding</a></div></section>
        } @else if (openBallot(); as b) {
          <section class="card accent stack" aria-labelledby="ballot">
            <div class="row between">
              <h2 id="ballot">{{ b.round === 2 ? 'Runoff: pick one' : 'Idea vote' }} #{{ b.number }}</h2>
              <span class="faint small">{{ b.deadline ? 'ends ' + (b.deadline | ago: store.now()) : 'no deadline' }} · {{ b.ballots.length }} of {{ b.snapshot.weights.length }} voted</span>
            </div>
            <p class="muted small">{{ b.round === 2 ? 'These ideas tied. Pick exactly one.' : 'Select every idea you would be happy to pursue. The idea approved by a majority of share weight with the most support wins; ties go to a runoff.' }} The winner gets a {{ b.budget | cr }} starting budget.</p>
            @for (id of b.candidateIds; track id) {
              @if (ideaById(id); as i) {
                <label class="choice">
                  @if (b.round === 2) { <input type="radio" name="pick" [checked]="picks().includes(id)" (change)="picks.set([id])" /> }
                  @else { <input type="checkbox" [checked]="picks().includes(id)" (change)="togglePick(id)" /> }
                  <div class="grow"><strong>{{ i.name }}</strong> @if (i.check) { <span [class]="'chip ' + verdictTone(i.check.verdict)">{{ i.check.verdict }}</span> }
                    <div class="faint small">{{ i.customer }} · {{ i.problem }}</div></div>
                </label>
              }
            }
            <div class="row between">
              <button class="ghost small" (click)="cancelBallot(b.id)">Cancel vote…</button>
              <button class="primary" (click)="castBallot(b.id)" [disabled]="store.busy() || !picks().length">{{ myBallot(b) ? 'Change my vote' : 'Cast my vote' }}</button>
            </div>
            @if (myBallot(b); as mine) { <p class="faint small">You selected: {{ mine.ideaIds.map(ideaName).join(', ') }}</p> }
          </section>
        } @else {
          <div class="row between">
            <h2 class="small muted">Idea pool · {{ pool().length }}</h2>
            <div class="row">
              <button class="small" (click)="adding.set(!adding())">{{ adding() ? 'Close' : '+ Add your idea' }}</button>
              <button class="small" (click)="moreIdeas()" [disabled]="workersBusy()">Generate more ideas</button>
            </div>
          </div>
          @if (store.runningRun(); as r) { <p class="faint small">Workers: {{ store.activity() || 'working…' }}</p> }

          @if (adding()) {
            <section class="card stack">
              <div class="form-grid">
                <label class="field"><span>Name</span><input type="text" [(ngModel)]="draft.name" name="iname" maxlength="80" /></label>
                <label class="field"><span>Customer <span class="field-hint">who exactly?</span></span><input type="text" [(ngModel)]="draft.customer" name="icust" /></label>
                <label class="field full"><span>Problem</span><textarea [(ngModel)]="draft.problem" name="iprob" rows="2"></textarea></label>
                <label class="field full"><span>The idea <span class="field-hint">a testable statement</span></span><textarea [(ngModel)]="draft.hypothesis" name="ihyp" rows="2"></textarea></label>
                <label class="field"><span>Why us</span><textarea [(ngModel)]="draft.founderFit" name="ifit" rows="2"></textarea></label>
                <label class="field"><span>How to test it</span><textarea [(ngModel)]="draft.howToTest" name="itest" rows="2"></textarea></label>
              </div>
              <p class="faint small">Workers will check it against your founding criteria.</p>
              <div class="row end"><button class="primary small" (click)="addIdea()" [disabled]="store.busy()">Add to pool</button></div>
            </section>
          }

          @for (i of pool(); track i.id) {
            <article class="card stack idea">
              <div class="row between">
                <h3>{{ i.name }}</h3>
                <div class="row small"><span class="chip">{{ i.source === 'agent' ? 'Workers' : 'Founders' }}</span>
                  @if (i.check) { <span [class]="'chip ' + verdictTone(i.check.verdict)">{{ i.check.verdict }}</span> } @else { <span class="chip muted">checking…</span> }</div>
              </div>
              <dl class="facts small">
                <dt>Customer</dt><dd>{{ i.customer }}</dd><dt>Problem</dt><dd>{{ i.problem }}</dd><dt>Idea</dt><dd>{{ i.hypothesis }}</dd>
                @if (i.founderFit) { <dt>Why us</dt><dd>{{ i.founderFit }}</dd> }
                @if (i.howToTest) { <dt>How to test</dt><dd>{{ i.howToTest }}</dd> }
              </dl>
              @if (i.check) {
                <div class="check small"><strong>Workers' check:</strong> {{ i.check.notes }}
                  @for (c of i.check.citations; track c) { @if (link(c); as url) { <a [href]="url" target="_blank" rel="noopener noreferrer" class="cite">{{ c }}</a> } }</div>
              }
              <div class="row end"><button class="ghost small" (click)="withdraw(i.id)">Withdraw</button></div>
            </article>
          } @empty {
            <section class="card"><div class="empty"><p>No ideas yet. Add your own, or let the workers generate some.</p></div></section>
          }

          @if (pool().length) {
            <section class="card stack">
              <h2>Ready to choose?</h2>
              <p class="muted small">Opening the vote freezes this list. Every owner approves one or more ideas.</p>
              <div class="row">
                <label class="field"><span class="small">Starting budget for the winner (credits) <span class="field-hint">{{ store.credits().available | cr }} available</span></span><input type="number" [(ngModel)]="ballotBudget" name="bbudget" min="0" style="width:10rem" /></label>
                <span class="grow"></span>
                <button class="primary" (click)="openBallot_()" [disabled]="store.busy()">Open the idea vote</button>
              </div>
            </section>
          }
        }

        @if (pastBallots().length) {
          <details class="card">
            <summary class="small"><strong>Past idea votes</strong> ({{ pastBallots().length }})</summary>
            <ul class="list small" style="margin-top:.5rem">
              @for (b of pastBallots(); track b.id) {
                <li>#{{ b.number }}{{ b.round === 2 ? ' runoff' : '' }} · {{ b.status.toLowerCase().replace('_', ' ') }}{{ b.winnerId ? ': ' + ideaName(b.winnerId) : '' }}{{ b.note ? ' · ' + b.note : '' }}</li>
              }
            </ul>
          </details>
        }
      }

      @if (archived().length) {
        <section class="card">
          <div class="card-head"><h2>Past ventures</h2></div>
          <ul class="list">
            @for (a of archived(); track a.id) {
              <li>
                <button class="ghost expand" (click)="toggle(a.id)" [attr.aria-expanded]="open() === a.id"><strong>{{ a.name }}</strong> <span class="chip muted">{{ stageLabels[a.stage] }}</span><span class="grow"></span><span class="faint small">{{ a.archivedAt | ago: store.now() }}</span></button>
                @if (open() === a.id) { <dl class="facts small" style="margin-top:.6rem"><dt>Customer</dt><dd>{{ a.customer }}</dd><dt>Final idea</dt><dd>{{ a.hypothesis }}</dd></dl> }
              </li>
            }
          </ul>
        </section>
      }
    </div>
  `,
  styles: `
    .idea { font-size: 1.1rem; color: var(--text-2); max-width: 70ch; }
    .full-span { grid-column: 1 / -1; }
    .two { grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); }
    .expand { padding: 0; width: 100%; justify-content: flex-start; color: var(--text); }
    a.candidate { color: inherit; text-decoration: none; display: flex; flex-direction: column; gap: .35rem; }
    a.candidate:hover { border-color: var(--border-strong); }
    .idea h3 { font-size: 1.05rem; }
    .check { padding: .6rem .8rem; border-radius: var(--radius-sm); background: var(--surface-2); display: flex; flex-direction: column; gap: .25rem; }
    .cite { word-break: break-all; }
    .versions { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .7rem; }
    .versions li { border-left: 2px solid var(--border); padding-left: .8rem; color: var(--text-2); }
    .versions li.current { border-left-color: var(--accent); color: var(--text); }
  `,
})
export class VenturePage {
  protected terms = TERMS;
  protected store = inject(Store);
  protected stageLabels = STAGE_LABELS;
  protected stageOrder = STAGE_ORDER;
  protected actionLabels = ACTION_LABELS;
  protected link = safeUrl;
  protected tone = statusTone;

  protected tab = signal<Tab>('overview');
  protected addingFinding = signal(false);
  protected addingArtifact = signal(false);
  protected open = signal<string | null>(null);
  protected findingLabel: 'web_sourced' | 'hypothesis' = 'web_sourced';
  protected findingText = '';
  protected findingUrl = '';
  protected artTitle = '';
  protected artType = 'Notes';
  protected artContent = '';

  private vid = computed(() => this.store.activeVenture()?.id ?? null);
  protected workersBusy = computed(() => this.store.busy() || !!this.store.runningRun() || this.store.queuedRuns().length > 0);
  protected findings = computed(() => this.store.state().findings.filter(f => f.ventureId === this.vid()).reverse());
  protected count = (l: Finding['label']) => this.findings().filter(f => f.label === l).length;
  protected findingGroups = computed(() => {
    const by = (l: Finding['label']) => this.findings().filter(f => f.label === l);
    return [
      { label: 'founder_evidence', title: 'From real people', cls: 'label-founder', items: by('founder_evidence'), empty: 'Verified human tasks add evidence here automatically.' },
      { label: 'web_sourced', title: 'From the web', cls: 'label-web', items: by('web_sourced'), empty: 'Nothing from the web yet.' },
      { label: 'hypothesis', title: 'Guesses to test', cls: 'label-hyp', items: by('hypothesis'), empty: 'No open guesses recorded.' },
    ];
  });
  protected founderEvidence = computed(() => this.findings().filter(f => f.label === 'founder_evidence'));
  protected artifacts = computed(() => this.store.state().artifacts.filter(a => a.ventureId === this.vid()).reverse());
  protected budgetLeft = computed(() => this.store.state().reservations.filter(r => r.ventureId === this.vid()).reduce((s, r) => s + outstanding(r), 0));
  protected tasks = computed(() => this.store.state().humanTasks.filter(t => t.ventureId === this.vid()));
  protected related = computed(() => {
    const v = this.store.activeVenture();
    if (!v) return [];
    return this.store.state().proposals.filter(p =>
      p.id === v.createdByProposalId || (p.action.kind === 'CHANGE_VENTURE_STAGE' && p.action.ventureId === v.id)
      || (p.createdAt >= v.createdAt && (p.action.kind === 'AUTHORIZE_BUDGET' || p.action.kind === 'RECORD_DECISION'))).reverse();
  });
  protected answers = computed(() => this.store.state().questions.filter(q => q.state === 'answered' && (q.ventureId === this.vid() || q.ventureId === null)).reverse());
  protected feedback = computed(() => {
    const s = this.store.state();
    const ids = new Set(this.related().map(p => p.id));
    const title = (id: string) => s.proposals.find(p => p.id === id)?.title ?? 'a proposal';
    const fromVotes = s.votes.filter(v => ids.has(v.proposalId) && v.feedback).map(v => ({ key: 'v' + v.proposalId, text: v.feedback!, proposalId: v.proposalId, title: title(v.proposalId) }));
    const fromComments = s.comments.filter(c => ids.has(c.proposalId)).map(c => ({ key: 'c' + c.id, text: c.body, proposalId: c.proposalId, title: title(c.proposalId) }));
    return [...fromVotes, ...fromComments];
  });
  protected profileFacts = computed(() => {
    const p = this.store.state().profile;
    if (!p) return [];
    return [
      ['Problems they have seen', p.problems], ['People they can reach', p.customerAccess], ['Skills', p.skills],
      ['Experience', p.experience], ['Interests', p.interests], ['Assets', p.assets], ['Constraints', p.constraints],
    ].filter(([, v]) => v).map(([label, value]) => ({ label, value }));
  });
  protected versions = computed(() => {
    const v = this.store.activeVenture();
    if (!v) return [];
    const past = v.pivots.map((p, i) => ({ text: p.previousHypothesis, at: i === 0 ? v.createdAt : v.pivots[i - 1].at, current: false }));
    return [...past, { text: v.hypothesis, at: v.pivots.length ? v.pivots[v.pivots.length - 1].at : v.createdAt, current: true }];
  });
  protected timeline = computed(() => {
    const v = this.store.activeVenture();
    if (!v) return [];
    const ids = new Set<string>([v.id, ...this.related().map(p => p.id), ...this.tasks().map(t => t.id)]);
    return this.store.state().audit.filter(e => e.subjectId && ids.has(e.subjectId)).reverse().slice(0, 40);
  });
  protected adding = signal(false);
  protected draft: IdeaDraft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
  protected ballotBudget = 300;
  protected picks = signal<string[]>([]);
  protected pool = computed(() => (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').reverse());
  protected openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected pastBallots = computed(() => (this.store.state().ideaBallots ?? []).filter(b => b.status !== 'OPEN').reverse());
  protected ideaById = (id: string) => (this.store.state().ideas ?? []).find(i => i.id === id) ?? null;
  protected ideaName = (id: string) => this.ideaById(id)?.name ?? 'an idea';
  protected myBallot = (b: IdeaBallot) => b.ballots.find(x => x.memberId === this.store.founder()?.id) ?? null;
  protected verdictTone = (v: string) => (v === 'strong' ? 'good' : v === 'weak' ? 'bad' : 'warn');
  protected togglePick(id: string) { this.picks.update(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); }
  protected async addIdea() {
    if (await this.store.dispatch({ type: 'AddIdea', idea: this.draft }, 'Idea added. Workers will check it.')) {
      this.draft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
      this.adding.set(false);
    }
  }
  protected withdraw(id: string) { void this.store.dispatch({ type: 'WithdrawIdea', ideaId: id }, 'Idea withdrawn.'); }
  protected moreIdeas() { void this.store.dispatch({ type: 'RequestMoreIdeas' }, 'Workers are looking for more ideas.'); }
  protected openBallot_() { void this.store.dispatch({ type: 'OpenIdeaBallot', budget: Number(this.ballotBudget) }, 'Idea vote opened.'); }
  protected async castBallot(id: string) {
    if (await this.store.dispatch({ type: 'CastIdeaBallot', ballotId: id, ideaIds: this.picks() }, 'Vote cast.')) this.picks.set([]);
  }
  protected cancelBallot(id: string) { void this.store.dispatch({ type: 'CancelIdeaBallot', ballotId: id, reason: 'Cancelled by an owner' }, 'Idea vote cancelled.'); }
  protected archived = computed(() => this.store.state().ventures.filter(v => v.archivedAt).reverse());

  protected tabs: { key: Tab; label: string; count?: () => number }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'context', label: 'Founder context' },
    { key: 'evidence', label: 'Evidence', count: () => this.findings().length },
    { key: 'work', label: 'Work', count: () => this.tasks().length + this.artifacts().length },
    { key: 'history', label: 'History' },
  ];

  protected ventureName(p: { action: { kind: string; venture?: { name: string } }; title: string }) {
    return p.action.kind === 'CREATE_VENTURE' && p.action.venture ? p.action.venture.name : p.title;
  }

  protected stageIndex(v: Venture) {
    const st = v.stage === 'PAUSED' ? v.stageBeforePause : v.stage;
    return st ? STAGE_ORDER.indexOf(st) : -1;
  }

  protected toggle(id: string) { this.open.set(this.open() === id ? null : id); }
  protected nextStep() { void this.store.dispatch({ type: 'RequestNextStep' }, 'Workers are on it. Follow along on the Workers page.'); }

  protected async addFinding() {
    const ok = await this.store.dispatch({ type: 'AddFinding', label: this.findingLabel, statement: this.findingText, sourceUrl: this.findingLabel === 'web_sourced' ? this.findingUrl : null }, 'Finding saved.');
    if (ok) { this.findingText = ''; this.findingUrl = ''; this.addingFinding.set(false); }
  }

  protected async addArtifact() {
    const ok = await this.store.dispatch({ type: 'AddArtifact', title: this.artTitle, artifactType: this.artType, content: this.artContent }, 'Document saved.');
    if (ok) { this.artTitle = ''; this.artContent = ''; this.addingArtifact.set(false); }
  }
}
