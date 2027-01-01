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
          <div class="ids">
            <div><div class="eyebrow">Company</div><div class="org">{{ store.org()?.name }}</div></div>
            @if (store.activeVenture(); as v) {
              <a class="venture" routerLink="/records/venture" title="Venture details"><span class="eyebrow">Current venture</span><span class="vname">{{ v.name }}</span></a>
            }
          </div>
        </div>
        <nav aria-label="Main">
          @if (store.gettingStarted()) {
            <a routerLink="/founding" routerLinkActive="active">Getting started</a>
            <p class="locked-note faint small">{{ store.pastVentures().length ? 'Opens once your next venture is chosen' : 'Opens once your venture is set up' }}</p>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Home</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <a routerLink="/team" routerLinkActive="active">Team <app-working compact /></a>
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
        <div class="theme" role="radiogroup" aria-label="Appearance">
          @for (t of themes; track t.value) {
            <button type="button" role="radio" [attr.aria-checked]="theme.choice() === t.value" [class.on]="theme.choice() === t.value" (click)="theme.set(t.value)" [title]="t.label">{{ t.label }}</button>
          }
        </div>
      </aside>
      <div class="content">
        @if (!store.gettingStarted()) {
        <header class="topbar">
          <span class="grow"></span>
          <span class="metric">
            <a class="metric-link" routerLink="/records/shares"><span class="faint small">Your shares</span> <strong>{{ store.myUnits() | sh }}</strong> <span class="chip">{{ store.myPct() }}</span></a>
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
    .brand { display: flex; gap: .65rem; align-items: flex-start; padding: 0 .4rem; }
    .logo { margin-top: .85rem; }
    .ids { display: flex; flex-direction: column; gap: .7rem; min-width: 0; }
    .eyebrow { display: block; font-size: .66rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--text-3); margin-bottom: .1rem; }
    .venture { display: block; color: var(--text-2); border-radius: 6px; margin: -.2rem -.35rem; padding: .2rem .35rem; }
    .venture:hover { background: var(--surface-2); color: var(--text); text-decoration: none; }
    .vname { display: block; font-size: .88rem; line-height: 1.3; word-break: break-word; }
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
  /** Everything on Home's "Needs you" list. */
  protected needCount = computed(() => this.store.decisionCount() + this.store.activeTasks().filter(t => t.special !== 'founder_profile').length);
  protected terms = TERMS;
  protected theme = inject(Theme);
  protected themes: { value: ThemeChoice; label: string }[] = [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }];

}
