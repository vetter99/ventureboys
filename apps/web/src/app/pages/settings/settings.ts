import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BUSINESS_PRINCIPLES, FounderProfile, describeFraction, formatShares, memberUnits, outstandingUnits } from '@cw/domain';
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
        <button role="tab" [attr.aria-selected]="tab() === 'profile'" (click)="tab.set('profile')">Your profile</button>
        <button role="tab" [attr.aria-selected]="tab() === 'owners'" (click)="tab.set('owners')">Owners</button>
        <button role="tab" [attr.aria-selected]="tab() === 'charter'" (click)="tab.set('charter')">Charter</button>
        <button role="tab" [attr.aria-selected]="tab() === 'principles'" (click)="tab.set('principles')">Principles</button>
        <button role="tab" [attr.aria-selected]="tab() === 'models'" (click)="tab.set('models')">Models</button>
        <button role="tab" [attr.aria-selected]="tab() === 'system'" (click)="tab.set('system')">System</button>
      </div>

      @if (tab() === 'profile') {
      <section class="card" aria-labelledby="prof">
        <div class="card-head"><h2 id="prof">{{ store.state().members.length > 1 ? store.me()?.displayName + '\u2019s founder profile' : 'Founder profile' }}</h2>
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
            @for (f of fields; track f.key) { <dt>{{ f.label }}</dt><dd>{{ store.myProfile()?.[f.key] || '—' }}</dd> }
            <dt>Idea criteria</dt><dd>@for (c of store.myProfile()?.ideaCriteria ?? []; track c) { <span class="crit">{{ c }}</span> } @empty { — }</dd>
          </dl>
        }
        <p class="faint small" style="margin-top:.75rem">{{ store.state().members.length > 1 ? 'The idea criteria are shared: changing them changes them for every owner. ' : '' }}{{ store.hosted() ? 'Stored on the company\u2019s server.' : 'Stored on this computer.' }} Workers may use parts of it in web search queries, so keep secrets out.</p>
      </section>

      } @else if (tab() === 'owners') {
      <section class="card" aria-labelledby="owners-h">
        <div class="card-head"><h2 id="owners-h">Owners</h2></div>
        <div class="table-wrap">
          <table class="small">
            <thead><tr><th scope="col">Owner</th><th scope="col" class="num">Shares</th><th scope="col" class="num">Share</th></tr></thead>
            <tbody>
              @for (o of owners(); track o.id) {
                <tr><td>{{ o.name }}{{ o.id === store.me()?.id ? ' (you)' : '' }}{{ o.founder ? ' · founder' : '' }}</td><td class="num">{{ o.units.toLocaleString('en-US') }}</td><td class="num">{{ o.pct }}</td></tr>
              }
            </tbody>
          </table>
        </div>
        <p class="faint small" style="margin-top:.6rem">Everyone works as one of the company's CEOs. Shares only count in votes on big decisions (money, shares, the rules, starting over).</p>
      </section>

      <section class="card" aria-labelledby="invite-h" style="margin-top:1rem">
        <div class="card-head"><h2 id="invite-h">Invite someone</h2></div>
        @if (!store.hosted()) {
          <p class="muted small">This copy of the app runs on your computer, so nobody else can reach it. Invite links work on the shared, hosted app.</p>
        }
        <p class="small">Send this link. Whoever opens it can join as a new owner, with an equal share, or sign in as an existing owner.</p>
        @if (invite(); as link) {
          <div class="row keyrow"><input type="text" [value]="link" readonly aria-label="Invite link" (focus)="$any($event.target).select()" /><button class="small" (click)="copy(link)">Copy</button></div>
        } @else {
          <div class="row"><button class="small" (click)="loadInvite()">Show the invite link</button></div>
        }
        <p class="faint small" style="margin-top:.6rem">Treat it like a key: anyone with it can join or act as any owner. If it gets out, make a new one; old copies stop working, and nobody who is already in is signed out.</p>
        <div class="row" style="margin-top:.4rem"><button class="ghost small" (click)="renewInvite()">Make a new link</button></div>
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
          @if (store.hosted()) {
          <dt>Phase</dt><dd>3: the shared app for several owners</dd>
          <dt>Storage</dt><dd>A SQLite file on the company's server (Fly.io).</dd>
          } @else {
          <dt>Phase</dt><dd>1b: local workers</dd>
          <dt>Storage</dt><dd>A SQLite file on this computer (<code>data/ventureboys.db</code> in the project folder).</dd>
          }
          <dt>Model</dt><dd>Local workers run through Ollama on this computer, and their data isn't sent to an AI company. Claude workers (Light, Standard and Advanced) use Claude (see Models).</dd>
          <dt>Network</dt><dd>The workers' web searches (to Brave), the public pages they read and, for Claude workers (Light, Standard and Advanced) only, Claude (Anthropic).</dd>
        </dl>
      </section>

      @if (!store.hosted()) {
      <section class="card warn" aria-labelledby="reset">
        <div class="card-head"><h2 id="reset">Start over</h2></div>
        <p>Permanently delete <strong>{{ store.org()?.name }}</strong> from this browser: decisions, ledgers, ventures, tasks, history. There's no undo, and nothing outside this browser is affected.</p>
        <label class="field" style="margin-top:.8rem; max-width:420px"><span class="small">Type the organization name to confirm</span><input type="text" [(ngModel)]="confirmName" name="confirm" autocomplete="off" /></label>
        <div class="row" style="margin-top:.8rem"><button class="danger solid" (click)="startOver()" [disabled]="confirmName.trim() !== store.org()?.name">Delete and start over</button></div>
      </section>
      }
      }
    </div>
  `,
  styles: `
    .keyrow input { flex: 1; min-width: 0; }
  `,
})
export class SettingsPage {
  protected terms = TERMS;
  private route = inject(ActivatedRoute);
  protected tab = signal<'profile' | 'owners' | 'charter' | 'principles' | 'models' | 'system'>(
    (['profile', 'owners', 'charter', 'principles', 'models', 'system'] as const).find(x => x === this.route.snapshot.queryParamMap.get('tab')) ?? 'profile');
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

  protected invite = signal<string | null>(null);
  protected owners = computed(() => {
    const s = this.store.state();
    const total = outstandingUnits(s) || 1;
    return s.members.map(m => { const units = memberUnits(s, m.id); return { id: m.id, name: m.displayName, founder: m.founder, units, pct: `${((units / total) * 100).toFixed(1).replace(/\.0$/, '')}%` }; });
  });

  protected async loadInvite() { this.invite.set(await this.store.inviteLink()); }

  protected async renewInvite() {
    if (!confirm('Make a new invite link? The old one stops working. Nobody who is already in is signed out.')) return;
    const link = await this.store.inviteLink(true);
    if (link) { this.invite.set(link); this.toasts.success('New invite link made. The old one no longer works.'); }
  }

  protected async copy(link: string) {
    try { await navigator.clipboard.writeText(link); this.toasts.success('Invite link copied.'); } catch { this.toasts.error('Couldn\u2019t copy. Select the link and copy it yourself.'); }
  }

  protected startEdit() {
    const p = this.store.myProfile() ?? { ...this.draft, ideaCriteria: [...(this.store.state().profile?.ideaCriteria ?? [])] };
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
