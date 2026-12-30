import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  DEFAULT_CRITERIA, FOUNDING_DECISIONS, BUSINESS_PRINCIPLES, FOUNDING_KEYS, FoundingKey, FoundingValue, MISSION_OPTIONS, Mission, describeFoundingValue,
} from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

interface JourneyStep { title: string; state: 'done' | 'current' | 'upcoming'; progress?: string; detail: string; cta?: string; link?: string; query?: Record<string, string> }

/** The fixed founding track (D40): four decisions, voted on, before workers start venture work. */
@Component({
  selector: 'app-founding',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:860px">
      <header class="stack tight">
        <h1>Founding decisions</h1>
        <p class="sub">Four decisions that set the direction before any venture work starts. Each is decided by vote. Workers recommend; you decide.</p>
      </header>

      @if (!ventureChosen()) {
        <section class="card journey" aria-labelledby="gs">
          <div class="row between">
            <h2 id="gs" class="small muted">Getting started</h2>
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
            <li class="finale" [class.done]="ventureChosen()">
              <span class="dot" aria-hidden="true">★</span>
              <span class="t">Venture opens</span>
            </li>
          </ol>
          @if (currentStep(); as cs) {
            <div class="row between now">
              <span><strong>Now:</strong> {{ cs.detail }}</span>
              @if (cs.link) { <a class="btn small primary" [routerLink]="cs.link" [queryParams]="cs.query ?? null">{{ cs.cta }}</a> }
            </div>
          }
          <p class="faint small">Once a venture is chosen, the rest opens up: workers research it, ask you for human tasks like customer calls, and bring you proposals to vote on.</p>
        </section>
      }

      <details class="card principles">
        <summary><strong>How we pursue ideas</strong> <span class="faint small">· side business principles every worker follows</span></summary>
        <ul class="small">
          @for (pr of principles; track pr.title) { <li><strong>{{ pr.title }}.</strong> {{ pr.text }} <span class="faint">({{ pr.source }})</span></li> }
        </ul>
      </details>

      <ol class="track" aria-label="Founding track">
        @for (d of defs; track d.key; let i = $index) {
          <li>
            <button class="step" [class.current]="current() === d.key" [class.done]="!!decided()[d.key]" (click)="current.set(d.key)" [attr.aria-current]="current() === d.key ? 'step' : null">
              <span class="n">{{ decided()[d.key] ? '✓' : i + 1 }}</span>{{ d.title }}
            </button>
          </li>
        }
      </ol>

      @if (allDone()) {
        <p class="notice info"><span>✓</span><span>The founding track is complete. Workers are working inside these decisions. To change one later, choose it above and put a new choice to a vote.</span></p>
      } @else {
        <div class="row small">
          @if (adviceBusy()) {
            <span class="faint">Workers: {{ store.runningRun()?.purpose === 'founding_advice' ? (store.activity() || 'preparing recommendations…') : 'recommendations queued' }}</span>
          } @else {
            <span class="faint">{{ adviceCount() ? 'Workers have recommended ' + adviceCount() + ' of 4.' : 'No worker recommendations yet.' }}</span>
            <button class="small" (click)="askAdvice()" [disabled]="store.busy()">{{ adviceCount() ? 'Ask again' : 'Ask workers for recommendations' }}</button>
          }
        </div>
      }

      @if (def(); as d) {
        <section class="card stack" aria-labelledby="q">
          <div class="row between">
            <span class="faint small">Decision {{ index() + 1 }} of 4 · {{ d.title }}</span>
            @if (decided()[d.key]; as dec) { <span class="chip good">Decided</span> }
            @else if (pending(d.key); as p) { <a class="chip info" [routerLink]="['/proposals', p.id]">{{ p.status === 'OPEN' ? 'Vote open' : 'Draft' }}</a> }
          </div>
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
                      <input type="text" [(ngModel)]="form.areas[i]" [name]="'area' + i" maxlength="120" [placeholder]="i === 0 ? 'e.g. Organizing our rec-league games' : ''" /></label>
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
              <p class="faint small">A commitment is someone who tries a manual version, pre-orders or pays. Compliments don't count.</p>
              <p class="faint small">This becomes the default continue/stop rule for every venture.</p>
            }
          }

          <div class="additions">
            <span class="small"><strong>Your own additions</strong> <span class="faint">· anything else every worker should know about this</span></span>
            @for (x of additions[d.key]; track $index; let i = $index) {
              <div class="row addition"><span class="grow">{{ x }}</span><button class="ghost small" (click)="removeAddition(d.key, i)" aria-label="Remove">✕</button></div>
            }
            <div class="row"><input type="text" [(ngModel)]="newAddition" name="newAddition" maxlength="300" placeholder="e.g. We won't build anything that needs league referees to change how they work" style="flex:1" (keydown.enter)="addAddition(d.key)" /><button class="small" (click)="addAddition(d.key)">+ Add</button></div>
          </div>

          <div class="row end">
            @if (pending(d.key); as p) {
              <a class="btn primary" [routerLink]="['/proposals', p.id]">Go to the vote</a>
            } @else {
              <button class="primary" (click)="propose(d.key)" [disabled]="store.busy()">{{ decided()[d.key] ? 'Propose a change' : 'Put to a vote' }}</button>
            }
          </div>
        </section>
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
  private router = inject(Router);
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

  // ---- Getting started timeline: everything before the first venture opens.
  protected ventureChosen = computed(() => this.store.state().ventures.length > 0);
  protected journey = computed<JourneyStep[]>(() => {
    const s = this.store.state();
    const profileDone = s.humanTasks.some(t => t.special === 'founder_profile' && (t.state === 'submitted' || t.state === 'verified'));
    const decidedCount = FOUNDING_KEYS.filter(k => !!this.decided()[k]).length;
    const ideas = (s.ideas ?? []).filter(i => i.state === 'candidate').length;
    const ballot = (s.ideaBallots ?? []).find(b => b.status === 'OPEN');
    const venture = this.ventureChosen();
    const done = [true, profileDone, decidedCount === 4, venture || !!ballot, venture];
    const firstOpen = done.indexOf(false);
    const state = (i: number): JourneyStep['state'] => (done[i] ? 'done' : i === firstOpen ? 'current' : 'upcoming');
    const voted = ballot?.ballots.some(x => x.memberId === this.store.founder()?.id);
    return [
      { title: 'Set up', state: state(0), detail: '' },
      { title: 'Founder profile', state: state(1), detail: 'Tell the workers about yourself so their advice fits you.', cta: 'Complete profile', link: '/tasks', query: { tab: 'progress' } },
      { title: 'Founding decisions', state: state(2), progress: `${decidedCount} of 4`, detail: `Decide ${4 - decidedCount} more founding decision${4 - decidedCount === 1 ? '' : 's'} below. Workers can recommend each one.` },
      { title: 'Fill the idea pool', state: state(3), progress: ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : undefined, detail: ideas ? `${ideas} idea${ideas === 1 ? '' : 's'} in the pool. Add more or open the idea vote when you like the list.` : 'Workers suggest ideas that fit your decisions. You can add your own too.', cta: 'Open idea pool', link: '/venture' },
      { title: 'Vote on an idea', state: state(4), detail: voted ? 'You voted. Waiting on the other owners.' : 'Approve every idea you would be happy to pursue. The winner becomes your venture.', cta: voted ? 'View vote' : 'Vote', link: '/venture' },
    ];
  });
  protected stepsDone = computed(() => this.journey().filter(s => s.state === 'done').length);
  protected currentStep = computed(() => this.journey().find(s => s.state === 'current') ?? null);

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

  protected async propose(key: FoundingKey) {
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
    }, 'Founding decision put to a vote.');
    if (ok) {
      const p = this.store.state().proposals.find(x => x.number === before);
      if (p) await this.router.navigate(['/proposals', p.id]);
    }
  }
}
