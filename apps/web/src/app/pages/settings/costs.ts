import { Component, computed, inject, input } from '@angular/core';
import { modelSpend } from '@cw/domain';
import { Store } from '../../core/store';

export const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);

/** D60/D72: hosted model spend is a company cost. Total, this month and today, split by the worker who spent it. */
@Component({
  selector: 'app-company-costs',
  template: `
    @if (compact()) {
      <p class="small spendline" [class.warn]="spend().autoCapReached">
        Claude spend: <strong>{{ usd(spend().today) }}</strong> today of the {{ usd(spend().capUsd) }} daily cap · {{ usd(spend().month) }} this month
        @if (spend().capReached) { · <strong>Daily spend cap reached, resumes tomorrow.</strong> }
        @else if (spend().autoCapReached) { · <strong>Automatic work paused until tomorrow.</strong> Your requests still run. }
      </p>
    } @else {
      <section class="card" aria-labelledby="costs-h">
        <div class="card-head"><h2 id="costs-h">Company costs</h2><span class="chip">AI models</span></div>
        <p class="muted small">What hosted Claude models have cost the company, by worker. The team belongs to the company, so every owner shares the cost. Local workers are free.</p>
        <div class="table-wrap">
          <table class="small">
            <thead><tr><th scope="col">Worker</th><th scope="col" class="num">Today</th><th scope="col" class="num">This month</th><th scope="col" class="num">All time</th></tr></thead>
            <tbody>
              @for (o of byWorker(); track o.key) {
                <tr><td>{{ o.name }}</td><td class="num">{{ usd(o.today) }}</td><td class="num">{{ usd(o.month) }}</td><td class="num">{{ usd(o.total) }}</td></tr>
              } @empty { <tr><td colspan="4" class="muted">No Claude spend yet.</td></tr> }
            </tbody>
            <tfoot><tr><th scope="row">Total</th><td class="num"><strong>{{ usd(spend().today) }}</strong></td><td class="num"><strong>{{ usd(spend().month) }}</strong></td><td class="num"><strong>{{ usd(spend().total) }}</strong></td></tr></tfoot>
          </table>
        </div>
        <p class="faint small" style="margin-top:.6rem">Daily cap {{ usd(spend().capUsd) }}{{ spend().capReached ? ' (reached: work resumes tomorrow)' : '' }}. Automatic work stops at {{ usd(spend().autoCapUsd) }}, so the rest is always there for your own requests · {{ spend().hostedAutoRunsToday }} automatic Claude runs today. Figures are estimates from the token counts Claude reports, at list prices; your Anthropic invoice is the final word.</p>
      </section>
    }
  `,
  styles: `
    .table-wrap { overflow-x: auto; margin-top: .6rem; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: .45rem .5rem; border-bottom: 1px solid var(--border); }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    tfoot th, tfoot td { border-bottom: 0; }
    .spendline { margin: .6rem 0 0; color: var(--text-2); }
    .spendline.warn { color: var(--warn, #d9a441); }
  `,
})
export class CompanyCosts {
  readonly compact = input(false);
  protected store = inject(Store);
  protected usd = usd;
  protected spend = computed(() => modelSpend(this.store.state(), this.store.now()));
  protected byWorker = computed(() => {
    const s = this.store.state(), now = this.store.now();
    const day = now.slice(0, 10), month = now.slice(0, 7);
    const rows = new Map<string, { key: string; name: string; today: number; month: number; total: number }>();
    for (const u of s.modelUsage ?? []) {
      const key = u.workerId ?? 'tests';
      const w = s.workers.find(x => x.id === u.workerId);
      const r = rows.get(key) ?? { key, name: w ? `${w.name} · ${this.store.workerRole(w.id)}${w.state !== 'active' ? ' (left)' : ''}` : 'Connection tests', today: 0, month: 0, total: 0 };
      r.total += u.costUsd;
      if (u.at.slice(0, 7) === month) r.month += u.costUsd;
      if (u.at.slice(0, 10) === day) r.today += u.costUsd;
      rows.set(key, r);
    }
    return [...rows.values()].sort((a, b) => b.total - a.total);
  });
}
