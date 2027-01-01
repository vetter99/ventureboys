import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  DEFAULT_CRITERIA, dedupeCriteria, matchCriterion, DIRECTION_KEYS, FOUNDING_DECISIONS, FounderProfile, VoteChoice, BUSINESS_PRINCIPLES, FOUNDING_KEYS, FOUNDING_TITLES, FoundingKey, FoundingValue, MISSION_OPTIONS, Mission, describeFoundingValue,
} from '@cw/domain';
import { Store } from '../../core/store';
import { Toasts } from '../../core/toasts';
import { SHARED_PIPES } from '../../core/format';
import { FOUNDER_DEFAULTS, PROFILE_FIELDS } from '../../core/founder-defaults';
import { IdeaPool } from '../venture/idea-pool';
import { TeamPicker } from '../agent/team-picker';

interface JourneyStep { title: string; state: 'done' | 'current' | 'upcoming'; progress?: string }
type Stage = 'profile' | 'founding' | 'ideas' | 'vote' | 'team' | 'open';

/**
 * Getting started: one guided page for everything before the first venture (profile, the fixed
 * founding track of D40, idea pool and idea vote). The rest of the app stays locked until then.
 * The fixed founding track (D40): three decisions, voted on, before ideas (D49). Each venture then has its own proof goal (D50). */
import { Working } from '../agent/working';
@Component({
  selector: 'app-founding',
  imports: [Working, FormsModule, RouterLink, IdeaPool, TeamPicker, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:860px">
      <header class="stack tight">
        <h1>{{ lastStopped() ? 'Pick your next venture' : 'Getting started' }}</h1>
        <p class="sub">{{ lastStopped() ? 'Your last venture was stopped, so you are back to choosing one. Your profile and direction carry over; the rest of the app opens again once the next venture is chosen.' : 'A few steps to choose your first venture and its team. The rest of the app opens once they start work.' }}</p>
        @if (lastStopped(); as v) { <p class="notice small"><span>{{ v.name }} was stopped. Its history stays in the records. Your team can help: ask them for ideas, or give a worker an assignment on <a routerLink="/team">Your team</a>.</span></p> }
      </header>

      <section class="card journey" aria-label="Progress">
        <div class="row between">
          <h2 class="small muted">Your progress</h2>
          <span class="faint small">{{ stepsDone() }} of {{ journey().length }} done</span>
        </div>
        <ol class="timeline">
          @for (st of journey(); track st.title; let i = $index) {
            <li [class.done]="st.state === 'done'" [class.current]="st.state === 'current'" [class.viewing]="viewing() === i" [attr.aria-current]="viewing() === i ? 'step' : null">
              @if (canGo(i)) {
                <button type="button" class="go" (click)="goTo(i)" [title]="viewing() === i ? 'You are here' : 'Go back to ' + st.title.toLowerCase()">
                  <span class="dot" aria-hidden="true">{{ st.state === 'done' ? '✓' : i + 1 }}</span>
                  <span class="t">{{ st.title }}</span>
                  @if (st.progress) { <span class="p faint small">{{ st.progress }}</span> }
                </button>
              } @else {
                <span class="dot" aria-hidden="true">{{ st.state === 'done' ? '✓' : i + 1 }}</span>
                <span class="t">{{ st.title }}</span>
                @if (st.progress) { <span class="p faint small">{{ st.progress }}</span> }
              }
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
          <p class="muted">The rest of the app is unlocked. Your team now works on the venture by itself, taking turns, and stops when something needs you: a vote, a question or a task. Big calls, like building, come to you as decisions to vote on, with the evidence for and against.</p>
          <div class="row"><a class="btn primary" routerLink="/">Go to the dashboard</a><a class="btn" routerLink="/venture">See the venture</a></div>
        </section>
      } @else if (stage() === 'team') {
        <app-team-picker />
      } @else if (stage() === 'profile') {
        <section class="card stack" aria-labelledby="profile-h">
          <span class="eyebrow">{{ editingProfile() ? 'Your profile' : 'Step 1 · Founder profile' }}</span>
          <h2 id="profile-h">{{ editingProfile() ? 'Update your profile' : 'Tell the workers about yourself' }}</h2>
          <p class="muted">{{ editingProfile() ? 'Workers read this before every idea search. Be specific about what you use, play and know: that is where the best small tools come from.' : 'Their advice and ideas build on this. The problems you have run into matter most. You can change it any time in Settings.' }}</p>
          <div class="notice warn small"><span>⚠</span><span>The workers' <strong>web searches and page visits leave this computer</strong>. Don't include secrets, bank details or other people's personal information.</span></div>
          <div class="form-grid">
            @for (f of profileFields; track f.key) {
              <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                <textarea [(ngModel)]="profileDraft[f.key]" [name]="'pf-' + f.key" rows="3" maxlength="2000"></textarea></label>
            }
          </div>
          <div class="row end">
            @if (editingProfile()) { <button class="ghost" (click)="editingProfile.set(false)">Cancel</button> }
            <button class="primary" (click)="saveProfile()" [disabled]="store.busy()">{{ editingProfile() ? 'Save profile' : 'Save and continue' }}</button>
          </div>
        </section>
      } @else if (stage() === 'founding') {
        <section class="card stack" aria-labelledby="q">
          <div class="row between">
            <span class="eyebrow">Step 2 · Set your direction · {{ phaseIndex() + 1 }} of 3</span>
            @if (decided()[current()]) { <span class="chip good">Decided</span> }
          </div>
          @if (!reviewing()) { <p class="muted small">Three decisions set your direction. The workers look for ideas that fit them. Take them in any order; workers recommend each one, you decide.</p> }
          <ol class="track" aria-label="Founding decisions">
            @for (fd of phaseDefs(); track fd.key; let i = $index) {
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
                <div style="flex:1"><app-working [purposes]="['founding_advice']" /></div>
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
          <span class="eyebrow">{{ stage() === 'vote' ? 'Step 4 · Vote on an idea' : 'Step 3 · Gather ideas' }}</span>
          <h2>{{ stage() === 'vote' ? 'Pick the idea to pursue' : (lastStopped() ? 'Bring ideas for your next vote' : 'Bring ideas for your first vote') }}</h2>
          <p class="muted">{{ stage() === 'vote' ? 'Approve every idea you would be happy with. The winner becomes your venture.' : 'Bring your own ideas: a worker researches each one and sends back a sharpened one-page version. You can also ask workers to brainstorm. When you like the list, open the idea vote.' }}</p>
        </section>
        @if (stage() === 'ideas') {
          <p class="faint small">Ideas not right? Workers build on your profile and direction. Click a finished step above to change either.</p>
        }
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
    .timeline li.done .dot { background: linear-gradient(var(--good-soft), var(--good-soft)), var(--surface); color: var(--good); border-color: var(--good); }
    .timeline li.current .dot { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .timeline .t { font-size: .82rem; line-height: 1.25; color: var(--text-2); }
    .timeline li.current .t { color: var(--text); font-weight: 600; }
    .timeline li.finale .dot { color: var(--warn); }
    .timeline .go { all: unset; position: relative; z-index: 1; cursor: pointer; display: flex; flex-direction: inherit; align-items: center; gap: .3rem; padding: .2rem .35rem; border-radius: var(--radius, 8px); }
    .timeline .go:hover .t { color: var(--text); text-decoration: underline; text-underline-offset: 3px; }
    .timeline .go:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .timeline li.viewing .t { color: var(--text); font-weight: 600; }
    .timeline li.viewing.done .dot { box-shadow: 0 0 0 4px var(--good-soft); }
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
  private toasts = inject(Toasts);
  protected defs = FOUNDING_DECISIONS;
  protected missions = MISSION_OPTIONS;
  protected describe = describeFoundingValue;

  protected current = signal<FoundingKey>('mission');
  protected customCriterion = '';
  protected extraCriteria = signal<string[]>([]);
  protected principles = BUSINESS_PRINCIPLES;
  protected form = { mission: 'for_profit' as Mission, areas: [''], criteria: [...DEFAULT_CRITERIA.slice(0, 5)] };
  protected additions: Record<FoundingKey, string[]> = { mission: [], focus_areas: [], selection_criteria: [] };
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
  protected ventureChosen = computed(() => !!this.store.activeVenture());
  protected lastStopped = computed(() => this.store.pastVentures().at(-1) ?? null);
  private profileTask = computed(() => this.store.state().humanTasks.find(t => t.special === 'founder_profile' && t.state === 'claimed') ?? null);
  // The profile counts once it has content, however its task ended up (it can also be edited in Settings).
  private profileDone = computed(() => !this.profileTask() && Object.values(this.store.state().profile ?? {}).some(v => !!v));
  private openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected soloOwner = computed(() => this.store.state().members.length <= 1);
  /** The owners chose to update their profile from the idea step. */
  protected editingProfile = signal(false);
  /** A decided founding decision the owners chose to look at again. */
  protected reviewing = signal<FoundingKey | null>(null);

  // D49/D50 order: profile (in setup) → mission, focus, criteria → idea pool → idea vote → venture opens.
  protected directionDone = computed(() => DIRECTION_KEYS.every(k => !!this.decided()[k]));
  protected phaseKeys = computed<FoundingKey[]>(() => DIRECTION_KEYS);
  protected phaseDefs = computed(() => FOUNDING_DECISIONS.filter(d => this.phaseKeys().includes(d.key)));
  protected phaseIndex = computed(() => Math.max(0, this.phaseKeys().indexOf(this.current())));
  protected stage = computed<Stage>(() => {
    if (!this.profileDone() || this.editingProfile()) return 'profile';
    if (!this.directionDone() || this.reviewing()) return 'founding';
    if (!this.ventureChosen()) return this.openBallot() ? 'vote' : 'ideas';
    if (this.store.staffing()) return 'team';
    return 'open';
  });

  protected journey = computed<JourneyStep[]>(() => {
    const directionCount = DIRECTION_KEYS.filter(k => !!this.decided()[k]).length;
    const ideas = (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').length;
    const venture = this.ventureChosen();
    const done = [this.profileDone(), directionCount === 3, venture || !!this.openBallot(), venture, venture && !this.store.staffing()];
    const firstOpen = done.indexOf(false);
    const state = (i: number): JourneyStep['state'] => (done[i] ? 'done' : i === firstOpen ? 'current' : 'upcoming');
    return [
      { title: 'Set up and profile', state: state(0) },
      { title: 'Set your direction', state: state(1), progress: `${directionCount} of 3` },
      { title: 'Gather ideas', state: state(2), progress: !venture && ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : undefined },
      { title: 'Vote on an idea', state: state(3) },
      { title: 'Build your team', state: state(4) },
    ];
  });
  /** Which timeline step the page is showing. */
  protected viewing = computed(() => ({ profile: 0, founding: 1, ideas: 2, vote: 3, team: 4, open: -1 } as Record<Stage, number>)[this.stage()]);
  /** Finished steps and the current one can be opened again from the timeline. */
  protected canGo(i: number) {
    const st = this.journey()[i]?.state;
    if (this.stage() === 'open' || !st || st === 'upcoming') return false;
    if (this.ventureChosen() && (i === 2 || i === 3)) return false;
    if (i >= 2) return this.directionDone() && this.profileDone();
    return true;
  }
  protected goTo(i: number) {
    if (i === 0) { if (!this.editingProfile()) this.editProfile(); return; }
    this.editingProfile.set(false);
    if (i === 1) { if (!this.reviewing() && this.directionDone()) this.pick(DIRECTION_KEYS[0]); return; }
    this.reviewing.set(null);
  }
  protected stepsDone = computed(() => this.journey().filter(s => s.state === 'done').length);


  constructor() {
    // Move on to the next open decision once the current one is decided.
    effect(() => {
      const decided = this.decided();
      if (this.reviewing()) return;
      const cur = this.current();
      if (decided[cur] || !this.phaseKeys().includes(cur)) { const next = this.phaseKeys().find(k => !decided[k]); if (next) this.current.set(next); }
    });
  }

  protected pick(key: FoundingKey) {
    this.current.set(key);
    this.reviewing.set(this.decided()[key] ? key : null);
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
  protected editProfile() {
    this.profileDraft = this.initialProfile();
    this.editingProfile.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  protected async saveProfile() {
    const t = this.profileTask();
    if (!t) {
      if (await this.store.dispatch({ type: 'UpdateProfile', profile: this.profileDraft }, 'Profile saved. New idea searches will use it.')) this.editingProfile.set(false);
      return;
    }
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
    const firstOpen = this.phaseKeys().find(k => !this.decided()[k]);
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
      {
        // Workers often reword the built-in criteria; show those as the built-in option, not a second copy.
        const criteria = dedupeCriteria(v.criteria);
        this.extraCriteria.set(criteria.filter(c => !DEFAULT_CRITERIA.includes(c)));
        this.form.criteria = criteria;
      }
        break;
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
    const existing = matchCriterion(c, this.criteriaOptions());
    if (existing !== c) {
      if (!this.form.criteria.includes(existing)) this.form.criteria = [...this.form.criteria, existing];
      this.customCriterion = '';
      this.toasts.success(`Already on the list, so it is checked: "${existing}"`);
      return;
    }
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
    }
  }
}
