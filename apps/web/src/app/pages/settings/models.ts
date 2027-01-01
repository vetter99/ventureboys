import { Component, OnInit, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AUTO_RUNS_PER_DAY, MAX_DAILY_CAP_USD, MODEL_TIERS, WORKER_JOBS, recommendedTier } from '@cw/domain';
import { Store } from '../../core/store';
import { CompanyCosts, usd } from './costs';

/** D60: Settings → Models. Connect Claude, test it, set the daily cap and the fallback. */
@Component({
  selector: 'app-models-settings',
  imports: [FormsModule, CompanyCosts],
  template: `
    <section class="card" aria-labelledby="models-h">
      <div class="card-head">
        <h2 id="models-h">Models</h2>
        @if (settings().connected) { <span class="chip good">Claude connected</span> } @else { <span class="chip">Claude not connected</span> }
      </div>
      @if (settings().noLocal) {
        <p class="muted small">Every worker runs on a Claude model: Light, Standard or Advanced. The company pays Anthropic by usage, from one shared key.</p>
      } @else {
        <p class="muted small">Every worker runs on a tier. Local is free and runs on this computer. Light, Standard and Advanced use Claude, which you pay Anthropic for by usage. Connect Claude to choose these models for any worker.</p>
      }
      <div class="tiers">
        @for (t of shownTiers(); track t.key) {
          <div class="tier">
            <strong>{{ t.name }}</strong>
            <span class="small">{{ t.modelLabel }}</span>
            <span class="faint small">{{ t.inputPerM ? '$' + t.inputPerM + ' in / $' + t.outputPerM + ' out per million tokens' : 'Free' }}</span>
            <span class="faint small">{{ t.summary }}</span>
            <span class="small">Jobs: {{ jobsFor(t.key) }}</span>
          </div>
        }
      </div>
    </section>

    @if (store.hosted()) {
    <section class="card" aria-labelledby="connect-h" style="margin-top:1rem">
      <div class="card-head"><h2 id="connect-h">Claude</h2></div>
      <p class="small">The team uses the company's Claude key, set up on the server by the founder. Nobody needs a key of their own.</p>
      <p class="notice small"><span>Your profiles, the venture and the worker prompts are sent to Anthropic.</span></p>
      <div class="row"><button class="small" (click)="test()" [disabled]="store.busy()">Test connection</button>
        <span class="faint small">Makes one tiny Claude call (well under a cent).</span></div>
    </section>
    } @else {
    <section class="card" aria-labelledby="connect-h" style="margin-top:1rem">
      <div class="card-head"><h2 id="connect-h">Connect Claude</h2></div>
      @if (settings().connected) {
        <p class="small">Connected with <strong>{{ settings().connectionLabel || 'Claude' }}</strong>.</p>
      }
      <p class="notice small"><span>On a hosted model, your profile, your venture and the worker prompts are sent to Anthropic.</span></p>

      <h3 class="h3">Option 1 (recommended): sign in with the Anthropic Console</h3>
      <ol class="small steps">
        <li>In a terminal on this computer, install the Anthropic CLI: <code>brew install anthropics/tap/ant</code></li>
        <li>Run <code>ant auth login</code> and sign in in the browser window it opens. This is a Claude Console account, separate from a claude.ai subscription.</li>
        <li>Come back here and test the connection.</li>
      </ol>
      <div class="row"><button class="small" (click)="test()" [disabled]="store.busy()">Test connection</button>
        <span class="faint small">Makes one tiny Claude call (well under a cent).</span></div>

      <h3 class="h3">Option 2: paste an API key</h3>
      <p class="small muted">Create one at console.anthropic.com under API keys. It's stored only in this computer's database, never in the browser, the prompts or the logs.
        @if (status()?.keyLast4) { Saved key ends in <strong>{{ status()!.keyLast4 }}</strong>. }</p>
      <form class="row keyrow" (ngSubmit)="saveKey()">
        <label class="sr-only" for="ak">Anthropic API key</label>
        <input id="ak" type="password" [(ngModel)]="key" name="ak" autocomplete="off" placeholder="sk-ant-…" spellcheck="false" />
        <button type="submit" class="small" [disabled]="store.busy() || !key.trim()">Save and test</button>
      </form>
      @if (status()?.source === 'saved_key' || settings().connected) {
        <div class="row" style="margin-top:.6rem"><button class="ghost small" (click)="disconnect()" [disabled]="store.busy()">Disconnect{{ status()?.source === 'saved_key' ? ' and forget the key' : '' }}</button></div>
      }
      <p class="faint small" style="margin-top:.8rem">Backstop: set a monthly spend limit in the Anthropic Console (console.anthropic.com/settings/limits) <a href="https://console.anthropic.com/settings/limits" target="_blank" rel="noopener">Open limits</a>. It stops charges even if something here goes wrong.</p>
    </section>
    }

    <section class="card" aria-labelledby="cap-h" style="margin-top:1rem">
      <div class="card-head"><h2 id="cap-h">Spending safeguards</h2></div>
      <form class="stack" (ngSubmit)="saveSettings()">
        <label class="field" style="max-width:260px"><span>Daily cap for Claude, in dollars <span class="field-hint">Automatic work stops at 60% of it, so the rest is kept for your own requests. Everything pauses at the cap and resumes tomorrow (UTC).</span></span>
          <input type="number" min="0" [max]="maxCap" step="0.5" [(ngModel)]="cap" name="cap" /></label>
        @if (!settings().noLocal) {
          <label class="check small"><input type="checkbox" [(ngModel)]="fallback" name="fb" /> Use the local model when hosted is unavailable (not connected or capped). Off means hosted work waits instead. It never switches to another paid model.</label>
        }
        <p class="faint small">The team takes at most {{ autoRuns }} automatic turns a day. Work you ask for directly doesn't count toward them.</p>
        <div class="row"><button type="submit" class="small" [disabled]="store.busy() || !changed()">Save</button></div>
      </form>
    </section>

    <div style="margin-top:1rem"><app-company-costs /></div>
  `,
  styles: `
    .tiers { display: grid; gap: .6rem; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-top: .8rem; }
    .tier { display: flex; flex-direction: column; gap: .2rem; padding: .7rem .8rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); }
    .h3 { font-size: .95rem; margin: 1rem 0 .4rem; }
    .steps { margin: 0 0 .6rem; padding-left: 1.2rem; display: flex; flex-direction: column; gap: .3rem; }
    .keyrow input { flex: 1; min-width: 0; max-width: 420px; }
    .stack { display: flex; flex-direction: column; gap: .8rem; }
    .check { display: flex; gap: .5rem; align-items: flex-start; }
    .check input { margin-top: .2rem; }
  `,
})
export class ModelsSettings implements OnInit {
  protected store = inject(Store);
  protected tiers = MODEL_TIERS;
  protected autoRuns = AUTO_RUNS_PER_DAY;
  protected shownTiers = computed(() => this.tiers.filter(t => !(this.settings().noLocal && t.key === 'local')));
  protected maxCap = MAX_DAILY_CAP_USD;
  protected usd = usd;
  protected key = '';
  protected settings = computed(() => this.store.state().modelSettings);
  protected status = this.store.modelStatus;
  protected cap = this.settings().dailyCapUsd;
  protected fallback = this.settings().fallbackToLocal;

  ngOnInit() { void this.store.loadModelStatus(); }

  protected jobsFor(tier: string) {
    return WORKER_JOBS.filter(j => recommendedTier(this.store.state(), j.key) === tier).map(j => j.title).join(', ') || 'none';
  }

  protected changed() {
    return Number(this.cap) !== this.settings().dailyCapUsd || this.fallback !== this.settings().fallbackToLocal;
  }

  protected async test() { await this.store.testModelConnection(); }

  protected async saveKey() {
    const k = this.key.trim();
    this.key = '';
    await this.store.saveModelKey(k);
  }

  protected async disconnect() { await this.store.disconnectModel(); }

  protected async saveSettings() {
    await this.store.dispatch({ type: 'UpdateModelSettings', dailyCapUsd: Number(this.cap), fallbackToLocal: this.fallback }, 'Saved.');
  }
}
