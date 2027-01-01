import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './core/store';
import { Shell } from './shell/shell';

const requireOrg: CanActivateFn = () => (inject(Store).org() ? true : inject(Router).createUrlTree(['/setup']));
/** Until the first venture is chosen, everything except getting started and Settings is locked. */
const unlocked: CanActivateFn = () => (inject(Store).gettingStarted() ? inject(Router).createUrlTree(['/founding']) : true);
/** D70: the team opens once an idea has been gathered and voted in as the venture. */
const teamOpen: CanActivateFn = () => (inject(Store).activeVenture() ? true : inject(Router).createUrlTree(['/founding']));
/** D80: on the shared app, pick who you are before anything else. */
const requireMe: CanActivateFn = () => (inject(Store).me() || !inject(Store).org() ? true : inject(Router).createUrlTree(['/who']));
const requireNoOrg: CanActivateFn = () => (inject(Store).org() ? inject(Router).createUrlTree(['/']) : true);

export const routes: Routes = [
  { path: 'setup', canActivate: [requireNoOrg], title: 'VentureBoys', loadComponent: () => import('./pages/setup/setup').then(m => m.SetupPage) },
  { path: 'who', canActivate: [requireOrg], title: 'VentureBoys', loadComponent: () => import('./pages/who/who').then(m => m.WhoPage) },
  {
    path: '',
    component: Shell,
    canActivate: [requireOrg, requireMe],
    canActivateChild: [requireOrg, requireMe],
    children: [
      // D64: four places: Home (status), Team, Records (history and paperwork), Settings.
      { path: '', canActivate: [unlocked], title: 'VentureBoys', loadComponent: () => import('./pages/home/home').then(m => m.HomePage) },
      { path: 'founding', title: 'VentureBoys', loadComponent: () => import('./pages/founding/founding').then(m => m.FoundingPage) },
      { path: 'team', canActivate: [teamOpen], title: 'VentureBoys', loadComponent: () => import('./pages/agent/agent').then(m => m.AgentPage) },
      {
        path: 'records', canActivate: [unlocked], loadComponent: () => import('./pages/records/records').then(m => m.RecordsPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'decisions' },
          { path: 'decisions', title: 'VentureBoys', loadComponent: () => import('./pages/proposals/proposal-list').then(m => m.ProposalListPage) },
          { path: 'decisions/new', title: 'VentureBoys', loadComponent: () => import('./pages/proposals/proposal-new').then(m => m.ProposalNewPage) },
          { path: 'decisions/:id', title: 'VentureBoys', loadComponent: () => import('./pages/proposals/proposal-detail').then(m => m.ProposalDetailPage) },
          { path: 'venture', title: 'VentureBoys', loadComponent: () => import('./pages/venture/venture').then(m => m.VenturePage) },
          { path: 'shares', title: 'VentureBoys', loadComponent: () => import('./pages/treasury/treasury').then(m => m.TreasuryPage) },
        ],
      },
      // Reached from Home, not the menu.
      { path: 'product', canActivate: [unlocked], title: 'VentureBoys', loadComponent: () => import('./pages/product/product').then(m => m.ProductPage) },
      { path: 'tasks', canActivate: [unlocked], title: 'VentureBoys', loadComponent: () => import('./pages/tasks/tasks').then(m => m.TasksPage) },
      // Old addresses keep working.
      { path: 'decisions', pathMatch: 'full', redirectTo: 'records/decisions' },
      { path: 'decisions/new', redirectTo: 'records/decisions/new' },
      { path: 'decisions/:id', redirectTo: 'records/decisions/:id' },
      { path: 'proposals', pathMatch: 'full', redirectTo: 'records/decisions' },
      { path: 'proposals/new', redirectTo: 'records/decisions/new' },
      { path: 'proposals/:id', redirectTo: 'records/decisions/:id' },
      { path: 'venture', redirectTo: 'records/venture' },
      { path: 'finances', redirectTo: 'records/shares' },
      { path: 'finances/shares', redirectTo: 'records/shares' },
      { path: 'finances/treasury', redirectTo: 'records/shares' },
      { path: 'treasury', redirectTo: 'records/shares' },
      { path: 'workers', redirectTo: 'team' },
      { path: 'agent', redirectTo: 'team' },
      { path: 'settings', title: 'VentureBoys', loadComponent: () => import('./pages/settings/settings').then(m => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
