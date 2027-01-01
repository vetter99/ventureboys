import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './core/store';
import { Shell } from './shell/shell';

const requireOrg: CanActivateFn = () => (inject(Store).org() ? true : inject(Router).createUrlTree(['/setup']));
/** Until the first venture is chosen, everything except getting started and Settings is locked. */
const unlocked: CanActivateFn = () => (inject(Store).gettingStarted() ? inject(Router).createUrlTree(['/founding']) : true);
const requireNoOrg: CanActivateFn = () => (inject(Store).org() ? inject(Router).createUrlTree(['/']) : true);

export const routes: Routes = [
  { path: 'setup', canActivate: [requireNoOrg], title: 'Set up · VentureBoys', loadComponent: () => import('./pages/setup/setup').then(m => m.SetupPage) },
  {
    path: '',
    component: Shell,
    canActivate: [requireOrg],
    canActivateChild: [requireOrg],
    children: [
      { path: '', canActivate: [unlocked], title: 'Dashboard · VentureBoys', loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.DashboardPage) },
      { path: 'proposals', pathMatch: 'full', redirectTo: 'decisions' },
      { path: 'proposals/new', redirectTo: 'decisions/new' },
      { path: 'proposals/:id', redirectTo: 'decisions/:id' },
      { path: 'decisions', canActivate: [unlocked], title: 'Decisions · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-list').then(m => m.ProposalListPage) },
      { path: 'decisions/new', canActivate: [unlocked], title: 'New decision · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-new').then(m => m.ProposalNewPage) },
      { path: 'decisions/:id', title: 'Decision · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-detail').then(m => m.ProposalDetailPage) },
      { path: 'founding', title: 'Getting started · VentureBoys', loadComponent: () => import('./pages/founding/founding').then(m => m.FoundingPage) },
      { path: 'venture', canActivate: [unlocked], title: 'Venture · VentureBoys', loadComponent: () => import('./pages/venture/venture').then(m => m.VenturePage) },
      { path: 'product', canActivate: [unlocked], title: 'Product · VentureBoys', loadComponent: () => import('./pages/product/product').then(m => m.ProductPage) },
      { path: 'tasks', canActivate: [unlocked], title: 'Human tasks · VentureBoys', loadComponent: () => import('./pages/tasks/tasks').then(m => m.TasksPage) },
      { path: 'workers', redirectTo: 'team' },
      { path: 'team', title: 'Your team · VentureBoys', loadComponent: () => import('./pages/agent/agent').then(m => m.AgentPage) },
      { path: 'agent', redirectTo: 'workers' },
      { path: 'finances', pathMatch: 'full', redirectTo: 'finances/shares' },
      // D55: credits are switched off for now; the treasury page is hidden.
      { path: 'finances/treasury', redirectTo: 'finances/shares' },
      { path: 'finances/shares', canActivate: [unlocked], title: 'Shares · VentureBoys', data: { tab: 'shares' }, loadComponent: () => import('./pages/treasury/treasury').then(m => m.TreasuryPage) },
      { path: 'treasury', redirectTo: 'finances/shares' },
      { path: 'settings', title: 'Settings · VentureBoys', loadComponent: () => import('./pages/settings/settings').then(m => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
