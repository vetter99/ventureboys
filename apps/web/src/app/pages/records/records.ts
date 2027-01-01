import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from '../../core/store';

/** D64: history and paperwork in one place: decisions, the venture's details, shares and costs. */
@Component({
  selector: 'app-records',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="records">
      <div class="head">
        <h1 class="sr-only">Records</h1>
        <nav class="tabs" aria-label="Records">
          <a routerLink="/records/decisions" routerLinkActive #d="routerLinkActive" [attr.aria-selected]="d.isActive">Decisions @if (waiting()) { <span class="faint">{{ waiting() }}</span> }</a>
          <a routerLink="/records/venture" routerLinkActive #v="routerLinkActive" [attr.aria-selected]="v.isActive">Venture</a>
          <a routerLink="/records/shares" routerLinkActive #s="routerLinkActive" [attr.aria-selected]="s.isActive">Shares &amp; costs</a>
        </nav>
      </div>
      <router-outlet />
    </div>
  `,
  styles: `
    .head { max-width: 1180px; margin: 0 auto; padding: 1.5rem 2.5rem 0; }
    :host ::ng-deep .records > .head + * + .page, :host ::ng-deep .records .page { padding-top: 1.5rem; }
    @media (max-width: 900px) { .head { padding: 1rem 1rem 0; } }
  `,
})
export class RecordsPage {
  private store = inject(Store);
  protected waiting = computed(() => this.store.drafts().length + this.store.openProposals().length);
}
