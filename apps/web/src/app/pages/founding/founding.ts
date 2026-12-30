import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  DEFAULT_CRITERIA, FOUNDING_DECISIONS, FounderProfile, VoteChoice, BUSINESS_PRINCIPLES, FOUNDING_KEYS, FOUNDING_TITLES, FoundingKey, FoundingValue, MISSION_OPTIONS, Mission, describeFoundingValue,
} from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';
import { FOUNDER_DEFAULTS, PROFILE_FIELDS } from '../../core/founder-defaults';
import { IdeaPool } from '../venture/idea-pool';

interface JourneyStep { title: string; state: 'done' | 'current' | 'upcoming'; progress?: string }
type Stage = 'profile' | 'founding' | 'ideas' | 'vote' | 'open';

/**
 * Getting started: one guided page for everything before the first venture (profile, the fixed
 * founding track of D40, idea pool and idea vote). The rest of the app stays locked until then.
 * The fixed founding track (D40): four decisions, voted on, before workers start venture work. */
@Component({
  selector: 'app-founding',
  imports: [FormsModule, RouterLink, IdeaPool, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:860px">
      <header class="stack tight">
        <h1>Getting started</h1>
        <p class="sub">A few steps to choose your first venture. The rest of the app opens once you do.</p>
      </header>

      <section class="card journey" aria-label="Progress">
        <div class="row between">
          <h2 class="small muted">Your progress</h2>
          <span class="faint small">{{ stepsDone() }} of {{ journey().length }} done</span>
        </div>
        <ol class="timeline">
          @for (st of journey(); track st.title; let i = $index) {
            <li [class.done]="st.state === 'done'" [class.current]="st.state === 'current'" [attr.aria-current]="st.state === 'current' ? 'step' : null">
              <span class="dot" aria-hidden="true">{{ st.state === 'done' ? '✓' : i + 1 }}</span>
              <span class="t">{{ st.title }}</span>
              @if (st.progress) { <span class="p faint small">{{ st.progress }}</span> }
            </li>
          }
          <li class="finale" [class.done]="stage() === 'open'">
            <span class="dot" aria-hidden="true">★</span>
            <span class="t">Venture opens</span>
          </li>
        </ol>
      </section>

      @if (stage() === 'open') {
        <section class="card accent stack" aria-labelledby="opened">
          <h2 id="opened">Your venture is open: {{ store.activeVenture()?.name }}</h2>
          <p class="muted">Your founding decisions are made and the rest of the app is unlocked. The workers are starting research, and they'll ask you for human tasks like customer calls and bring you proposals to vote on.</p>
          <div class="row"><a class="btn primary" routerLink="/">Go to the dashboard</a><a class="btn" routerLink="/venture">See the venture</a></div>
        </section>
      } @else if (stage() === 'profile') {
        <section class="card stack" aria-labelledby="profile-h">
          <span class="faint small">Step 1 · Founder profile</span>
          <h2 id="profile-h">Tell the workers about yourself</h2>
          <p class="muted">Their advice and ideas build on this. The problems you have run into matter most. You can change it any time in Settings.</p>
          <div class="notice warn small"><span>⚠</span><span>The workers' <strong>web searches and page visits leave this computer</strong>. Don't include secrets, bank details or other people's personal information.</span></div>
          <div class="form-grid">
            @for (f of profileFields; track f.key) {
              <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                <textarea [(ngModel)]="profileDraft[f.key]" [name]="'pf-' + f.key" rows="3" maxlength="2000"></textarea></label>
            }
          </div>
          <div class="row end"><button class="primary" (click)="saveProfile()" [disabled]="store.busy()">Save and continue</button></div>
        </section>
      } @else if (stage() === 'founding') {
        <section class="card stack" aria-labelledby="q">
          <div class="row between">
            <span class="faint small">Step 4 · Founding decision {{ index() + 1 }} of 4 · for {{ store.activeVenture()?.name }}</span>
            @if (decided()[current()]) { <span class="chip good">Decided</span> }
          </div>
          @if (!allDone() && !reviewing()) { <p class="muted small">You picked your venture. Four quick decisions set how the workers pursue it. Workers recommend each one; you decide.</p> }
          <ol class="track" aria-label="Founding decisions">
            @for (fd of defs; track fd.key; let i = $index) {
              <li>
                <button class="step" [class.current]="current() === fd.key" [class.done]="!!decided()[fd.key]" (click)="pick(fd.key)" [attr.aria-current]="current() === fd.key ? 'step' : null">
                  <span class="n">{{ decided()[fd.key] ? '✓' : i + 1 }}</span>{{ fd.title }}
                </button>
              </li>
            }
          </ol>
          @if (def(); as d) {
            <h2 id="q">{{ d.question }}</h2>
            <p class="muted">{{ d.why }}</p>
            <ul class="practice small">@for (pr of d.practice; track pr) { <li>{{ pr }}</li> }</ul>

            @if (decided()[d.key]; as dec) {
              <p class="current-value"><span class="faint small">Current decision</span><br />{{ describe(dec.value) }}</p>
            }

            @if (advice()[d.key]; as a) {
              <div class="advice">
                <div class="row between"><strong class="small">Workers recommend</strong><button class="small" (click)="useAdvice(d.key)">Use this</button></div>
                <p>{{ describe(a.value) }}</p>
                @if (a.rationale) { <p class="muted small">{{ a.rationale }}</p> }
              </div>
            }

            @switch (d.key) {
              @case ('mission') {
                <div class="stack tight" role="radiogroup" aria-label="Mission">
                  @for (m of missions; track m.value) {
                    <label class="choice"><input type="radio" name="mission" [value]="m.value" [(ngModel)]="form.mission" />
                      <div><strong>{{ m.label }}</strong><div class="faint small">{{ m.description }}</div></div></label>
                  }
                </div>
              }
              @case ('focus_areas') {
                <div class="stack tight">
                  @for (a of form.areas; track $index; let i = $index) {
                    <div class="row">
                      <label class="field grow"><span class="small">Problem or community {{ i + 1 }}</span>
                        <input type="text" [(ngModel)]="form.areas[i]" [name]="'area' + i" maxlength="120" [placeholder]="i === 0 ? 'e.g. Local businesses with outdated websites' : ''" /></label>
                      @if (form.areas.length > 1) { <button class="ghost small" style="align-self:end" (click)="removeArea(i)" [attr.aria-label]="'Remove area ' + (i + 1)">✕</button> }
                    </div>
                  }
                  @if (form.areas.length < 5) { <div><button class="small" (click)="addArea()">+ Add area</button></div> }
                </div>
              }
              @case ('selection_criteria') {
                <div class="stack tight">
                  @for (c of criteriaOptions(); track c) {
                    <label class="checkbox"><input type="checkbox" [checked]="form.criteria.includes(c)" (change)="toggleCriterion(c)" /><span>{{ c }}</span></label>
                  }
                  <div class="row"><input type="text" [(ngModel)]="customCriterion" name="customCriterion" maxlength="200" placeholder="Add your own must-have" style="flex:1" /><button class="small" (click)="addCriterion()">Add</button></div>
                </div>
              }
              @case ('validation_bar') {
                <div class="row">
                  <label class="field"><span class="small">Real conversations</span><input type="number" [(ngModel)]="form.conversations" name="conv" min="3" max="100" style="width:8rem" /></label>
                  <label class="field"><span class="small">confirming the problem</span><input type="number" [(ngModel)]="form.confirmations" name="conf" min="1" style="width:8rem" /></label>
                  <label class="field"><span class="small">making a real commitment</span><input type="number" [(ngModel)]="form.commitments" name="commit" min="0" style="width:8rem" /></label>
                </div>
                <p class="faint small">A commitment is someone who pays a deposit, pre-orders or becomes your first client. Compliments don't count.</p>
                <p class="faint small">This becomes the default continue/stop rule for every venture.</p>
              }
            }

            <div class="additions">
              <span class="small"><strong>Your own additions</strong> <span class="faint">· anything else every worker should know about this</span></span>
              @for (x of additions[d.key]; track $index; let i = $index) {
                <div class="row addition"><span class="grow">{{ x }}</span><button class="ghost small" (click)="removeAddition(d.key, i)" aria-label="Remove">✕</button></div>
              }
              <div class="row"><input type="text" [(ngModel)]="newAddition" name="newAddition" maxlength="300" placeholder="e.g. Nothing that needs us on site or on calls during work hours" style="flex:1" (keydown.enter)="addAddition(d.key)" /><button class="small" (click)="addAddition(d.key)">+ Add</button></div>
            </div>


            <div class="row small">
              @if (adviceBusy()) {
                <span class="faint">Workers: {{ store.runningRun()?.purpose === 'founding_advice' ? (store.activity() || 'preparing recommendations…') : 'recommendations queued' }}</span>
              } @else if (!advice()[d.key]) {
                <button class="small" (click)="askAdvice()" [disabled]="store.busy()">Ask workers for a recommendation</button>
              }
            </div>

            @if (pendingVote(d.key); as p) {
              <div class="vote-box stack tight">
                <strong>Vote open: {{ describe(p.action.kind === 'FOUNDING_DECISION' ? p.action.value : decided()[d.key]!.value) }}</strong>
                <span class="faint small">{{ votesFor(p.id) }} of {{ p.snapshot?.weights?.length ?? 1 }} owners voted{{ myVote(p.id) ? ' · you voted ' + myVote(p.id) : '' }}</span>
                <div class="row">
                  <button class="good small" (click)="vote(p.id, 'approve')" [disabled]="store.busy()">Approve</button>
                  <button class="small" (click)="vote(p.id, 'reject')" [disabled]="store.busy()">Reject</button>
                  <span class="grow"></span>
                  <button class="ghost small" (click)="cancelVote(p.id)" [disabled]="store.busy()">Withdraw this choice</button>
                </div>
              </div>
            } @else {
              <div class="row end">
                @if (decided()[d.key] && reviewing()) { <button class="ghost" (click)="reviewing.set(null)">Back</button> }
                <button class="primary" (click)="decide(d.key)" [disabled]="store.busy()">{{ decided()[d.key] ? 'Vote to change it' : soloOwner() ? 'Decide' : 'Vote for this' }}</button>
              </div>
              <p class="faint small" style="text-align:right">{{ soloOwner() ? 'You are the only owner, so your vote decides it.' : 'The other owners vote too. It is decided when enough share weight approves.' }}</p>
            }
          }
        </section>
      } @else {
        <section class="stack tight">
          <span class="faint small">{{ stage() === 'vote' ? 'Step 3 · Vote on an idea' : 'Step 2 · Gather ideas' }}</span>
          <h2>{{ stage() === 'vote' ? 'Pick the idea to pursue' : 'Gather ideas for your first vote' }}</h2>
          <p class="muted">{{ stage() === 'vote' ? 'Approve every idea you would be happy with. The winner becomes your venture.' : 'Ask the workers for ideas that fit your profile, or add your own. Workers check every idea. When you like the list, open the idea vote.' }}</p>
        </section>
        <app-idea-pool />
      }

    </div>
  `,
  styles: `
    .track { list-style: none; margin: 0; padding: 0; display: flex; gap: .4rem; flex-wrap: wrap; }
    .track .step { border-radius: 999px; padding: .35rem .8rem .35rem .4rem; gap: .45rem; color: var(--text-2); background: var(--surface); }
    .track .step .n { display: inline-flex; width: 1.4rem; height: 1.4rem; border-radius: 50%; align-items: center; justify-content: center; background: var(--surface-2); font-size: .75rem; }
    .track .step.current { border-color: var(--accent); color: var(--text); }
    .track .step.current .n { background: var(--accent); color: var(--accent-ink); }
    .track .step.done .n { background: var(--good-soft); color: var(--good); }
    .journey { display: flex; flex-direction: column; gap: .9rem; }
    .timeline { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .timeline li { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; gap: .3rem; padding: 0 .25rem; }
    .timeline li::before { content: ''; position: absolute; top: .8rem; left: -50%; width: 100%; height: 2px; background: var(--border); z-index: 0; }
    .timeline li:first-child::before { display: none; }
    .timeline li.done::before, .timeline li.current::before { background: var(--good); }
    .timeline .dot { position: relative; z-index: 1; width: 1.6rem; height: 1.6rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: .75rem; background: var(--surface-2); color: var(--text-3); border: 2px solid var(--border); }
    .timeline li.done .dot { background: var(--good-soft); color: var(--good); border-color: var(--good); }
    .timeline li.current .dot { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .timeline .t { font-size: .82rem; line-height: 1.25; color: var(--text-2); }
    .timeline li.current .t { color: var(--text); font-weight: 600; }
    .timeline li.finale .dot { color: var(--warn); }
    .journey .now { padding: .6rem .8rem; border-radius: var(--radius-sm); background: var(--accent-soft); gap: .75rem; flex-wrap: wrap; }
    @media (max-width: 640px) {
      .timeline { grid-template-columns: 1fr; gap: .6rem; }
      .timeline li { flex-direction: row; text-align: left; gap: .6rem; padding: 0; }
      .timeline li::before { display: none; }
    }
    .vote-box { padding: .8rem .9rem; border-radius: var(--radius-sm); border: 1px solid var(--info); background: var(--info-soft); }
    .practice { margin: 0; padding-left: 1.1rem; color: var(--text-2); display: flex; flex-direction: column; gap: .25rem; }
    .advice { border: 1px dashed color-mix(in srgb, var(--accent) 50%, var(--border)); border-radius: var(--radius-sm); padding: .7rem .85rem; background: var(--accent-soft); display: flex; flex-direction: column; gap: .3rem; }
    .principles summary { cursor: pointer; }
    .principles ul { margin: .7rem 0 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: .35rem; color: var(--text-2); }
    .additions { display: flex; flex-direction: column; gap: .4rem; border-top: 1px solid var(--border); padding-top: .8rem; }
    .addition { padding: .35rem .6rem; border-radius: var(--radius-sm); background: var(--surface-2); }
    .current-value { padding: .6rem .8rem; border-radius: var(--radius-sm); background: var(--good-soft); }
  `,
})
export class FoundingPage implements OnInit {
  protected store = inject(Store);
  protected defs = FOUNDING_DECISIONS;
  protected missions = MISSION_OPTIONS;
  protected describe = describeFoundingValue;

  protected current = signal<FoundingKey>('mission');
  protected customCriterion = '';
  protected extraCriteria = signal<string[]>([]);
  protected principles = BUSINESS_PRINCIPLES;
  protected form = { mission: 'for_profit' as Mission, areas: [''], criteria: [...DEFAULT_CRITERIA.slice(0, 5)], conversations: 10, confirmations: 5, commitments: 2 };
  protected additions: Record<FoundingKey, string[]> = { mission: [], focus_areas: [], selection_criteria: [], validation_bar: [] };
  protected newAddition = '';

  protected addArea() { if (this.form.areas.length < 5) this.form.areas = [...this.form.areas, '']; }
  protected removeArea(i: number) { this.form.areas = this.form.areas.filter((_, j) => j !== i); }
  protected addAddition(key: FoundingKey) {
    const t = this.newAddition.trim();
    if (!t) return;
    this.additions[key] = [...this.additions[key], t];
    this.newAddition = '';
  }
  protected removeAddition(key: FoundingKey, i: number) { this.additions[key] = this.additions[key].filter((_, j) => j !== i); }

  protected decided = computed(() => this.store.state().founding?.decided ?? {});
  protected advice = computed(() => this.store.state().founding?.advice ?? {});
  protected allDone = computed(() => FOUNDING_KEYS.every(k => !!this.decided()[k]));
  protected def = computed(() => FOUNDING_DECISIONS.find(d => d.key === this.current())!);
  protected index = computed(() => FOUNDING_KEYS.indexOf(this.current()));
  protected adviceBusy = computed(() => this.store.runs().some(r => r.purpose === 'founding_advice' && (r.state === 'queued' || r.state === 'running')));
  protected adviceCount = computed(() => FOUNDING_KEYS.filter(k => !!this.advice()[k]).length);
  protected askAdvice() { void this.store.dispatch({ type: 'RequestFoundingAdvice' }, 'Workers are preparing recommendations. They appear here as they arrive.'); }
  protected criteriaOptions = computed(() => [...DEFAULT_CRITERIA, ...this.extraCriteria()]);

  // ---- Getting started flow
  protected ventureChosen = computed(() => this.store.state().ventures.length > 0);
  private profileTask = computed(() => this.store.state().humanTasks.find(t => t.special === 'founder_profile' && t.state === 'claimed') ?? null);
  // The profile counts once it has content, however its task ended up (it can also be edited in Settings).
  private profileDone = computed(() => !this.profileTask() && Object.values(this.store.state().profile ?? {}).some(v => !!v));
  private openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected soloOwner = computed(() => this.store.state().members.length <= 1);
  /** A decided founding decision the owners chose to look at again. */
  protected reviewing = signal<FoundingKey | null>(null);

  // D47 order: profile (in setup) → idea pool → idea vote → founding decisions → venture opens.
  protected stage = computed<Stage>(() => {
    if (!this.profileDone()) return 'profile';
    if (!this.ventureChosen()) return this.openBallot() ? 'vote' : 'ideas';
    if (this.reviewing() || !this.allDone()) return 'founding';
    return 'open';
  });

  protected journey = computed<JourneyStep[]>(() => {
    const decidedCount = FOUNDING_KEYS.filter(k => !!this.decided()[k]).length;
    const ideas = (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').length;
    const venture = this.ventureChosen();
    const done = [this.profileDone(), venture || !!this.openBallot(), venture, venture && decidedCount === 4];
    const firstOpen = done.indexOf(false);
    const state = (i: number): JourneyStep['state'] => (done[i] ? 'done' : i === firstOpen ? 'current' : 'upcoming');
    return [
      { title: 'Set up and profile', state: state(0) },
      { title: 'Gather ideas', state: state(1), progress: !venture && ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : undefined },
      { title: 'Vote on an idea', state: state(2) },
      { title: 'Founding decisions', state: state(3), progress: venture ? `${decidedCount} of 4` : undefined },
    ];
  });
  protected stepsDone = computed(() => this.journey().filter(s => s.state === 'done').length);


  constructor() {
    // Move on to the next open decision once the current one is decided.
    effect(() => {
      const decided = this.decided();
      if (this.reviewing()) return;
      const cur = this.current();
      if (decided[cur]) { const next = FOUNDING_KEYS.find(k => !decided[k]); if (next) this.current.set(next); }
    });
  }

  protected pick(key: FoundingKey) {
    this.current.set(key);
    this.reviewing.set(this.allDone() || this.decided()[key] ? key : null);
  }

  // ---- profile (step 2)
  protected profileDraft: FounderProfile = this.initialProfile();
  protected profileFields = PROFILE_FIELDS;
  private initialProfile(): FounderProfile {
    const saved = this.store.state().profile;
    const out = { ...FOUNDER_DEFAULTS };
    if (saved) for (const k of Object.keys(out) as (keyof FounderProfile)[]) if (saved[k]) out[k] = saved[k];
    return out;
  }
  protected async saveProfile() {
    const t = this.profileTask();
    if (!t) { await this.store.dispatch({ type: 'UpdateProfile', profile: this.profileDraft }, 'Profile saved.'); return; }
    const ok = await this.store.dispatch({ type: 'SubmitProfileTask', taskId: t.id, profile: this.profileDraft }, 'Profile saved. Workers are preparing recommendations for your founding decisions.');
    // Solo, there is no one else to review it; record it as self-verified and issue the reward.
    if (ok && this.soloOwner()) await this.store.dispatch({ type: 'VerifyHumanTask', taskId: t.id });
  }

  // ---- votes on founding decisions, in place
  protected pendingVote(key: FoundingKey) {
    const p = this.pending(key);
    return p && p.status === 'OPEN' ? p : null;
  }
  protected votesFor = (id: string) => this.store.state().votes.filter(v => v.proposalId === id).length;
  protected myVote = (id: string) => this.store.state().votes.find(v => v.proposalId === id && v.memberId === this.store.founder()?.id)?.choice ?? null;
  protected async vote(id: string, choice: VoteChoice) {
    if (await this.store.dispatch({ type: 'CastVote', proposalId: id, choice, feedback: null }, choice === 'approve' ? 'Vote cast.' : 'Rejected.')) this.reviewing.set(null);
  }
  protected cancelVote(id: string) { void this.store.dispatch({ type: 'CancelProposal', proposalId: id, reason: 'Withdrawn by the proposer' }, 'Choice withdrawn.'); }

  protected async decide(key: FoundingKey) {
    const value = this.valueFor(key);
    const d = FOUNDING_DECISIONS.find(x => x.key === key)!;
    const before = this.store.state().nextProposalNumber;
    const advice = this.advice()[key];
    const ok = await this.store.dispatch({
      type: 'CreateProposal', source: 'human', openNow: true,
      input: {
        title: `Founding: ${d.title}`,
        summary: `${d.question} Proposed: ${describeFoundingValue(value)}.`,
        rationale: advice ? `Workers recommended: ${describeFoundingValue(advice.value)}. ${advice.rationale}` : '',
        action: { kind: 'FOUNDING_DECISION', value }, citations: [], risks: '', successCriteria: '', stopCriteria: '',
      },
    });
    const p = ok ? this.store.state().proposals.find(x => x.number === before) : null;
    if (!p) return;
    // Proposing a choice is voting for it; solo, that decides it right away.
    await this.store.dispatch({ type: 'CastVote', proposalId: p.id, choice: 'approve', feedback: null }, this.soloOwner() ? `${d.title} decided.` : 'Your vote is in. Waiting on the other owners.');
    this.reviewing.set(null);
  }

  ngOnInit() {
    const firstOpen = FOUNDING_KEYS.find(k => !this.decided()[k]);
    if (firstOpen) this.current.set(firstOpen);
    // Prefill from existing decisions, then from the workers' advice.
    for (const k of FOUNDING_KEYS) {
      const v = this.decided()[k]?.value ?? this.advice()[k]?.value;
      if (v) this.apply(v);
    }
    if (!this.form.areas[0]) {
      this.form.areas = [''];
      const interests = this.store.state().profile?.interests;
      if (interests) this.form.areas[0] = interests.replace(/\.$/, '');
    }
  }

  protected pending(key: FoundingKey) {
    return this.store.state().proposals.find(p => p.action.kind === 'FOUNDING_DECISION' && p.action.value.key === key && (p.status === 'DRAFT' || p.status === 'OPEN')) ?? null;
  }

  private apply(v: FoundingValue) {
    switch (v.key) {
      case 'mission': this.form.mission = v.mission; break;
      case 'focus_areas': this.form.areas = v.areas.length ? [...v.areas] : ['']; break;
      case 'selection_criteria':
        this.extraCriteria.set(v.criteria.filter(c => !DEFAULT_CRITERIA.includes(c)));
        this.form.criteria = [...v.criteria];
        break;
      case 'validation_bar': this.form.conversations = v.conversations; this.form.confirmations = v.confirmations; this.form.commitments = v.commitments ?? 0; break;
    }
    if (v.additions?.length) this.additions[v.key] = [...v.additions];
  }

  protected useAdvice(key: FoundingKey) {
    const a = this.advice()[key];
    if (a) this.apply(a.value);
  }

  protected toggleCriterion(c: string) {
    this.form.criteria = this.form.criteria.includes(c) ? this.form.criteria.filter(x => x !== c) : [...this.form.criteria, c];
  }

  protected addCriterion() {
    const c = this.customCriterion.trim();
    if (!c) return;
    if (!this.criteriaOptions().includes(c)) this.extraCriteria.update(x => [...x, c]);
    if (!this.form.criteria.includes(c)) this.form.criteria = [...this.form.criteria, c];
    this.customCriterion = '';
  }

  private valueFor(key: FoundingKey): FoundingValue {
    const additions = [...this.additions[key]];
    switch (key) {
      case 'mission': return { key, mission: this.form.mission, additions };
      case 'focus_areas': return { key, areas: this.form.areas.map(a => a.trim()).filter(Boolean), additions };
      case 'selection_criteria': return { key, criteria: [...this.form.criteria], additions };
      case 'validation_bar': return { key, conversations: Number(this.form.conversations), confirmations: Number(this.form.confirmations), commitments: Number(this.form.commitments), additions };
    }
  }
}
