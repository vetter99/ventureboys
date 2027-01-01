import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AgentRun, HiredWorker, JOB_TIER, MAX_TEAM_SIZE, ModelTier, purposeText, tierDef, tierReady, WORKER_JOBS, WORKER_STYLES, WORKER_TEMPLATES, WorkerInput, WorkerJob, WorkerStyle, WorkerTemplate, jobTitle,
} from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';
import { RunLog } from './run-log';
import { CompanyCosts } from '../settings/costs';
import { TeamPicker } from './team-picker';
import { ModelPicker, startingTier } from './model-picker';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]!.toUpperCase()).join('');

/** D53: hire, direct and let go of your AI workers. */
@Component({
  selector: 'app-worker-team',
  imports: [FormsModule, RouterLink, RunLog, CompanyCosts, TeamPicker, ModelPicker, ...SHARED_PIPES],
  template: `
    @if (store.staffing()) { <div style="margin-bottom:1rem"><app-team-picker /></div> }
    <section class="card" aria-labelledby="team-h">
      <div class="card-head">
        <h2 id="team-h">Your team</h2>
        <span class="chip" [class.good]="mine().length > 0">{{ mine().length }} of {{ max }} on the team</span>
      </div>
      <p class="muted small">The team belongs to the company, not to whoever hired them: every owner can hire, edit or let go of anyone. They take turns working on the venture by themselves. To give one of them something specific, ask through your Team Lead, who checks it against the plan and what the other owners asked for.</p>
      <app-company-costs [compact]="true" />

      @if (team().length) {
        <div class="grid cols-3" style="margin-top:1rem">
          @for (w of team(); track w.id) {
            <article class="worker" [class.busy]="store.runningRun()?.workerId === w.id">
              @if (editing() === w.id) {
                <form (ngSubmit)="saveEdit(w)" class="stack">
                  <label class="field"><span class="small">Name</span><input type="text" [(ngModel)]="edit.name" name="e-name" maxlength="40" required /></label>
                  @if (w.job === 'team_lead') { <p class="small muted">Job: Team Lead. Every team keeps one.</p> } @else {
                  <label class="field"><span class="small">Job</span>
                    <select [(ngModel)]="edit.job" name="e-job">@for (j of jobs; track j.key) { <option [value]="j.key">{{ j.title }}</option> }</select></label>
                  }
                  <app-model-picker [(tier)]="edit.tier!" [job]="edit.job" name="e-tier" [label]="w.name" [compact]="true" />
                  <label class="field"><span class="small">Working style</span>
                    <select [(ngModel)]="edit.style" name="e-style">@for (s of styles; track s.key) { <option [value]="s.key">{{ s.label }}</option> }</select></label>
                  <label class="field"><span class="small">Focus <span class="field-hint">What the owners want this worker to focus on</span></span><textarea [(ngModel)]="edit.direction" name="e-dir" rows="3" maxlength="300"></textarea></label>
                  <div class="row"><button type="submit" [disabled]="store.busy() || !edit.name.trim()">Save</button><button type="button" class="ghost" (click)="editing.set(null)">Cancel</button></div>
                </form>
              } @else {
                <div class="who">
                  <span class="avatar" aria-hidden="true">{{ initials(w.name) }}</span>
                  <div>
                    <strong>{{ w.name }}</strong>
                    <div class="small muted">{{ title(w.job) }}</div>
                  </div>
                </div>
                <div class="row small" style="margin-top:.6rem; flex-wrap:wrap">
                  <span class="chip">{{ styleLabel(w.style) }}</span>
                  <span class="chip tier" [class.hosted]="w.tier !== 'local'" [attr.title]="tierInfo(w.tier)">{{ tierName(w.tier) }}</span>
                  @if (paused(w)) { <span class="chip warn" [title]="pauseWhy()">Paused</span> }
                  @if (store.runningRun()?.workerId === w.id) { <span class="chip good">Working now</span> }
                  <span class="faint">@if (w.job === 'team_lead') { Comes with every team } @else { Joined {{ w.hiredAt | ago: store.now() }} }</span>
                </div>
                @if (w.direction) { <p class="direction small">Focus: “{{ w.direction }}”</p> }
                @if (current(w); as r) {
                  <div class="current">
                    <p class="small"><strong>{{ r.state === 'running' ? 'Working on' : 'Up next' }}:</strong> {{ purpose(r) }}</p>
                    <app-run-log [run]="r" [limit]="3" />
                  </div>
                }
                @if (stats(w); as st) { <p class="faint small">{{ st.runs }} run{{ st.runs === 1 ? '' : 's' }} · last worked {{ st.last | ago: store.now() }}</p> } @else { <p class="faint small">No work yet</p> }
                @if (comingLater(w.job); as note) { <p class="faint small">{{ note }}</p> }
                @if (store.me()) {
                  @if (confirmLetGo() === w.id) {
                    <div class="notice warn small" style="margin-top:.6rem"><span>Let {{ w.name }} go? Their past work stays in the history.</span></div>
                    <div class="row" style="margin-top:.5rem"><button class="danger small" (click)="letGo(w)" [disabled]="store.busy()">Yes, let go</button><button class="ghost small" (click)="confirmLetGo.set(null)">Keep</button></div>
                  } @else {
                    <div class="actions">
                      <form class="assign" (ngSubmit)="assign(w)">
                        <label class="sr-only" [attr.for]="'as-' + w.id">Assignment for {{ w.name }}</label>
                        <textarea [id]="'as-' + w.id" [(ngModel)]="asks[w.id]" [name]="'as-' + w.id" rows="2" maxlength="600" [placeholder]="w.job === 'team_lead' ? 'Ask ' + first(w.name) + ' something…' : 'Ask ' + first(starter()) + ' to give ' + first(w.name) + ' something…'"></textarea>
                        <button type="submit" class="small" [disabled]="store.busy() || !(asks[w.id] || '').trim()">{{ w.job === 'team_lead' ? 'Ask' : 'Send via the Team Lead' }}</button>
                      </form>
                      <span class="pair"><button class="ghost small" (click)="startEdit(w)">Edit</button>@if (w.job !== 'team_lead') { <button class="ghost small" (click)="confirmLetGo.set(w.id)">Let go</button> }</span>
                    </div>
                  }
                }
              }
            </article>
          }
        </div>
      } @else {
        <div class="empty" style="margin-top:1rem"><p>Nobody hired yet. Until you hire someone, general staff do the work. Hire a ready-made worker below or build your own.</p></div>
      }
    </section>

    <section class="card" aria-labelledby="hire-h" style="margin-top:1rem">
      <div class="card-head"><h2 id="hire-h">Hire a worker</h2></div>
      @if (!store.activeVenture()) {
        <p class="notice small"><span>Your team forms once you pick a venture: you'll choose who works on it right after the idea vote. Until then, your team lead, {{ starter() }}, does the groundwork, like sharpening ideas.</span></p>
      } @else if (mine().length >= max) {
        <p class="notice small"><span>The team has {{ max }} workers besides the Team Lead, the most during the beta. Let one go to hire someone else.</span></p>
      } @else {
        <div class="tabs" role="tablist" aria-label="How to hire">
          <button role="tab" [attr.aria-selected]="mode() === 'custom'" (click)="mode.set('custom')">Build your own</button>
          <button role="tab" [attr.aria-selected]="mode() === 'ready'" (click)="mode.set('ready')">Ready-made</button>
        </div>

        @if (mode() === 'ready') {
          <p class="muted small">The roles small online software businesses hire most. Hire one as is, or customize first.</p>
          <div class="grid cols-3" style="margin-top:.8rem">
            @for (t of templates; track t.key) {
              <article class="worker">
                <div class="who">
                  <span class="avatar" aria-hidden="true">{{ initials(t.name) }}</span>
                  <div><strong>{{ t.name }}</strong><div class="small muted">{{ title(t.job) }}</div></div>
                </div>
                <p class="small" style="margin-top:.6rem">{{ summary(t.job) }}</p>
                <div class="row small" style="margin-top:.4rem"><span class="chip">{{ styleLabel(t.style) }}</span><span class="chip tier" [class.hosted]="startTier(t.job) !== 'local'" [attr.title]="tierInfo(startTier(t.job))">{{ tierName(startTier(t.job)) }}</span></div>
                <p class="direction small">“{{ t.direction }}”</p>
                <div class="actions">
                  @if (taken(t.name)) { <span class="chip good small">On the team</span> }
                  @else {
                    @if (locked(t.job)) { <p class="small lock">Runs on Local until you <a routerLink="/settings" [queryParams]="{ tab: 'models' }">connect Claude</a>; {{ tierName(tierOf(t.job)) }} is recommended.</p> }
                    <button class="small" (click)="hireTemplate(t)" [disabled]="store.busy()">Hire {{ first(t.name) }}</button>
                    <button class="ghost small" (click)="customize(t)">Customize first</button>
                  }
                </div>
              </article>
            }
          </div>
        } @else {
          <form (ngSubmit)="hireCustom()" class="stack" style="max-width:640px">
            <label class="field"><span>Name <span class="field-hint">Anything you like, e.g. a first and last name.</span></span>
              <input type="text" [(ngModel)]="draft.name" name="w-name" maxlength="40" required /></label>
            <fieldset class="field">
              <legend>Job</legend>
              <div class="options">
                @for (j of jobs; track j.key) {
                  <label class="option" [class.on]="draft.job === j.key">
                    <input type="radio" name="w-job" [value]="j.key" [ngModel]="draft.job" (ngModelChange)="pickJob($event)" />
                    <span><strong>{{ j.title }}</strong> <span class="faint small">{{ tierName(tierOf(j.key)) }} recommended</span><span class="small muted">{{ j.summary }}</span></span>
                  </label>
                }
              </div>
            </fieldset>
            <fieldset class="field">
              <legend>Working style</legend>
              <div class="options two">
                @for (s of styles; track s.key) {
                  <label class="option" [class.on]="draft.style === s.key">
                    <input type="radio" name="w-style" [value]="s.key" [(ngModel)]="draft.style" />
                    <span><strong>{{ s.label }}</strong><span class="small muted">{{ s.description }}</span></span>
                  </label>
                }
              </div>
            </fieldset>
            <app-model-picker [(tier)]="draft.tier!" [job]="draft.job" name="w-tier" [label]="draft.name" />
            <label class="field"><span>Focus <span class="field-hint">What the owners want this worker to focus on. They keep it in mind on every run, but the kickoff plan comes first.</span></span>
              <textarea [(ngModel)]="draft.direction" name="w-dir" rows="3" maxlength="300" placeholder="e.g. Focus on calculators and tools for sports fans and coaches."></textarea></label>
            <div class="row"><button type="submit" [disabled]="store.busy() || !draft.name.trim() || tierLocked(draft.tier)">Hire {{ first(draft.name) || 'worker' }}</button></div>
          </form>
        }
      }
    </section>
  `,
  styles: `
    .worker { border: 1px solid var(--border); border-radius: var(--radius); padding: 1rem 1.1rem; background: var(--surface-2); display: flex; flex-direction: column; }
    .worker.busy { border-color: color-mix(in srgb, var(--accent) 50%, var(--border)); }
    .who { display: flex; align-items: center; gap: .7rem; }
    .avatar { width: 2.4rem; height: 2.4rem; border-radius: 50%; display: grid; place-items: center; flex: none; font-weight: 600; font-size: .85rem; letter-spacing: .02em; background: var(--accent-soft); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); }
.actions { margin-top: auto; padding-top: .8rem; display: flex; flex-wrap: wrap; gap: .4rem .5rem; align-items: center; }
    .pair { display: inline-flex; gap: .25rem; }
    .assign { display: flex; flex-direction: column; gap: .4rem; width: 100%; }
    .assign button { align-self: flex-start; }
    .current { margin-top: .6rem; padding: .6rem .7rem; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); }
    .direction { margin: .6rem 0 .2rem; color: var(--text-2); font-style: italic; }
    .stack { display: flex; flex-direction: column; gap: .8rem; }
    fieldset { border: 0; padding: 0; margin: 0; }
    legend { font-weight: 500; margin-bottom: .4rem; }
    .options { display: grid; gap: .5rem; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
    .option { display: flex; gap: .6rem; align-items: flex-start; padding: .65rem .75rem; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; }
    .option.on { border-color: var(--accent); background: var(--accent-soft); }
    .option.off { opacity: .65; cursor: default; }
    .chip.tier.hosted { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); color: var(--accent); }
    .lock { margin: 0; color: var(--text-2); }
    .option input { margin-top: .2rem; }
    .option > span { display: flex; flex-direction: column; gap: .15rem; }
  `,
})
export class WorkerTeam {
  protected store = inject(Store);
  protected readonly max = MAX_TEAM_SIZE;
  /** D65: the team lead comes with every team, so it isn't a job you can hire for. */
  protected readonly jobs = WORKER_JOBS.filter(j => !j.lead);
  protected readonly styles = WORKER_STYLES;
  protected readonly templates = WORKER_TEMPLATES;
  protected readonly initials = initials;
  protected mode = signal<'ready' | 'custom'>('custom');
  protected editing = signal<string | null>(null);
  protected confirmLetGo = signal<string | null>(null);
  protected draft: WorkerInput = this.blank();
  protected edit: WorkerInput = this.blank();

  protected starter = computed(() => this.team().find(w => w.job === 'team_lead')?.name ?? 'the team');
  protected me = computed(() => this.store.me()?.id ?? null);
  protected team = computed(() => this.store.workers());
  /** D72: one limit for the company's whole team; the Team Lead doesn't count. */
  protected mine = computed(() => this.team().filter(w => w.job !== 'team_lead'));

  protected tierOf(j: WorkerJob): ModelTier { return JOB_TIER[j]; }
  protected tierName(t: ModelTier) { return tierDef(t).name; }
  protected tierInfo(t: ModelTier) { const d = tierDef(t); return `${d.name}: ${d.modelLabel}. ${d.summary}`; }
  protected locked(j: WorkerJob) { return JOB_TIER[j] !== 'local' && !this.store.state().modelSettings.connected; }
  /** D75: the model a new worker starts on: the job's recommended one, or Local until Claude is connected. */
  protected startTier(j: WorkerJob): ModelTier { return startingTier(j, this.store.state().modelSettings.connected, this.store.state().modelSettings); }
  protected tierLocked(t: ModelTier | undefined) { return !!t && t !== 'local' && !this.store.state().modelSettings.connected; }
  protected pickJob(j: WorkerJob) { this.draft.job = j; this.draft.tier = this.startTier(j); }
  protected article(title: string) { return `${/^([AEIOU]|SEO)/i.test(title) ? 'an' : 'a'} ${title}`; }
  /** D60: a hosted worker waits while Claude is disconnected or the daily cap is reached. */
  protected paused(w: HiredWorker) { return w.tier !== 'local' && !tierReady(this.store.state(), w.tier, this.store.now()); }
  protected pauseWhy() { return this.store.state().modelSettings.connected ? 'Daily spend cap reached, resumes tomorrow.' : 'Claude isn\u2019t connected. Connect it in Settings → Models.'; }
  protected current(w: HiredWorker) { return this.store.runs().find(r => r.workerId === w.id && (r.state === 'running' || r.state === 'queued')) ?? null; }
  protected purpose(r: AgentRun) { return purposeText(r.purpose); }
  protected title(j: WorkerJob) { return jobTitle(j); }
  protected summary(j: WorkerJob) { return WORKER_JOBS.find(x => x.key === j)?.summary ?? ''; }
  protected comingLater(j: WorkerJob) { return WORKER_JOBS.find(x => x.key === j)?.comingLater ?? null; }
  protected styleLabel(s: WorkerStyle) { return WORKER_STYLES.find(x => x.key === s)?.label ?? s; }
  protected first(name: string) { return name.trim().split(/\s+/)[0] ?? ''; }
  protected taken(name: string) { return this.team().some(w => w.name.toLowerCase() === name.toLowerCase()); }

  protected stats(w: HiredWorker): { runs: number; last: string } | null {
    const runs = this.store.runs().filter(r => r.workerId === w.id && r.state !== 'queued');
    if (!runs.length) return null;
    const last = runs.reduce((m, r) => { const at = r.endedAt ?? r.startedAt ?? r.createdAt; return at > m ? at : m; }, '');
    return { runs: runs.length, last };
  }

  protected async hireTemplate(t: WorkerTemplate) {
    const tier = this.startTier(t.job);
    await this.store.dispatch({ type: 'HireWorker', input: { name: t.name, job: t.job, style: t.style, direction: t.direction, templateKey: t.key, tier } }, `${t.name} joined the team on ${this.tierName(tier)}.`);
  }

  protected customize(t: WorkerTemplate) {
    this.draft = { name: t.name, job: t.job, style: t.style, direction: t.direction, templateKey: t.key, tier: this.startTier(t.job) };
    this.mode.set('custom');
  }

  protected async hireCustom() {
    const name = this.draft.name.trim();
    if (await this.store.dispatch({ type: 'HireWorker', input: { ...this.draft, name } }, `${name} joined the team.`)) {
      this.draft = this.blank();
    }
  }

  protected startEdit(w: HiredWorker) {
    this.edit = { name: w.name, job: w.job, style: w.style, direction: w.direction, tier: w.tier };
    this.confirmLetGo.set(null);
    this.editing.set(w.id);
  }

  protected async saveEdit(w: HiredWorker) {
    if (await this.store.dispatch({ type: 'UpdateWorker', workerId: w.id, input: { ...this.edit, name: this.edit.name.trim() } }, 'Saved.')) this.editing.set(null);
  }

  protected async letGo(w: HiredWorker) {
    if (await this.store.dispatch({ type: 'LetGoWorker', workerId: w.id }, `${w.name} has left the team.`)) this.confirmLetGo.set(null);
  }

  protected asks: Record<string, string> = {};
  protected async assign(w: HiredWorker) {
    const instruction = (this.asks[w.id] ?? '').trim();
    if (!instruction) return;
    const viaLead = w.job !== 'team_lead' && this.team().some(x => x.job === 'team_lead');
    const ok = w.job === 'team_lead'
      ? await this.store.dispatch({ type: 'AskTeamLead', message: instruction }, 'Sent to your Team Lead.')
      : await this.store.dispatch({ type: 'AssignWork', workerId: w.id, instruction }, viaLead ? `Sent to ${this.first(this.starter())}, who'll hand it to ${this.first(w.name)} unless it clashes with the plan or another owner.` : `${w.name} got the assignment. It goes next.`);
    if (ok) delete this.asks[w.id];
  }

  private blank(): WorkerInput {
    return { name: '', job: 'market_research_analyst', style: 'careful', direction: '', templateKey: null, tier: startingTier('market_research_analyst', this.store?.state().modelSettings.connected ?? false, this.store?.state().modelSettings) };
  }
}
