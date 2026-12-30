import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ACHIEVEMENTS, CreditEntryType, memberUnits, outstanding } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, TERMS } from '../../core/format';

@Component({
  selector: 'app-finances',
  imports: [RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>Finances</h1>
          <p class="sub">Two separate ledgers. Credits pay for worker activity; shares set voting weight.</p>
        </div>
      </div>
      <p class="notice info"><span>ℹ</span><span>Credits and shares are <strong>virtual</strong>. No cash value, no conversion, no transfers, and shares are not equity in any real business. There are no financial integrations.</span></p>

      <div class="tabs" role="tablist" aria-label="Finances sections">
        <a role="tab" routerLink="/finances/treasury" [attr.aria-selected]="tab() === 'treasury'">Treasury <span class="faint">{{ c().available | cr }}</span></a>
        <a role="tab" routerLink="/finances/shares" [attr.aria-selected]="tab() === 'shares'">Shares <span class="faint">{{ store.myUnits() | sh }} · {{ store.myPct() }}</span></a>
      </div>

      @if (tab() === 'treasury') {
      <section class="grid cols-4">
        <div class="card stat"><span class="label">Balance <app-tip label="balance" [text]="terms.balance" /></span><span class="value">{{ c().balance | cr }}</span><span class="hint">issued minus spent</span></div>
        <div class="card stat"><span class="label">Available <app-tip label="available" [text]="terms.credits" /></span><span class="value">{{ c().available | cr }}</span><span class="hint">free to authorize</span></div>
        <div class="card stat"><span class="label">Reserved <app-tip label="reserved" [text]="terms.reserved" /></span><span class="value">{{ c().reserved | cr }}</span><span class="hint">approved, not yet used</span></div>
        <div class="card stat"><span class="label">Spent</span><span class="value">{{ c().spent | cr }}</span><span class="hint">consumed by workers</span></div>
      </section>

      <section class="card" aria-labelledby="res">
        <div class="card-head"><h2 id="res">Reservations</h2></div>
        <div class="table-wrap"><table>
          <thead><tr><th>For</th><th>Allowed use</th><th class="num">Reserved</th><th class="num">Used</th><th class="num">Released</th><th class="num">Remaining</th><th>State</th><th>Source</th></tr></thead>
          <tbody>
            @for (r of reservations(); track r.id) {
              <tr>
                <td>{{ r.scope === 'venture' ? store.ventureName(r.ventureId) : 'Operations' }}</td>
                <td class="muted">{{ r.allowedUse }}{{ r.expiresAt ? ' · expires ' + (r.expiresAt | ago: store.now()) : '' }}</td>
                <td class="num">{{ r.amount | cr }}</td><td class="num">{{ r.consumed | cr }}</td><td class="num">{{ r.released | cr }}</td>
                <td class="num"><strong>{{ remaining(r) | cr }}</strong></td>
                <td><span class="chip" [class.good]="r.state === 'active'" [class.muted]="r.state !== 'active'">{{ r.state }}</span></td>
                <td>@if (r.proposalId) { <a [routerLink]="['/proposals', r.proposalId]">proposal</a> } @else { <span class="faint">setup</span> }</td>
              </tr>
            }
          </tbody>
        </table></div>
      </section>

      <section class="card" aria-labelledby="cj">
        <div class="card-head"><h2 id="cj">Credit journal</h2>
          <div class="row small">@for (f of crFilters; track f) { <button class="small" [class.primary]="crFilter() === f" (click)="crFilter.set(f)">{{ f }}</button> }</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>When</th><th>Type</th><th>Reason</th><th class="num">Amount</th></tr></thead>
          <tbody>
            @for (e of journal(); track e.id) {
              <tr><td class="faint nowrap">{{ e.at | ago: store.now() }}</td><td><span class="chip">{{ e.type }}</span></td><td>{{ e.reason }}</td><td class="num">{{ e.amount | cr }}</td></tr>
            } @empty { <tr><td colspan="4" class="muted">No entries.</td></tr> }
          </tbody>
        </table></div>
      </section>

      } @else {
      <section class="grid cols-4">
        <div class="card stat"><span class="label">Outstanding <app-tip label="outstanding" [text]="terms.outstanding" /></span><span class="value">{{ store.totalUnits() | sh }}</span><span class="hint">issued to members</span></div>
        <div class="card stat"><span class="label">Your shares <app-tip label="your shares" [text]="terms.shares" /></span><span class="value">{{ store.myUnits() | sh }} <span class="faint" style="font-size:1rem">{{ store.myPct() }}</span></span><span class="hint">of the voting weight</span></div>
        <div class="card stat"><span class="label">Reward reserve left <app-tip label="reward reserve left" [text]="terms.rewardReserve" /></span><span class="value">{{ store.reserveLeft() | sh }}</span><span class="hint">of {{ reserve().capUnits | sh }} cap</span></div>
        <div class="card stat"><span class="label">Rewards issued</span><span class="value">{{ reserve().issuedUnits | sh }}</span><span class="hint">{{ reserve().reservedUnits | sh }} set aside for open tasks</span></div>
      </section>

      <div class="grid cols-2">
        <section class="card" aria-labelledby="own">
          <div class="card-head"><h2 id="own">Ownership</h2></div>
          <ul class="list">
            @for (m of owners(); track m.id) {
              <li><div class="row between"><strong>{{ m.displayName }}</strong><span>{{ m.units | sh }} · {{ m.pct }}</span></div>
                <div class="bar" style="margin-top:.4rem"><span class="fill" [style.width.%]="m.raw"></span></div></li>
            }
          </ul>
          <p class="faint small" style="margin-top:.75rem">Rewards add new shares, so with more members each reward slightly dilutes everyone else's voting percentage. Solo, your share count grows but your weight stays 100%. Open votes keep the weights they started with.</p>
        </section>

        <section class="card" aria-labelledby="reserve">
          <div class="card-head"><h2 id="reserve">Reward reserve</h2></div>
          <div class="bar" role="img" [attr.aria-label]="'Reserve: ' + reservePct().issued.toFixed(0) + '% issued, ' + reservePct().reserved.toFixed(0) + '% set aside'">
            <span class="approve" [style.width.%]="reservePct().issued"></span><span class="fill" [style.width.%]="reservePct().reserved"></span>
          </div>
          <div class="row small muted" style="margin-top:.5rem"><span><span class="label-founder">●</span> issued {{ reserve().issuedUnits | sh }}</span><span><span style="color:var(--accent)">●</span> set aside {{ reserve().reservedUnits | sh }}</span><span>remaining {{ store.reserveLeft() | sh }}</span></div>
          <p class="faint small" style="margin-top:.75rem">Changing the cap needs a charter change proposal (two thirds of share weight). There is no unlimited issuance.</p>
        </section>
      </div>

      <section class="card" aria-labelledby="ach">
        <div class="card-head"><h2 id="ach">Achievements</h2><span class="faint small">{{ unlockedCount() }} unlocked</span></div>
        <ul class="ach">
          @for (a of achievements(); track a.key) {
            <li [class.on]="a.unlocked" [title]="a.description">
              <span class="badge" aria-hidden="true">{{ a.locked ? '🔒' : a.unlocked ? '★' : '☆' }}</span>
              <span class="stack tight"><strong>{{ a.name }}</strong><span class="faint small">{{ a.description }}</span></span>
              <span class="sr-only">{{ a.unlocked ? 'unlocked' : a.locked ? 'locked until real outcomes are tracked' : 'not yet unlocked' }}</span>
            </li>
          }
        </ul>
      </section>

      <section class="card" aria-labelledby="sj">
        <div class="card-head"><h2 id="sj">Share ledger</h2></div>
        <div class="table-wrap"><table>
          <thead><tr><th>When</th><th>Member</th><th>Reason</th><th>Reviewer</th><th class="num">Shares</th></tr></thead>
          <tbody>
            @for (e of shareJournal(); track e.id) {
              <tr><td class="faint nowrap">{{ e.at | ago: store.now() }}</td><td>{{ store.memberName(e.memberId) }}</td><td>{{ e.reason }}</td><td class="muted">{{ e.reviewerId ? store.memberName(e.reviewerId) : '—' }}</td><td class="num">+{{ e.unitsDelta | sh }}</td></tr>
            }
          </tbody>
        </table></div>
      </section>
      }
    </div>
  `,
  styles: `
    .ach { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: .7rem; }
    .ach li { display: flex; gap: .6rem; align-items: flex-start; opacity: .5; }
    .ach li.on { opacity: 1; }
    .ach .badge { width: 1.6rem; height: 1.6rem; flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; background: var(--surface-2); color: var(--text-3); }
    .ach li.on .badge { background: var(--accent-soft); color: var(--accent-strong); }
  `,
})
export class TreasuryPage {
  /** Set by the route (finances/treasury or finances/shares). */
  readonly tabParam = input<string | undefined>(undefined, { alias: 'tab' });
  protected tab = computed<'treasury' | 'shares'>(() => (this.tabParam() === 'shares' ? 'shares' : 'treasury'));
  protected terms = TERMS;
  protected achievements = computed(() => {
    const unlocked = new Set(this.store.state().achievements.map(a => a.key));
    return ACHIEVEMENTS.map(a => ({ ...a, unlocked: unlocked.has(a.key) }));
  });
  protected unlockedCount = computed(() => this.achievements().filter(a => a.unlocked).length);
  protected store = inject(Store);
  protected crFilters: ('all' | CreditEntryType)[] = ['all', 'issue', 'reserve', 'consume', 'release'];
  protected crFilter = signal<'all' | CreditEntryType>('all');
  protected remaining = outstanding;

  protected c = this.store.credits;
  protected reserve = computed(() => this.store.state().rewardReserve);
  protected reservations = computed(() => [...this.store.state().reservations].reverse());
  protected journal = computed(() => [...this.store.state().creditJournal].reverse().filter(e => this.crFilter() === 'all' || e.type === this.crFilter()));
  protected shareJournal = computed(() => [...this.store.state().shareJournal].reverse());
  protected owners = computed(() => {
    const total = this.store.totalUnits();
    return this.store.state().members.map(m => {
      const units = memberUnits(this.store.state(), m.id);
      return { ...m, units, raw: total ? (units / total) * 100 : 0, pct: this.fmtPct(units, total) };
    });
  });
  protected reservePct = computed(() => {
    const r = this.reserve();
    return r.capUnits ? { issued: (r.issuedUnits / r.capUnits) * 100, reserved: (r.reservedUnits / r.capUnits) * 100 } : { issued: 0, reserved: 0 };
  });

  private fmtPct(part: number, whole: number) {
    return whole ? `${((part / whole) * 100).toFixed(2).replace(/\.?0+$/, '')}%` : '0%';
  }
}
