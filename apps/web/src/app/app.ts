import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Store } from './core/store';
import { Toasts } from './core/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (store.fatal(); as err) {
      <main class="page">
        <div class="card warn">
          <h2>Can't reach the local server</h2>
          <p class="muted" style="margin-top:.5rem">{{ err }}</p>
        </div>
      </main>
    } @else {
      <router-outlet />
    }
    <div class="toasts" aria-live="polite" aria-atomic="false">
      @for (t of toasts.items(); track t.id) {
        <div class="toast" [class.error]="t.kind === 'error'" role="status">
          <span class="grow">{{ t.text }}</span>
          <button class="ghost small" (click)="toasts.dismiss(t.id)" aria-label="Dismiss notification">✕</button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts { position: fixed; right: 1rem; bottom: 1rem; display: flex; flex-direction: column; gap: .5rem; z-index: 50; max-width: min(420px, calc(100vw - 2rem)); }
    .toast { display: flex; gap: .5rem; align-items: flex-start; padding: .7rem .8rem .7rem 1rem; border-radius: var(--radius); background: var(--surface); border: 1px solid color-mix(in srgb, var(--good) 45%, var(--border)); box-shadow: 0 4px 16px rgba(20,23,26,.08); }
    .toast.error { border-color: color-mix(in srgb, var(--bad) 45%, var(--border)); }
  `,
})
export class App {
  protected store = inject(Store);
  protected toasts = inject(Toasts);
}
