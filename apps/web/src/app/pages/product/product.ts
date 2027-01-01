import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ProductBuild } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';
import { Working } from '../agent/working';

/**
 * Pages built by workers run locked down: no network, no access to this app (the frame has its own
 * origin), no navigation away. Only their own inline styles and scripts run.
 */
const LOCKDOWN = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">`;
export function lockedDown(html: string): string {
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => `${m}${LOCKDOWN}`) : `${LOCKDOWN}${html}`;
}

/** D59: the product your team built. Preview every version and ask for changes. */
@Component({
  selector: 'app-product',
  imports: [FormsModule, Working, ...SHARED_PIPES],
  template: `
    <div class="page">
      @if (store.activeVenture(); as v) {
        <header class="stack tight">
          <span class="faint small">Product</span>
          <h1>{{ v.name }}</h1>
          <p class="muted">{{ v.hypothesis }}</p>
        </header>

        <app-working [purposes]="['build']" />

        @if (shown(); as b) {
          <section class="card stack">
            <div class="row between wrap">
              <div class="stack tight">
                <strong>Version {{ b.version }}{{ b.version === 1 ? ' · MVP' : '' }} @if (b.id === latest()?.id) { <span class="chip good">latest</span> }</strong>
                <span class="faint small">Built by {{ store.workerName(b.workerId, false) }} · {{ b.at | ago: store.now() }}</span>
              </div>
              <div class="row wrap" role="group" aria-label="Preview size">
                <button class="small" [class.primary]="size() === 'desktop'" [attr.aria-pressed]="size() === 'desktop'" (click)="size.set('desktop')">Desktop</button>
                <button class="small" [class.primary]="size() === 'phone'" [attr.aria-pressed]="size() === 'phone'" (click)="size.set('phone')">Phone</button>
                <button class="small ghost" (click)="full.set(true)">Full screen</button>
              </div>
            </div>
            <p class="small">{{ b.summary }}</p>
            @if (b.instruction) { <p class="faint small">You asked: “{{ b.instruction }}”</p> }
            <div class="stage" [class.phone]="size() === 'phone'">
              <iframe [srcdoc]="doc()" sandbox="allow-scripts allow-forms allow-modals" title="Preview of {{ v.name }}, version {{ b.version }}" referrerpolicy="no-referrer"></iframe>
            </div>
            @if (builds().length > 1) {
              <div class="row wrap versions" aria-label="Versions">
                <span class="faint small">Versions:</span>
                @for (x of builds(); track x.id) {
                  <button class="small" [class.primary]="x.id === b.id" (click)="pick.set(x.id)" [title]="x.summary">v{{ x.version }}</button>
                }
              </div>
            }
            <details class="small"><summary>See the code ({{ lines(b) }} lines)</summary><pre class="code">{{ b.html }}</pre></details>
          </section>

          <section class="card stack" aria-labelledby="chg">
            <h2 id="chg">Ask for changes</h2>
            <p class="muted small">Say what to change in plain words. {{ engineer() }} builds a new version; the old ones stay here.</p>
            <textarea [(ngModel)]="changes" name="changes" rows="3" maxlength="1000" placeholder="e.g. Make the result bigger and add a reset button. Use a dark background."></textarea>
            <div class="row end"><button class="primary" (click)="ask()" [disabled]="store.busy() || !changes.trim()">{{ building() ? 'Add to the next build' : 'Build a new version' }}</button></div>
          </section>
        } @else if (!building()) {
          <section class="card stack empty-card">
            <h2>No MVP yet</h2>
            @if (lastFailed(); as f) { <p class="notice warn small">The last build didn’t finish: {{ f }}</p> }
            <p class="muted">The first version is an MVP (minimum viable product): the smallest page that lets real people try the core job, so you can test the riskiest assumption before building more. You can try it right here. Nothing is published.</p>
            <div class="row"><button class="primary" (click)="build()" [disabled]="store.busy()">Build the MVP</button></div>
          </section>
        }
      } @else {
        <p class="muted">Choose a venture first.</p>
      }
    </div>

    @if (full() && shown()) {
      <div class="full" role="dialog" aria-label="Full-screen preview">
        <div class="row between bar"><strong>{{ store.activeVenture()?.name }} · v{{ shown()!.version }}</strong><button class="small" (click)="full.set(false)">Close</button></div>
        <iframe [srcdoc]="doc()" sandbox="allow-scripts allow-forms allow-modals" title="Full-screen preview" referrerpolicy="no-referrer"></iframe>
      </div>
    }
  `,
  styles: `
    .wrap { flex-wrap: wrap; gap: .5rem; }
    .stage { border: 1px solid var(--border); border-radius: var(--radius-sm, 8px); overflow: hidden; background: #fff; margin-inline: auto; width: 100%; transition: max-width .2s ease; }
    .stage.phone { max-width: 390px; }
    .stage iframe { display: block; width: 100%; height: min(72vh, 820px); border: 0; background: #fff; }
    .versions { gap: .35rem; align-items: center; }
    .code { max-height: 360px; overflow: auto; padding: .75rem; background: var(--surface-2); border-radius: var(--radius-sm, 8px); font-size: .75rem; white-space: pre; }
    textarea { width: 100%; }
    .full { position: fixed; inset: 0; z-index: 50; background: var(--bg); display: flex; flex-direction: column; padding: calc(env(safe-area-inset-top, 0px) + .5rem) .75rem .75rem; gap: .5rem; }
    .full iframe { flex: 1; width: 100%; border: 1px solid var(--border); border-radius: var(--radius-sm, 8px); background: #fff; }
    .bar { align-items: center; }
  `,
})
export class ProductPage {
  protected store = inject(Store);
  private sanitizer = inject(DomSanitizer);
  protected size = signal<'desktop' | 'phone'>('desktop');
  protected full = signal(false);
  protected pick = signal<string | null>(null);
  protected changes = '';

  protected builds = computed(() => {
    const v = this.store.activeVenture();
    return v ? (this.store.state().builds ?? []).filter(b => b.ventureId === v.id) : [];
  });
  protected latest = computed(() => this.builds().at(-1) ?? null);
  protected shown = computed(() => this.builds().find(b => b.id === this.pick()) ?? this.latest());
  /** The page is isolated by the sandbox and the injected policy, so it is safe to render as-is. */
  protected doc = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(lockedDown(this.shown()?.html ?? '')));
  protected building = computed(() => this.store.runs().some(r => r.purpose === 'build' && (r.state === 'queued' || r.state === 'running')));
  protected lastFailed = computed(() => {
    const r = this.store.runs().filter(x => x.purpose === 'build').at(-1);
    return r && ['failed', 'blocked', 'interrupted'].includes(r.state) ? (r.blocker || r.summary || 'it stopped early.') : null;
  });
  protected engineer = computed(() => {
    const w = this.store.workers().find(x => x.state === 'active' && x.job === 'software_engineer');
    return w ? w.name : 'A worker';
  });
  protected lines(b: ProductBuild) { return b.html.split('\n').length; }

  protected build() { void this.store.dispatch({ type: 'RequestBuild' }, 'Your team is building the MVP.'); }
  protected async ask() {
    if (await this.store.dispatch({ type: 'RequestBuild', instruction: this.changes }, this.building() ? 'Added to the next build.' : 'Your team is building a new version.')) {
      this.changes = '';
      this.pick.set(null);
    }
  }
}
