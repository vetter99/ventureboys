import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../core/store';
import { SHARED_PIPES, TERMS } from '../core/format';
import { Theme, ThemeChoice } from '../core/theme';

import { Working } from '../pages/agent/working';
@Component({
  selector: 'app-shell',
  imports: [Working, RouterOutlet, RouterLink, RouterLinkActive, ...SHARED_PIPES],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">
          <span class="logo" aria-hidden="true">◆</span>
          <div>
            <div class="org">{{ store.org()?.name }}</div>
          </div>
        </div>
        <nav aria-label="Main">
          @if (store.gettingStarted()) {
            <a routerLink="/founding" routerLinkActive="active">Getting started</a>
            <p class="locked-note faint small">{{ store.pastVentures().length ? 'Opens once your next venture is chosen' : 'Opens once your venture is set up' }}</p>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Dashboard</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Decisions</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Venture</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <a routerLink="/team" routerLinkActive="active">Your team <app-working compact /></a>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Human tasks</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Shares</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <a routerLink="/settings" routerLinkActive="active">Settings</a>
          } @else {
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard
            @if (store.decisionCount()) { <span class="count" [attr.aria-label]="store.decisionCount() + ' decisions waiting'">{{ store.decisionCount() }}</span> }
          </a>
          <a routerLink="/decisions" routerLinkActive="active">Decisions
            @if (proposalCount()) { <span class="count">{{ proposalCount() }}</span> }
          </a>
          <a routerLink="/venture" routerLinkActive="active">Venture</a>
          <a routerLink="/product" routerLinkActive="active">Product</a>
          <a routerLink="/team" routerLinkActive="active">Your team <app-working compact /></a>
          <a routerLink="/tasks" routerLinkActive="active">Human tasks
            @if (taskCount()) { <span class="count" [title]="taskCount() + (taskCount() === 1 ? ' task is' : ' tasks are') + ' open to claim'" [attr.aria-label]="taskCount() + ' open to claim'">{{ taskCount() }}</span> }
          </a>
          <a routerLink="/finances/shares" routerLinkActive="active">Shares</a>
          <a routerLink="/settings" routerLinkActive="active">Settings</a>
          }
        </nav>
        <div class="theme" role="radiogroup" aria-label="Appearance">
          @for (t of themes; track t.value) {
            <button type="button" role="radio" [attr.aria-checked]="theme.choice() === t.value" [class.on]="theme.choice() === t.value" (click)="theme.set(t.value)" [title]="t.label">{{ t.label }}</button>
          }
        </div>
      </aside>
      <div class="content">
        @if (!store.gettingStarted()) {
        <header class="topbar">
          @if (store.activeVenture(); as v) { <a class="chip" routerLink="/venture">{{ v.name }}</a> }
          <span class="grow"></span>
          <span class="metric">
            <a class="metric-link" routerLink="/finances/shares"><span class="faint small">Your shares</span> <strong>{{ store.myUnits() | sh }}</strong> <span class="chip">{{ store.myPct() }}</span></a>
            <app-tip align="end" label="your shares" [text]="terms.shares + ' ' + terms.sharePct" />
          </span>
        </header>
        }
        <main id="main" tabindex="-1"><router-outlet /></main>
      </div>
    </div>
  `,
  styles: `
    .skip { position: absolute; left: -999px; top: .5rem; background: var(--accent); color: var(--accent-ink); padding: .4rem .8rem; border-radius: 6px; z-index: 100; }
    .skip:focus { left: .5rem; }
    .layout { display: grid; grid-template-columns: 232px minmax(0, 1fr); min-height: 100vh; }
    .sidebar { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 1.25rem; padding: 1.25rem .9rem; border-right: 1px solid var(--border); background: var(--surface); }
    .brand { display: flex; gap: .65rem; align-items: center; padding: 0 .4rem; }
    .logo { color: var(--accent); font-size: 1.3rem; }
    .org { font-weight: 600; line-height: 1.2; word-break: break-word; }
    nav { display: flex; flex-direction: column; gap: .15rem; }
    nav a { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .5rem .65rem; border-radius: 6px; color: var(--text-2); }
    nav a:hover { color: var(--text); background: var(--surface-2); text-decoration: none; }
    nav a.active { color: var(--text); background: var(--accent-soft); }
    .grow { flex: 1; }
    .metric-link { display: inline-flex; gap: .4rem; align-items: baseline; color: inherit; border-radius: 6px; padding: .1rem .3rem; }
    .metric-link:hover { background: var(--surface-2); text-decoration: none; }
    .metric { align-items: center !important; gap: .25rem !important; }
    .theme { margin-top: auto; display: flex; gap: 2px; padding: 3px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); }
    .theme button { all: unset; flex: 1; text-align: center; cursor: pointer; font-size: .75rem; padding: .3rem .2rem; border-radius: 5px; color: var(--text-3); }
    .theme button:hover { color: var(--text); }
    .theme button.on { background: var(--surface); color: var(--text); box-shadow: var(--shadow); }
    .theme button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .locked { display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .5rem .65rem; border-radius: 6px; color: var(--text-3); cursor: not-allowed; opacity: .75; }
    .locked-note { margin: .7rem .65rem .1rem; font-size: .75rem; }
    .topbar { display: flex; align-items: center; gap: .75rem; padding: .7rem 2rem; border-bottom: 1px solid var(--border); background: var(--bg); position: sticky; top: 0; z-index: 10; flex-wrap: wrap; }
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
  protected proposalCount = computed(() => this.store.drafts().length + this.store.openProposals().length);
  /** Human tasks open for anyone to claim. */
  protected taskCount = computed(() => this.store.state().humanTasks.filter(x => x.state === 'open').length);
  protected terms = TERMS;
  protected theme = inject(Theme);
  protected themes: { value: ThemeChoice; label: string }[] = [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }];

}
