import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IdeaBallot, IdeaDraft } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, safeUrl } from '../../core/format';

/** Idea pool and idea vote (D43). Used in the getting-started flow and on the Venture page after a stop. */
@Component({
  selector: 'app-idea-pool',
  imports: [FormsModule, ...SHARED_PIPES],
  template: `
    @if (openBallot(); as b) {
      <section class="card accent stack" aria-labelledby="ballot">
        <div class="row between">
          <h2 id="ballot">{{ b.round === 2 ? 'Runoff: pick one' : 'Idea vote' }} #{{ b.number }}</h2>
          <span class="faint small">{{ b.deadline ? 'ends ' + (b.deadline | ago: store.now()) : 'no deadline' }} · {{ b.ballots.length }} of {{ b.snapshot.weights.length }} voted</span>
        </div>
        <p class="muted small">{{ b.round === 2 ? 'These ideas tied. Pick exactly one.' : 'Select every idea you would be happy to pursue. The idea approved by a majority of share weight with the most support wins; ties go to a runoff.' }} The winner gets a {{ b.budget | cr }} starting budget.</p>
        @for (id of b.candidateIds; track id) {
          @if (ideaById(id); as i) {
            <label class="choice">
              @if (b.round === 2) { <input type="radio" name="pick" [checked]="picks().includes(id)" (change)="picks.set([id])" /> }
              @else { <input type="checkbox" [checked]="picks().includes(id)" (change)="togglePick(id)" /> }
              <div class="grow"><strong>{{ i.name }}</strong> @if (i.check) { <span [class]="'chip ' + verdictTone(i.check.verdict)">{{ i.check.verdict }}</span> }
                <div class="faint small">{{ i.customer }} · {{ i.problem }}</div></div>
            </label>
          }
        }
        <div class="row between">
          <button class="ghost small" (click)="cancelBallot(b.id)">Cancel vote…</button>
          <button class="primary" (click)="castBallot(b.id)" [disabled]="store.busy() || !picks().length">{{ myBallot(b) ? 'Change my vote' : 'Cast my vote' }}</button>
        </div>
        @if (myBallot(b); as mine) { <p class="faint small">You selected: {{ mine.ideaIds.map(ideaName).join(', ') }}</p> }
      </section>
    } @else {
      <div class="row between">
        <h2 class="small muted">Idea pool · {{ pool().length }}</h2>
        <div class="row">
          <button class="small" (click)="adding.set(!adding())">{{ adding() ? 'Close' : '+ Add your idea' }}</button>
          <button class="small" [class.primary]="!pool().length" (click)="moreIdeas()" [disabled]="workersBusy()">{{ pool().length ? 'Ask workers for more ideas' : 'Ask workers for ideas' }}</button>
        </div>
      </div>
      @if (store.runningRun(); as r) { <p class="faint small">Workers: {{ store.activity() || 'working…' }}</p> }

      @if (adding()) {
        <section class="card stack">
          <div class="form-grid">
            <label class="field"><span>Name</span><input type="text" [(ngModel)]="draft.name" name="iname" maxlength="80" /></label>
            <label class="field"><span>Customer <span class="field-hint">who exactly?</span></span><input type="text" [(ngModel)]="draft.customer" name="icust" /></label>
            <label class="field full"><span>Problem</span><textarea [(ngModel)]="draft.problem" name="iprob" rows="2"></textarea></label>
            <label class="field full"><span>The idea <span class="field-hint">a testable statement</span></span><textarea [(ngModel)]="draft.hypothesis" name="ihyp" rows="2"></textarea></label>
            <label class="field"><span>Why us</span><textarea [(ngModel)]="draft.founderFit" name="ifit" rows="2"></textarea></label>
            <label class="field"><span>How to test it</span><textarea [(ngModel)]="draft.howToTest" name="itest" rows="2"></textarea></label>
          </div>
          <p class="faint small">Workers will check it against your founding criteria.</p>
          <div class="row end"><button class="primary small" (click)="addIdea()" [disabled]="store.busy()">Add to pool</button></div>
        </section>
      }

      @for (i of pool(); track i.id) {
        <article class="card stack idea">
          <div class="row between">
            <h3>{{ i.name }}</h3>
            <div class="row small"><span class="chip">{{ i.source === 'agent' ? 'Workers' : 'Founders' }}</span>
              @if (i.check) { <span [class]="'chip ' + verdictTone(i.check.verdict)">{{ i.check.verdict }}</span> } @else { <span class="chip muted">checking…</span> }</div>
          </div>
          <dl class="facts small">
            <dt>Customer</dt><dd>{{ i.customer }}</dd><dt>Problem</dt><dd>{{ i.problem }}</dd><dt>Idea</dt><dd>{{ i.hypothesis }}</dd>
            @if (i.founderFit) { <dt>Why us</dt><dd>{{ i.founderFit }}</dd> }
            @if (i.howToTest) { <dt>How to test</dt><dd>{{ i.howToTest }}</dd> }
          </dl>
          @if (i.check) {
            <div class="check small"><strong>Workers' check:</strong> {{ i.check.notes }}
              @for (c of i.check.citations; track c) { @if (link(c); as url) { <a [href]="url" target="_blank" rel="noopener noreferrer" class="cite">{{ c }}</a> } }</div>
          }
          @if (withdrawing() === i.id) {
            <div class="stack tight withdraw">
              <label class="field"><span class="small">Why withdraw it? <span class="field-hint">{{ i.source === 'agent' ? 'Required. The workers use this to find better ideas next time.' : 'Optional. The workers use this to find better ideas.' }}</span></span>
                <input type="text" [(ngModel)]="withdrawReason" [name]="'wr-' + i.id" maxlength="500" placeholder="e.g. Needs in-person sales; too crowded; we don't know these customers" (keydown.enter)="withdraw(i)" /></label>
              <div class="row end"><button class="ghost small" (click)="withdrawing.set(null)">Cancel</button><button class="small danger" (click)="withdraw(i)" [disabled]="store.busy() || (i.source === 'agent' && !withdrawReason.trim())">Withdraw idea</button></div>
            </div>
          } @else {
            <div class="row end"><button class="ghost small" (click)="startWithdraw(i.id)">Withdraw</button></div>
          }
        </article>
      } @empty {
        <section class="card"><div class="empty"><p>No ideas yet. Ask the workers for ideas, or add your own.</p></div></section>
      }

      @if (pool().length) {
        <section class="card stack">
          <h2>Ready to choose?</h2>
          <p class="muted small">Opening the vote freezes this list. Every owner approves one or more ideas.</p>
          <div class="row">
            <label class="field"><span class="small">Starting budget for the winner (credits) <span class="field-hint">{{ store.credits().available | cr }} available</span></span><input type="number" [(ngModel)]="ballotBudget" name="bbudget" min="0" style="width:10rem" /></label>
            <span class="grow"></span>
            <button class="primary" (click)="openBallot_()" [disabled]="store.busy()">Open the idea vote</button>
          </div>
        </section>
      }
    }

    @if (pastBallots().length) {
      <details class="card">
        <summary class="small"><strong>Past idea votes</strong> ({{ pastBallots().length }})</summary>
        <ul class="list small" style="margin-top:.5rem">
          @for (b of pastBallots(); track b.id) {
            <li>#{{ b.number }}{{ b.round === 2 ? ' runoff' : '' }} · {{ b.status.toLowerCase().replace('_', ' ') }}{{ b.winnerId ? ': ' + ideaName(b.winnerId) : '' }}{{ b.note ? ' · ' + b.note : '' }}</li>
          }
        </ul>
      </details>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; }
    .idea h3 { font-size: 1.05rem; }
    .check { padding: .6rem .8rem; border-radius: var(--radius-sm); background: var(--surface-2); display: flex; flex-direction: column; gap: .25rem; }
    .withdraw { border-top: 1px solid var(--border); padding-top: .7rem; }
    .cite { word-break: break-all; }
  `,
})
export class IdeaPool {
  protected store = inject(Store);
  protected link = safeUrl;
  protected workersBusy = computed(() => this.store.busy() || !!this.store.runningRun() || this.store.queuedRuns().length > 0);
  protected adding = signal(false);
  protected draft: IdeaDraft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
  protected ballotBudget = 300;
  protected picks = signal<string[]>([]);
  protected pool = computed(() => (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').reverse());
  protected openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected pastBallots = computed(() => (this.store.state().ideaBallots ?? []).filter(b => b.status !== 'OPEN').reverse());
  protected ideaById = (id: string) => (this.store.state().ideas ?? []).find(i => i.id === id) ?? null;
  protected ideaName = (id: string) => this.ideaById(id)?.name ?? 'an idea';
  protected myBallot = (b: IdeaBallot) => b.ballots.find(x => x.memberId === this.store.founder()?.id) ?? null;
  protected verdictTone = (v: string) => (v === 'strong' ? 'good' : v === 'weak' ? 'bad' : 'warn');
  protected togglePick(id: string) { this.picks.update(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); }
  protected async addIdea() {
    if (await this.store.dispatch({ type: 'AddIdea', idea: this.draft }, 'Idea added. Workers will check it.')) {
      this.draft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
      this.adding.set(false);
    }
  }
  protected withdrawing = signal<string | null>(null);
  protected withdrawReason = '';
  protected startWithdraw(id: string) { this.withdrawReason = ''; this.withdrawing.set(id); }
  protected async withdraw(i: { id: string; source: string }) {
    if (i.source === 'agent' && !this.withdrawReason.trim()) return;
    if (await this.store.dispatch({ type: 'WithdrawIdea', ideaId: i.id, reason: this.withdrawReason.trim() || null }, 'Idea withdrawn. The workers will take your reason into account.')) this.withdrawing.set(null);
  }
  protected moreIdeas() { void this.store.dispatch({ type: 'RequestMoreIdeas' }, 'Workers are looking for more ideas.'); }
  protected openBallot_() { void this.store.dispatch({ type: 'OpenIdeaBallot', budget: Number(this.ballotBudget) }, 'Idea vote opened.'); }
  protected async castBallot(id: string) {
    if (await this.store.dispatch({ type: 'CastIdeaBallot', ballotId: id, ideaIds: this.picks() }, 'Vote cast.')) this.picks.set([]);
  }
  protected cancelBallot(id: string) { void this.store.dispatch({ type: 'CancelIdeaBallot', ballotId: id, reason: 'Cancelled by an owner' }, 'Idea vote cancelled.'); }
}
