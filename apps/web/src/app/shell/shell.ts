import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../core/store';
import { SHARED_PIPES, TERMS } from '../core/format';
import { usd } from '../pages/settings/costs';

import { Working } from '../pages/agent/working';
@Component({
  selector: 'app-shell',
  imports: [Working, RouterOutlet, RouterLink, RouterLinkActive, ...SHARED_PIPES],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="layout">
      <aside class="sidebar">
        @if (store.activeVenture(); as v) {
          <a class="venture" routerLink="/records/venture" title="Venture details"><span class="eyebrow">Current venture</span><span class="vname">{{ v.name }}</span></a>
        }
        <nav aria-label="Main">
          @if (store.gettingStarted()) {
            <a routerLink="/founding" routerLinkActive="active">Getting started</a>
            <p class="locked-note faint small">{{ store.pastVentures().length ? 'Opens once your next venture is chosen' : 'Opens once your venture is set up' }}</p>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Home</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            @if (store.activeVenture()) {
              <a routerLink="/team" routerLinkActive="active">Team <app-working compact /></a>
            } @else {
              <span class="locked" aria-disabled="true" title="Opens once an idea is voted in"><span>Team</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            }
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Records</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <a routerLink="/settings" routerLinkActive="active">Settings</a>
          } @else {
            <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Home
              @if (needCount()) { <span class="count" [attr.aria-label]="needCount() + ' things need you'">{{ needCount() }}</span> }
            </a>
            <a routerLink="/team" routerLinkActive="active">Team <app-working compact /></a>
            <a routerLink="/records" routerLinkActive="active">Records</a>
            <a routerLink="/settings" routerLinkActive="active">Settings</a>
          }
        </nav>
        <!-- D73: what the team is spending, always in view. -->
        <a class="spend" [class.warn]="store.spend().autoCapReached" routerLink="/settings" [queryParams]="{ tab: 'models' }" title="Claude spend. Opens Settings → Models.">
          @if (store.state().modelSettings.connected) {
            <span class="small">Claude today <strong>{{ usd(store.spend().today) }}</strong> of {{ usd(store.spend().capUsd) }}</span>
            <span class="meter"><span [style.width.%]="capPct()"></span></span>
            <span class="faint small">{{ usd(store.spend().month) }} this month@if (store.spend().capReached) { · cap reached } @else if (store.spend().autoCapReached) { · automatic work paused }</span>
          } @else {
            <span class="faint small">Free local models only</span>
          }
        </a>
        <!-- D80: who you are signed in as, with a quick switch (shared devices, or a new owner). -->
        @if (store.me(); as m) {
          @if (store.hosted() || store.state().members.length > 1) {
            <p class="whoami faint small">Signed in as <strong>{{ m.displayName }}</strong> · <button class="linkish" (click)="switchOwner()">Switch</button></p>
          }
        }
      </aside>
      <div class="content">
        <header class="topbar">
          <span class="grow"></span>
          @if (!store.gettingStarted()) {
          <span class="metric">
            <a class="metric-link" routerLink="/records/shares"><span class="faint small">Your shares</span> <strong>{{ store.myUnits() | sh }}</strong> <span class="chip">{{ store.myPct() }}</span></a>
            <app-tip align="end" label="your shares" [text]="terms.shares + ' ' + terms.sharePct" />
          </span>
          }
        </header>
        <main id="main" tabindex="-1"><router-outlet /></main>
      </div>
    </div>
  `,
  styles: `
    .whoami { margin: .6rem .2rem 0; }
    .linkish { background: none; border: 0; padding: 0; color: var(--accent, #c2410c); cursor: pointer; font: inherit; text-decoration: underline; }
    .skip { position: absolute; left: -999px; top: .5rem; background: var(--accent); color: var(--accent-ink); padding: .4rem .8rem; border-radius: 6px; z-index: 100; }
    .skip:focus { left: .5rem; }
    .layout { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
    .sidebar { position: sticky; top: 3px; height: calc(100vh - 3px); display: flex; flex-direction: column; gap: 1.25rem; padding: 1.25rem .9rem; border-right: 1px solid var(--border); background: var(--surface-2); }
    .eyebrow { font-size: .75rem; margin-bottom: .05rem; }
    .venture { display: block; color: var(--text-2); border-radius: 6px; padding: .35rem .65rem; }
    .venture:hover { background: var(--surface-2); color: var(--text); text-decoration: none; }
    .vname { display: block; font-size: .92rem; font-weight: 600; color: var(--text); line-height: 1.3; word-break: break-word; }
    nav { display: flex; flex-direction: column; gap: .15rem; }
    .spend { margin-top: auto; display: flex; flex-direction: column; gap: .3rem; padding: .6rem .65rem; border-top: 1px solid var(--border); color: var(--text-2); }
    .spend:hover { text-decoration: none; color: var(--text); }
    .spend .meter { height: 4px; background: var(--border); border-radius: 2px; overflow: hidden; }
    .spend .meter span { display: block; height: 100%; background: var(--accent); }
    .spend.warn { color: var(--warn); }
    .spend.warn .meter span { background: var(--warn); }
    nav a { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .5rem .65rem; border-radius: 6px; color: var(--text-2); }
    nav a:hover { color: var(--text); background: var(--surface-2); text-decoration: none; }
    nav a.active { color: var(--accent-strong); background: var(--accent-soft); font-weight: 600; }
    .grow { flex: 1; }
    .metric-link { display: inline-flex; gap: .4rem; align-items: baseline; color: inherit; border-radius: 6px; padding: .1rem .3rem; }
    .metric-link:hover { background: var(--surface-2); text-decoration: none; }
    .metric { align-items: center !important; gap: .25rem !important; }
    .locked { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .5rem .65rem; border-radius: 6px; color: var(--text-3); cursor: not-allowed; opacity: .75; }
    .locked-note { margin: .7rem .65rem .1rem; font-size: .75rem; }
    .topbar { display: flex; align-items: center; gap: .75rem; padding: .7rem 2rem; border-bottom: 1px solid var(--border); background: var(--bg); position: sticky; top: 3px; z-index: 10; flex-wrap: wrap; }
    .metric { display: inline-flex; gap: .4rem; align-items: baseline; }
    main:focus { outline: none; }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { position: static; height: auto; }
      nav { flex-direction: row; flex-wrap: wrap; }
        .topbar { padding: .6rem 1rem; }
    }
  `,
})
export class Shell {
  protected store = inject(Store);
  /** Everything on Home's "Needs you" list. */
  protected needCount = computed(() => this.store.decisionCount() + this.store.activeTasks().filter(t => t.special !== 'founder_profile').length);
  protected usd = usd;
  protected capPct = computed(() => { const s = this.store.spend(); return s.capUsd ? Math.min(100, (s.today / s.capUsd) * 100) : 0; });
  protected terms = TERMS;
  private router = inject(Router);

  protected async switchOwner() {
    await this.store.signOut();
    void this.router.navigateByUrl('/who');
  }
}
