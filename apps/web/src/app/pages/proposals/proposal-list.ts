import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ACTION_LABELS, Proposal } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, statusTone } from '../../core/format';

type Filter = 'action' | 'resolved' | 'all';

@Component({
  selector: 'app-proposal-list',
  imports: [RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>Proposals</h1>
          <p class="sub">Every major step (new ventures, budgets, stage changes, charter changes) is decided here.</p>
        </div>
        <a class="btn primary" routerLink="/proposals/new">New proposal</a>
      </div>

      <div class="tabs" role="tablist">
        @for (f of filters; track f.key) {
          <button role="tab" [attr.aria-selected]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }} <span class="faint">{{ counts()[f.key] }}</span></button>
        }
      </div>

      <section class="card flat" style="padding:.4rem .6rem">
        @if (rows().length) {
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Title</th><th>Action</th><th>Source</th><th>Status</th><th class="num">Credits</th><th>Updated</th></tr></thead>
              <tbody>
                @for (p of rows(); track p.id) {
                  <tr class="link-row" (click)="open(p)">
                    <td class="mono faint">{{ p.number | pnum }}</td>
                    <td><a [routerLink]="['/proposals', p.id]" (click)="$event.stopPropagation()">{{ p.title }}</a></td>
                    <td class="muted">{{ actionLabels[p.action.kind] }}</td>
                    <td>@if (p.source === 'agent') { <span class="chip accent">Workers</span> } @else if (p.source === 'agent_manual') { <span class="chip accent">AI draft</span> } @else { <span class="chip">You</span> }</td>
                    <td><span class="chip" [class]="'chip ' + tone(p)">{{ statusText(p) }}</span></td>
                    <td class="num">{{ p.requestedCredits ? (p.requestedCredits | cr) : '—' }}</td>
                    <td class="faint nowrap">{{ (p.resolvedAt ?? p.openedAt ?? p.createdAt) | ago: store.now() }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">
            <h3>{{ filter() === 'action' ? 'Nothing waiting on you' : 'No proposals yet' }}</h3>
            <p>Proposals are how the organization decides. Write one, or paste in an AI draft.</p>
            <a class="btn primary" routerLink="/proposals/new">New proposal</a>
          </div>
        }
      </section>
    </div>
  `,
})
export class ProposalListPage {
  protected store = inject(Store);
  private router = inject(Router);
  protected actionLabels = ACTION_LABELS;
  protected filters: { key: Filter; label: string }[] = [
    { key: 'action', label: 'Drafts & open' },
    { key: 'resolved', label: 'Resolved' },
    { key: 'all', label: 'All' },
  ];
  protected filter = signal<Filter>('action');

  private all = computed(() => [...this.store.state().proposals].sort((a, b) => b.number - a.number));
  private isActive = (p: Proposal) => p.status === 'DRAFT' || p.status === 'OPEN';
  protected counts = computed(() => ({
    action: this.all().filter(this.isActive).length,
    resolved: this.all().filter(p => !this.isActive(p)).length,
    all: this.all().length,
  }));
  protected rows = computed(() => {
    const f = this.filter();
    return this.all().filter(p => f === 'all' || (f === 'action' ? this.isActive(p) : !this.isActive(p)));
  });

  protected tone(p: Proposal) {
    return p.status === 'APPROVED' && p.executionStatus === 'FAILED' ? 'warn' : statusTone(p.status);
  }

  protected statusText(p: Proposal) {
    if (p.status === 'APPROVED' && p.executionStatus === 'FAILED') return 'Approved · execution failed';
    return p.status.charAt(0) + p.status.slice(1).toLowerCase();
  }

  protected open(p: Proposal) {
    void this.router.navigate(['/proposals', p.id]);
  }
}
