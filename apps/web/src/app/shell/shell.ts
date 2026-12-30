import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../core/store';
import { SHARED_PIPES } from '../core/format';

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
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard
            @if (store.decisionCount()) { <span class="count" [attr.aria-label]="store.decisionCount() + ' decisions waiting'">{{ store.decisionCount() }}</span> }
          </a>
          @if (!store.foundingComplete()) {
            <a routerLink="/founding" routerLinkActive="active">Founding <span class="count" [attr.aria-label]="store.foundingLeft().length + ' founding decisions left'">{{ store.foundingLeft().length }}</span></a>
          }
          <a routerLink="/proposals" routerLinkActive="active">Proposals
            @if (proposalCount()) { <span class="count">{{ proposalCount() }}</span> }
          </a>
          <a routerLink="/venture" routerLinkActive="active">Venture</a>
          <a routerLink="/tasks" routerLinkActive="active">Human tasks
            @if (taskCount()) { <span class="count">{{ taskCount() }}</span> }
          </a>
          <a routerLink="/workers" routerLinkActive="active">Workers @if (store.agentStatus() === 'working') { <span class="chip good">working</span> }</a>
          <a routerLink="/finances" routerLinkActive="active">Finances</a>
          <a routerLink="/settings" routerLinkActive="active">Settings</a>
        </nav>
        <p class="disclaimer faint small">CR and SH are virtual. No cash value; SH is not equity.</p>
      </aside>
      <div class="content">
        <header class="topbar">
          @if (store.activeVenture(); as v) { <a class="chip" routerLink="/venture">{{ v.name }}</a> }
          <span class="grow"></span>
          <span class="metric" title="Credits available to authorize">
            <span class="faint small">Available</span> <strong>{{ store.credits().available | cr }}</strong>
          </span>
          <span class="metric" title="Your virtual shares">
            <span class="faint small">Your shares</span> <strong>{{ store.myUnits() | sh }}</strong>
          </span>
          <a class="chip" routerLink="/workers" [class.good]="store.agentStatus() === 'working'" [class.warn]="store.agentStatus() === 'paused' || store.agentStatus() === 'offline'" [title]="store.activity() || 'Workers status'">
            Workers: {{ store.agentStatus() }}
          </a>
        </header>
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
    .disclaimer { margin-top: auto; padding: 0 .4rem; }
    .topbar { display: flex; align-items: center; gap: .75rem; padding: .7rem 2rem; border-bottom: 1px solid var(--border); background: var(--bg); position: sticky; top: 0; z-index: 10; flex-wrap: wrap; }
    .metric { display: inline-flex; gap: .4rem; align-items: baseline; }
    main:focus { outline: none; }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { position: static; height: auto; }
      nav { flex-direction: row; flex-wrap: wrap; }
      .disclaimer { margin-top: 0; }
      .topbar { padding: .6rem 1rem; }
    }
  `,
})
export class Shell {
  protected store = inject(Store);
  protected proposalCount = computed(() => this.store.drafts().length + this.store.openProposals().length);
  protected taskCount = computed(() => this.store.openQuestions().length + this.store.tasksToVerify().length);
}
