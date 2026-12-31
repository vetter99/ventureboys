import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../core/store';
import { SHARED_PIPES, TERMS } from '../core/format';
import { Theme, ThemeChoice } from '../core/theme';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ...SHARED_PIPES],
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
            <p class="locked-note faint small">Opens once your venture is set up</p>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Dashboard</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Proposals</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Venture</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Tasks</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <span class="locked" aria-disabled="true" title="Opens once your venture is set up"><span>Finances</span><svg aria-hidden="true" viewBox="0 0 16 16" width="13" height="13"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>
            <a routerLink="/settings" routerLinkActive="active">Settings</a>
          } @else {
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard
            @if (store.decisionCount()) { <span class="count" [attr.aria-label]="store.decisionCount() + ' decisions waiting'">{{ store.decisionCount() }}</span> }
          </a>
          <a routerLink="/proposals" routerLinkActive="active">Proposals
            @if (proposalCount()) { <span class="count">{{ proposalCount() }}</span> }
          </a>
          <a routerLink="/venture" routerLinkActive="active">Venture</a>
          <div class="group" [class.open]="tasksOpen()">
            <button type="button" class="group-head" [class.has-active]="inTasks()" [attr.aria-expanded]="tasksOpen()" aria-controls="nav-tasks" (click)="toggle('tasks')">
              <svg class="caret" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Tasks
              <span class="grow"></span>
              @if (!tasksOpen() && taskCount()) { <span class="count">{{ taskCount() }}</span> }
            </button>
            @if (tasksOpen()) {
              <div class="sub" id="nav-tasks">
                <a routerLink="/tasks" routerLinkActive="active">Human
                  @if (taskCount()) { <span class="count" [attr.aria-label]="taskCount() + ' items need you'">{{ taskCount() }}</span> }
                </a>
                <a routerLink="/workers" routerLinkActive="active">Workers @if (store.agentStatus() === 'working') { <span class="chip good">working</span> }</a>
              </div>
            }
          </div>
          <div class="group" [class.open]="financesOpen()">
            <button type="button" class="group-head" [class.has-active]="inFinances()" [attr.aria-expanded]="financesOpen()" aria-controls="nav-finances" (click)="toggle('finances')">
              <svg class="caret" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Finances
            </button>
            @if (financesOpen()) {
              <div class="sub" id="nav-finances">
                <a routerLink="/finances/treasury" routerLinkActive="active">Treasury</a>
                <a routerLink="/finances/shares" routerLinkActive="active">Shares</a>
              </div>
            }
          </div>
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
            <a class="metric-link" routerLink="/finances/treasury"><span class="faint small">Available</span> <strong>{{ store.credits().available | cr }}</strong></a>
            <app-tip align="end" label="available credits" [text]="terms.credits" />
          </span>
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
    .group-head { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: .4rem; width: 100%; padding: .5rem .65rem; border-radius: 6px; color: var(--text-2); cursor: pointer; }
    .group-head:hover { color: var(--text); background: var(--surface-2); }
    .group-head:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .group-head.has-active { color: var(--text); }
    .caret { flex: none; transition: transform .12s; color: var(--text-3); }
    .group.open .caret { transform: rotate(90deg); }
    .grow { flex: 1; }
    .sub { display: flex; flex-direction: column; gap: .15rem; margin-left: 1.05rem; padding-left: .5rem; border-left: 1px solid var(--border); }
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
  protected taskCount = computed(() => this.store.openQuestions().length + this.store.tasksToVerify().length);
  protected terms = TERMS;
  protected theme = inject(Theme);
  protected themes: { value: ThemeChoice; label: string }[] = [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }];

  private router = inject(Router);
  private url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  protected inTasks = computed(() => /^\/(tasks|workers)(\/|\?|$)/.test(this.url()));
  protected inFinances = computed(() => /^\/finances(\/|\?|$)/.test(this.url()));

  // Menu groups remember whether they are open; a group always opens when you navigate into it.
  protected tasksOpen = signal(this.remembered('tasks'));
  protected financesOpen = signal(this.remembered('finances'));
  constructor() {
    effect(() => { if (this.inTasks()) this.tasksOpen.set(true); });
    effect(() => { if (this.inFinances()) this.financesOpen.set(true); });
  }
  protected toggle(group: 'tasks' | 'finances') {
    const sig = group === 'tasks' ? this.tasksOpen : this.financesOpen;
    sig.set(!sig());
    try { localStorage.setItem(`vb.nav.${group}`, sig() ? '1' : '0'); } catch { /* storage unavailable */ }
  }
  private remembered(group: string): boolean {
    try { return localStorage.getItem(`vb.nav.${group}`) !== '0'; } catch { return true; }
  }
}
