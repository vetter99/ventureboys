import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './core/store';
import { Shell } from './shell/shell';

const requireOrg: CanActivateFn = () => (inject(Store).org() ? true : inject(Router).createUrlTree(['/setup']));
const requireNoOrg: CanActivateFn = () => (inject(Store).org() ? inject(Router).createUrlTree(['/']) : true);

export const routes: Routes = [
  { path: 'setup', canActivate: [requireNoOrg], title: 'Set up · VentureBoys', loadComponent: () => import('./pages/setup/setup').then(m => m.SetupPage) },
  {
    path: '',
    component: Shell,
    canActivate: [requireOrg],
    canActivateChild: [requireOrg],
    children: [
      { path: '', title: 'Dashboard · VentureBoys', loadComponent: () => import('./pages/dashboard/dashboard').then(m => m.DashboardPage) },
      { path: 'proposals', title: 'Proposals · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-list').then(m => m.ProposalListPage) },
      { path: 'proposals/new', title: 'New proposal · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-new').then(m => m.ProposalNewPage) },
      { path: 'proposals/:id', title: 'Proposal · VentureBoys', loadComponent: () => import('./pages/proposals/proposal-detail').then(m => m.ProposalDetailPage) },
      { path: 'founding', title: 'Founding decisions · VentureBoys', loadComponent: () => import('./pages/founding/founding').then(m => m.FoundingPage) },
      { path: 'venture', title: 'Venture · VentureBoys', loadComponent: () => import('./pages/venture/venture').then(m => m.VenturePage) },
      { path: 'tasks', title: 'Human tasks & Questions · VentureBoys', loadComponent: () => import('./pages/tasks/tasks').then(m => m.TasksPage) },
      { path: 'workers', title: 'Workers · VentureBoys', loadComponent: () => import('./pages/agent/agent').then(m => m.AgentPage) },
      { path: 'agent', redirectTo: 'workers' },
      { path: 'finances', pathMatch: 'full', redirectTo: 'finances/treasury' },
      { path: 'finances/treasury', title: 'Treasury · VentureBoys', data: { tab: 'treasury' }, loadComponent: () => import('./pages/treasury/treasury').then(m => m.TreasuryPage) },
      { path: 'finances/shares', title: 'Shares · VentureBoys', data: { tab: 'shares' }, loadComponent: () => import('./pages/treasury/treasury').then(m => m.TreasuryPage) },
      { path: 'treasury', redirectTo: 'finances/treasury' },
      { path: 'settings', title: 'Settings · VentureBoys', loadComponent: () => import('./pages/settings/settings').then(m => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
