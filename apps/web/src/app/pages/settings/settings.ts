import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BUSINESS_PRINCIPLES, FounderProfile, describeFraction, formatShares } from '@cw/domain';
import { CriteriaPicker } from '../../core/criteria-picker';
import { Store } from '../../core/store';
import { Toasts } from '../../core/toasts';
import { SHARED_PIPES, TERMS } from '../../core/format';
import { ModelsSettings } from './models';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, RouterLink, ModelsSettings, CriteriaPicker, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:960px">
      <div class="page-head"><div><h1>Settings & Charter</h1><p class="sub">Your profile is yours to edit. Charter rules change only by constitutional decision.</p></div></div>

      <div class="tabs" role="tablist" aria-label="Settings sections">
        <button role="tab" [attr.aria-selected]="tab() === 'profile'" (click)="tab.set('profile')">Founder profile</button>
        <button role="tab" [attr.aria-selected]="tab() === 'charter'" (click)="tab.set('charter')">Charter</button>
        <button role="tab" [attr.aria-selected]="tab() === 'principles'" (click)="tab.set('principles')">Principles</button>
        <button role="tab" [attr.aria-selected]="tab() === 'models'" (click)="tab.set('models')">Models</button>
        <button role="tab" [attr.aria-selected]="tab() === 'system'" (click)="tab.set('system')">System</button>
      </div>

      @if (tab() === 'profile') {
      <section class="card" aria-labelledby="prof">
        <div class="card-head"><h2 id="prof">Founder profile</h2>
          @if (!editing()) { <button class="small" (click)="startEdit()">Edit</button> }</div>
        @if (editing()) {
          <div class="form-grid">
            @for (f of fields; track f.key) {
              <label class="field" [class.full]="f.full"><span>{{ f.label }}</span><textarea [(ngModel)]="draft[f.key]" [name]="f.key" rows="3" maxlength="2000"></textarea></label>
            }
          </div>
          <app-criteria-picker [(criteria)]="draft.ideaCriteria" />
          <div class="row end" style="margin-top:.8rem"><button class="ghost" (click)="editing.set(false)">Cancel</button><button class="primary" (click)="saveProfile()" [disabled]="store.busy()">Save profile</button></div>
        } @else {
          <dl class="facts">
            @for (f of fields; track f.key) { <dt>{{ f.label }}</dt><dd>{{ store.state().profile?.[f.key] || '—' }}</dd> }
            <dt>Idea criteria</dt><dd>@for (c of store.state().profile?.ideaCriteria ?? []; track c) { <span class="crit">{{ c }}</span> } @empty { — }</dd>
          </dl>
        }
        <p class="faint small" style="margin-top:.75rem">Stored on this computer. Workers may use parts of it in web search queries, so keep secrets out.</p>
      </section>

      } @else if (tab() === 'charter') {
      <section class="card" aria-labelledby="charter">
        <div class="card-head"><h2 id="charter">Charter v{{ charter().version }}</h2>
          <a class="btn small" routerLink="/records/decisions/new" [queryParams]="{ kind: 'AMEND_CHARTER' }">Propose a change</a></div>
        <dl class="facts">
          <dt>Organization</dt><dd>{{ store.org()?.name }}</dd>
          <dt>Started with</dt><dd>{{ store.org()?.startPath === 'own_idea' ? 'Own idea: ' + store.org()?.idea : 'Opportunity discovery from the founder profile' }}</dd>
          <dt>Voting</dt><dd>Share-weighted</dd>
          <dt>Ordinary decisions <app-tip label="ordinary decisions" [text]="terms.ordinary" /></dt><dd>{{ describe(r().ordinaryThreshold) }}</dd>
          <dt>Charter changes <app-tip label="charter changes" [text]="terms.constitutional" /></dt><dd>{{ describe(r().constitutionalThreshold) }}</dd>
          <dt>Quorum <app-tip label="quorum" [text]="terms.quorum" /></dt><dd>{{ r().quorum.num }}/{{ r().quorum.den }} of all share weight must vote</dd>
          
          <dt>Worker run caps</dt><dd>{{ r().runCaps.toolCalls }} tool calls · {{ r().runCaps.modelCalls }} model calls · {{ r().runCaps.minutes }} min · {{ r().dailySearchCap }} searches/day</dd>
        </dl>
        @if (store.state().charters.length > 1) {
          <h3 class="small muted" style="margin:1rem 0 .4rem">Version history</h3>
          <ul class="list small">
            @for (c of versions(); track c.id) {
              <li class="row between"><span>v{{ c.version }} · {{ c.sourceProposalId ? 'by decision' : 'founding charter' }}
                @if (c.sourceProposalId) { <a [routerLink]="['/records/decisions', c.sourceProposalId]">view</a> }</span><span class="faint">{{ c.effectiveAt | ago: store.now() }}</span></li>
            }
          </ul>
        }
      </section>

      } @else if (tab() === 'principles') {
      <section class="card">
        <div class="card-head"><h2>How we pursue ideas</h2></div>
        <p class="muted small" style="margin-bottom:.8rem">Built-in guardrails. Every worker run includes these, and every drafted decision is self-reviewed against them. Aimed at a simple, solid side business run online. Paraphrased from Paul Graham, The Mom Test and bootstrapping advice.</p>
        <ul class="list">
          @for (pr of principles; track pr.title) { <li><strong>{{ pr.title }}</strong><p class="muted small">{{ pr.text }}</p><p class="faint small">{{ pr.source }}</p></li> }
        </ul>
      </section>
      } @else if (tab() === 'models') {
      <app-models-settings />
      } @else {
      <section class="card" aria-labelledby="envs">
        <div class="card-head"><h2 id="envs">Environment</h2></div>
        <dl class="facts small">
          <dt>Phase</dt><dd>1b: local workers</dd>
          <dt>Storage</dt><dd>A SQLite file on this computer (<code>data/ventureboys.db</code> in the project folder).</dd>
          <dt>Model</dt><dd>Local workers run through Ollama on this computer, and their data isn't sent to an AI company. Claude workers (Light, Standard, Advanced and Frontier) use Claude (see Models).</dd>
          <dt>Network</dt><dd>The workers' web searches (to Brave), the public pages they read and, for Claude workers (Light, Standard, Advanced and Frontier) only, Claude (Anthropic).</dd>
        </dl>
      </section>

      <section class="card warn" aria-labelledby="reset">
        <div class="card-head"><h2 id="reset">Start over</h2></div>
        <p>Permanently delete <strong>{{ store.org()?.name }}</strong> from this browser: decisions, ledgers, ventures, tasks, history. There's no undo, and nothing outside this browser is affected.</p>
        <label class="field" style="margin-top:.8rem; max-width:420px"><span class="small">Type the organization name to confirm</span><input type="text" [(ngModel)]="confirmName" name="confirm" autocomplete="off" /></label>
        <div class="row" style="margin-top:.8rem"><button class="danger solid" (click)="startOver()" [disabled]="confirmName.trim() !== store.org()?.name">Delete and start over</button></div>
      </section>
      }
    </div>
  `,
})
export class SettingsPage {
  protected terms = TERMS;
  private route = inject(ActivatedRoute);
  protected tab = signal<'profile' | 'charter' | 'principles' | 'models' | 'system'>(
    (['profile', 'charter', 'principles', 'models', 'system'] as const).find(x => x === this.route.snapshot.queryParamMap.get('tab')) ?? 'profile');
  protected principles = BUSINESS_PRINCIPLES;
  protected store = inject(Store);
  private toasts = inject(Toasts);
  private router = inject(Router);
  protected describe = describeFraction;
  protected sh = formatShares;
  protected editing = signal(false);
  protected confirmName = '';
  protected draft: FounderProfile = { skills: '', experience: '', problems: '', customerAccess: '', assets: '', interests: '', inspiration: '', constraints: '', ideaCriteria: [] };
  protected fields: { key: Exclude<keyof FounderProfile, 'ideaCriteria'>; label: string; full?: boolean }[] = [
    { key: 'skills', label: 'Skills' }, { key: 'experience', label: 'Domain experience' },
    { key: 'problems', label: 'Problems you have run into', full: true },
    { key: 'customerAccess', label: 'Customer access' }, { key: 'assets', label: 'Assets and resources' },
    { key: 'interests', label: 'Interests' }, { key: 'constraints', label: 'Constraints' },
    { key: 'inspiration', label: 'Ideas you wish you had thought of', full: true },
  ];

  protected charter = computed(() => this.store.charter()!);
  protected r = computed(() => this.charter().rules);
  protected versions = computed(() => [...this.store.state().charters].reverse());

  protected startEdit() {
    const p = this.store.state().profile!;
    this.draft = { ...p, ideaCriteria: [...(p.ideaCriteria ?? [])] };
    this.editing.set(true);
  }

  protected async saveProfile() {
    if (await this.store.dispatch({ type: 'UpdateProfile', profile: this.draft }, 'Profile saved.')) this.editing.set(false);
  }

  protected async startOver() {
    if (this.confirmName.trim() !== this.store.org()?.name) return;
    await this.store.startOver();
    this.toasts.success('Organization deleted. Set up a new one whenever you like.');
    await this.router.navigateByUrl('/setup');
  }
}
