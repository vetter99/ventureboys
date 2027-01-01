import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { JOB_TIER, MAX_TEAM_SIZE, MODEL_TIERS, ModelTier, WORKER_TEMPLATES, WorkerInput, WorkerJob, jobTitle, modelSpend, recommendedTeam, tierDef, recommendedTier } from '@cw/domain';
import { startingTier } from './model-picker';
import { Store } from '../../core/store';

interface Pick { job: WorkerJob; why: string; worker: WorkerInput; state: 'pick' | 'on_team' }

/** D62: after a venture is chosen, the owners pick its team and press Start work. Nothing runs before that. */
@Component({
  selector: 'app-team-picker',
  imports: [RouterLink, FormsModule],
  template: `
    @if (venture(); as v) {
      <section class="card accent stack" aria-labelledby="pick-h">
        <span class="eyebrow">Build your team</span>
        <h2 id="pick-h">Who works on {{ v.name }}?</h2>
        <p class="muted">Pick the team for this venture. Nothing starts until you press Start work. Your current workers stay on the team.</p>

        @if (team().length) {
          <div>
            <h3 class="h3">Already on the team</h3>
            <ul class="people">
              @for (w of team(); track w.id) {
                <li class="person"><strong>{{ w.name }}</strong><span class="muted small">{{ title(w.job) }}</span><span class="chip small" [class.hosted]="w.tier !== 'local'">{{ tierName(w.tier) }}</span></li>
              }
            </ul>
          </div>
        }

        <div>
          <h3 class="h3">{{ fromPlan() ? 'What the kickoff plan asks for' : 'Recommended for this idea' }}</h3>
          @if (planning()) { <p class="small muted">Your Team Lead is writing the kickoff plan, including which roles it needs. These suggestions update when it's done.</p> }
          <div class="grid">
            @for (p of picks(); track p.job) {
              <label class="pick" [class.on]="chosen().has(p.job)" [class.off]="p.state !== 'pick'">
                @if (p.state === 'pick') {
                  <input type="checkbox" [checked]="chosen().has(p.job)" (change)="toggle(p.job)" [disabled]="!chosen().has(p.job) && full()" />
                }
                <span class="body">
                  <span class="row small" style="gap:.4rem; flex-wrap:wrap">
                    <strong>{{ title(p.job) }}</strong>
                    @if (p.state === 'pick') {
                      <select class="tier-select" [ngModel]="tierFor(p.job)" (ngModelChange)="setTier(p.job, $event)" [name]="'t-' + p.job" [attr.aria-label]="'Model for the ' + title(p.job)">
                        @for (t of tiers; track t.key) { <option [value]="t.key" [disabled]="t.key !== 'local' && !connected()">{{ t.name }}{{ t.key === tierOf(p.job) ? ' (recommended)' : '' }}</option> }
                      </select>
                    }
                    <span class="faint">{{ tierDefOf(tierFor(p.job)).runCostHint }}</span>
                  </span>
                  <span class="small">{{ p.why }}</span>
                  @if (p.state === 'pick') { <span class="faint small">Hires {{ p.worker.name }}</span> }
                  @if (p.state === 'on_team') { <span class="chip good small">Already on the team</span> }
                </span>
              </label>
            }
          </div>
          @if (!connected()) { <p class="small notice"><span>Claude isn't connected, so everyone starts on the free Local model. <a routerLink="/settings" [queryParams]="{ tab: 'models' }">Connect Claude</a> to pick the recommended models; you can switch anyone's model later from Team.</span></p> }
          @if (full()) { <p class="faint small">The team can have up to {{ max }} workers besides the Team Lead during the beta.</p> }
        </div>

        <p class="faint small">{{ costLine() }}</p>
        <div class="row" style="flex-wrap:wrap">
          <button class="primary" (click)="start()" [disabled]="store.busy() || (!chosen().size && !team().length)">{{ startLabel() }}</button>
          <a class="btn ghost" routerLink="/team" [queryParams]="{ hire: 1 }">Hire someone else first</a>
        </div>
      </section>
    }
  `,
  styles: `
    .h3 { font-size: .9rem; margin: .2rem 0 .5rem; color: var(--text-2); }
    .person { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
    .tier-select { width: auto; padding: .1rem .35rem; font-size: .8rem; }
    .people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .35rem; }
    .grid { display: grid; gap: .6rem; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
    .pick { display: flex; gap: .6rem; align-items: flex-start; padding: .75rem .85rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); cursor: pointer; }
    .pick.on { border-color: var(--accent); background: var(--accent-soft); }
    .pick.off { cursor: default; }
    .pick input { margin-top: .2rem; }
    .body { display: flex; flex-direction: column; gap: .3rem; }
    .chip.hosted { border-color: color-mix(in srgb, var(--accent) 45%, var(--border)); color: var(--accent); }
    .lock { color: var(--text-2); }
  `,
})
export class TeamPicker {
  protected store = inject(Store);
  private router = inject(Router);
  protected max = MAX_TEAM_SIZE;
  protected venture = computed(() => { const v = this.store.activeVenture(); return v && !v.teamReadyAt ? v : null; });
  protected team = computed(() => this.store.workers());
  /** D72: one limit for the company's team; the Team Lead doesn't count. */
  private mineCount = computed(() => this.team().filter(w => w.job !== 'team_lead').length);
  protected planning = computed(() => this.store.runs().some(r => r.purpose === 'kickoff' && (r.state === 'queued' || r.state === 'running')));
  protected fromPlan = computed(() => !!this.venture()?.kickoff?.rolesNeeded?.length);

  protected picks = computed<Pick[]>(() => {
    const v = this.venture();
    if (!v) return [];
    const connected = this.store.state().modelSettings.connected;
    const taken = new Set(this.team().map(w => w.name.toLowerCase()));
    // D72: the roles the Team Lead's kickoff plan asks for, or a first guess from the idea.
    const roles = v.kickoff?.rolesNeeded?.length ? v.kickoff.rolesNeeded : recommendedTeam(v);
    return roles.map(r => {
      const t = WORKER_TEMPLATES.find(x => x.job === r.job);
      const worker: WorkerInput = { name: t?.name ?? jobTitle(r.job), job: r.job, style: t?.style ?? 'careful', direction: t?.direction ?? '', templateKey: t?.key ?? null };
      const onTeam = this.team().some(w => w.job === r.job) || taken.has(worker.name.toLowerCase());
      // D75: every role can be picked; without Claude it starts on Local.
      return { job: r.job, why: r.why, worker, state: onTeam ? 'on_team' : 'pick' };
    });
  });

  /** Everything available is picked to begin with, up to the hiring limit. */
  private picked = signal<Set<WorkerJob> | null>(null);
  protected chosen = computed(() => {
    const explicit = this.picked();
    if (explicit) return new Set([...explicit].filter(j => this.picks().some(p => p.job === j && p.state === 'pick')));
    const room = Math.max(0, this.max - this.mineCount());
    return new Set(this.picks().filter(p => p.state === 'pick').slice(0, room).map(p => p.job));
  });
  protected localNames = computed(() => this.team().filter(w => w.tier === 'local').map(w => w.name).join(' and ') || 'a Local worker');
  protected full = computed(() => this.mineCount() + this.chosen().size >= this.max);

  protected toggle(j: WorkerJob) {
    const next = new Set(this.chosen());
    if (next.has(j)) next.delete(j); else next.add(j);
    this.picked.set(next);
  }

  protected startLabel = computed(() => {
    const n = this.chosen().size;
    return n ? `Hire ${n} and start work` : 'Start work with the current team';
  });

  protected costLine = computed(() => {
    const hosted = [...this.chosen()].map(j => this.tierFor(j)).concat(this.team().map(w => w.tier)).filter(t => t !== 'local');
    if (!hosted.length) return 'Everyone on this team runs on the free local model.';
    const cap = modelSpend(this.store.state(), this.store.now()).capUsd;
    return `Claude workers cost money per run. Spending stops at your $${cap.toFixed(2)} daily cap, and local workers keep going.`;
  });

  protected get tiers() { return MODEL_TIERS.filter(t => !(this.store.state().modelSettings.noLocal && t.key === 'local')); }
  protected connected = computed(() => this.store.state().modelSettings.connected);
  private tierPicks = signal<Partial<Record<WorkerJob, ModelTier>>>({});
  protected tierFor(j: WorkerJob): ModelTier { return this.tierPicks()[j] ?? startingTier(j, this.connected(), this.store.state().modelSettings); }
  protected setTier(j: WorkerJob, t: ModelTier) { this.tierPicks.update(m => ({ ...m, [j]: t })); }
  protected tierDefOf(t: ModelTier) { return tierDef(t); }
  protected title(j: WorkerJob) { return jobTitle(j); }
  protected tierOf(j: WorkerJob) { return recommendedTier(this.store.state(), j); }
  protected tierName(t: Parameters<typeof tierDef>[0]) { return tierDef(t).name; }
  protected costHint(j: WorkerJob) { return tierDef(JOB_TIER[j]).runCostHint; }
  protected article(t: string) { return `${/^([AEIOU]|SEO)/i.test(t) ? 'an' : 'a'} ${t}`; }

  protected async start() {
    const hires = this.picks().filter(p => this.chosen().has(p.job)).map(p => ({ ...p.worker, tier: this.tierFor(p.job) }));
    const v = this.venture();
    if (await this.store.dispatch({ type: 'StartVentureWork', hires }, `Work on ${v?.name ?? 'the venture'} has started.`)) void this.router.navigateByUrl('/');
  }
}
