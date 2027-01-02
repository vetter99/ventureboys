import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IdeaBallot, IdeaDraft, WITHDRAW_REASONS } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, safeUrl } from '../../core/format';

/** Idea pool and idea vote (D43). Used in the getting-started flow and on the Venture page after a stop. */
import { Working } from '../agent/working';
@Component({
  selector: 'app-idea-pool',
  imports: [Working, FormsModule, ...SHARED_PIPES],
  template: `
    @if (openBallot(); as b) {
      <section class="card accent stack" aria-labelledby="ballot">
        <div class="row between">
          <h2 id="ballot">{{ b.round === 2 ? 'Runoff: pick one' : 'Idea vote' }} #{{ b.number }}</h2>
          <span class="faint small">{{ b.ballots.length }} of {{ b.snapshot.weights.length }} voted</span>
        </div>
        <p class="muted small">{{ b.round === 2 ? 'These ideas tied. Pick exactly one.' : 'Select every idea you would be happy to pursue. The idea approved by a majority of share weight with the most support wins; ties go to a runoff.' }}</p>
        @for (id of b.candidateIds; track id) {
          @if (ideaById(id); as i) {
            <label class="choice">
              @if (b.round === 2) { <input type="radio" name="pick" [checked]="picks().includes(id)" (change)="picks.set([id])" /> }
              @else { <input type="checkbox" [checked]="picks().includes(id)" (change)="togglePick(id)" /> }
              <div class="grow"><strong>{{ i.name }}</strong>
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
          <button class="small ghost" (click)="moreIdeas()" [disabled]="workersBusy()" title="Workers suggest ideas of their own">{{ workersBusy() ? 'Workers are on it…' : 'Or ask workers to brainstorm' }}</button>
          <button class="small primary" (click)="adding.set(!adding())">{{ adding() ? 'Close' : '+ Add your idea' }}</button>
        </div>
      </div>
      <app-working />

      @if (adding()) {
        <section class="card stack">
          <div><h3>Bring an idea</h3><p class="muted small">Rough is fine. A worker researches it, trims it to one page that does one job, and sends you a sharpened version to use or ignore.</p></div>
          <div class="form-grid">
            <label class="field"><span>Name</span><input type="text" [(ngModel)]="draft.name" name="iname" maxlength="80" placeholder="e.g. Route weather check" /></label>
            <label class="field"><span>Who it's for <span class="field-hint">optional</span></span><input type="text" [(ngModel)]="draft.customer" name="icust" placeholder="e.g. People driving a few hours" /></label>
            <label class="field full"><span>What is it?</span><textarea [(ngModel)]="draft.hypothesis" name="ihyp" rows="3" placeholder="e.g. Type in your route and see the weather along the way, and whether leaving an hour earlier or later avoids the worst of it."></textarea></label>
            <label class="field full"><span>What problem does it solve? <span class="field-hint">optional</span></span><textarea [(ngModel)]="draft.problem" name="iprob" rows="2"></textarea></label>
          </div>
          <div class="row end"><button class="primary small" (click)="addIdea()" [disabled]="store.busy() || !draft.name.trim() || !draft.hypothesis.trim()">Add and sharpen it</button></div>
        </section>
      }

      @for (i of pool(); track i.id) {
        <article class="card stack idea">
          <div><h3>{{ i.name }}</h3>
            <div class="faint small">{{ i.source === 'agent' ? 'Found by ' + store.workerName(i.workerId, false) : 'Added by ' + store.memberName(i.authorId) }} · {{ i.createdAt | ago: store.now() }}</div></div>
          <dl class="facts small">
            @if (i.customer) { <dt>Customer</dt><dd>{{ i.customer }}</dd> }
            @if (i.problem) { <dt>Problem</dt><dd>{{ i.problem }}</dd> }
            <dt>Idea</dt><dd>{{ i.hypothesis }}</dd>
            @if (i.founderFit) { <dt>Why us</dt><dd>{{ i.founderFit }}</dd> }
            @if (i.howToTest) { <dt>How to test</dt><dd>{{ i.howToTest }}</dd> }
          </dl>
          @if (i.sharpened; as sh) {
            <div class="sharp stack tight">
              <div class="row between"><strong class="small">Sharpened by {{ store.workerName(sh.workerId, false) }}</strong><span class="faint small">{{ sh.at | ago: store.now() }}</span></div>
              <dl class="facts small">
                <dt>Name</dt><dd>{{ sh.draft.name }}</dd>
                <dt>For</dt><dd>{{ sh.draft.customer }}</dd>
                <dt>Problem</dt><dd>{{ sh.draft.problem }}</dd>
                <dt>The page</dt><dd>{{ sh.draft.hypothesis }}</dd>
                @if (sh.draft.howToTest) { <dt>Check demand</dt><dd>{{ sh.draft.howToTest }}</dd> }
                @if (sh.cut) { <dt>Cut</dt><dd>{{ sh.cut }}</dd> }
              </dl>
              <div class="row end">
                <button class="ghost small" (click)="keepMine(i.id)" [disabled]="store.busy()">Keep mine</button>
                <button class="primary small" (click)="useSharpened(i.id)" [disabled]="store.busy()">Use this version</button>
              </div>
            </div>
          } @else if (i.source === 'human' && !i.check) {
            <p class="faint small">A worker is sharpening this idea.</p>
          }
          @if (i.check) {
            <div class="check small"><strong>Team Lead Input:</strong> {{ i.check.notes }}
              @for (c of i.check.citations; track c) { @if (link(c); as url) { <a [href]="url" target="_blank" rel="noopener noreferrer" class="cite">{{ c }}</a> } }</div>
          }
          @if (withdrawing() === i.id) {
            <div class="stack tight withdraw">
              <span class="small">Why withdraw it? <span class="field-hint">Optional. Pick any that fit; workers use them to find better ideas next time.</span></span>
              <div class="reasons" role="group" aria-label="Reasons">
                @for (r of reasons; track r) {
                  <button type="button" class="reason small" [class.on]="picked().includes(r)" [attr.aria-pressed]="picked().includes(r)" (click)="toggleReason(r)">{{ r }}</button>
                }
                <button type="button" class="reason small" [class.on]="other()" [attr.aria-pressed]="other()" (click)="other.set(!other())">Other…</button>
              </div>
              @if (other()) {
                <input type="text" [(ngModel)]="withdrawReason" [name]="'wr-' + i.id" maxlength="300" placeholder="Your own reason" aria-label="Your own reason" (keydown.enter)="withdraw(i)" />
              }
              <div class="row end"><button class="ghost small" (click)="withdrawing.set(null)">Cancel</button><button class="small danger" (click)="withdraw(i)" [disabled]="store.busy()">Withdraw idea</button></div>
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
          <p class="muted small">{{ store.state().members.length > 1 ? 'The vote opens when every owner is ready. Until then anyone can still add ideas. Once it opens, this list is frozen and every owner approves one or more ideas.' : 'Starting the vote freezes this list. You approve one or more ideas.' }}</p>
          @if (store.state().members.length > 1) {
            <div class="row small ready">
              @for (m of store.state().members; track m.id) {
                <span [class]="'chip ' + (isReady(m.id) ? 'good' : 'muted')">{{ isReady(m.id) ? '✓' : '…' }} {{ m.displayName }}</span>
              }
            </div>
          }
          <div class="row">
            <span class="grow"></span>
            @if (imReady()) {
              <span class="faint small">Waiting for {{ waitingFor() }}</span>
              <button class="ghost" (click)="setReady(false)" [disabled]="store.busy()">Not ready yet</button>
            } @else {
              <button class="primary" (click)="setReady(true)" [disabled]="store.busy()">{{ store.state().members.length > 1 ? 'I’m ready to vote' : 'Start the idea vote' }}</button>
            }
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
    .sharp { padding: .75rem .9rem; border-radius: var(--radius-sm); border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border)); background: linear-gradient(var(--accent-soft), var(--accent-soft)), var(--surface); }
    .withdraw { border-top: 1px solid var(--border); padding-top: .7rem; }
    .reasons { display: flex; flex-wrap: wrap; gap: .4rem; }
    .reason { border-radius: 999px; padding: .3rem .75rem; background: var(--surface); color: var(--text-2); }
    .reason.on { background: var(--accent-soft); border-color: var(--accent); color: var(--text); }
    .cite { word-break: break-all; }
  `,
})
export class IdeaPool {
  protected store = inject(Store);
  protected link = safeUrl;
  protected workersBusy = computed(() => this.store.busy() || !!this.store.runningRun() || this.store.queuedRuns().length > 0);
  protected adding = signal(false);
  protected draft: IdeaDraft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
  protected picks = signal<string[]>([]);
  protected pool = computed(() => (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').reverse());
  protected openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected pastBallots = computed(() => (this.store.state().ideaBallots ?? []).filter(b => b.status !== 'OPEN').reverse());
  protected ideaById = (id: string) => (this.store.state().ideas ?? []).find(i => i.id === id) ?? null;
  protected ideaName = (id: string) => this.ideaById(id)?.name ?? 'an idea';
  protected myBallot = (b: IdeaBallot) => b.ballots.find(x => x.memberId === this.store.me()?.id) ?? null;
  protected togglePick(id: string) { this.picks.update(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); }
  protected async addIdea() {
    if (await this.store.dispatch({ type: 'AddIdea', idea: this.draft }, 'Idea added. A worker will sharpen it.')) {
      this.draft = { name: '', customer: '', problem: '', hypothesis: '', founderFit: '', howToTest: '' };
      this.adding.set(false);
    }
  }
  protected useSharpened(id: string) { void this.store.dispatch({ type: 'UseSharpenedIdea', ideaId: id }, 'Using the sharpened version.'); }
  protected keepMine(id: string) { void this.store.dispatch({ type: 'DismissSharpenedIdea', ideaId: id }, 'Kept your version.'); }
  protected withdrawing = signal<string | null>(null);
  protected withdrawReason = '';
  protected reasons = WITHDRAW_REASONS;
  protected picked = signal<string[]>([]);
  protected other = signal(false);
  protected startWithdraw(id: string) { this.withdrawReason = ''; this.picked.set([]); this.other.set(false); this.withdrawing.set(id); }
  protected toggleReason(r: string) { this.picked.update(p => p.includes(r) ? p.filter(x => x !== r) : [...p, r]); }
  protected async withdraw(i: { id: string; source: string }) {
    const own = this.other() ? this.withdrawReason.trim() : '';
    const reason = [...this.picked(), own].filter(Boolean).join('; ') || null;
    if (await this.store.dispatch({ type: 'WithdrawIdea', ideaId: i.id, reason }, reason ? 'Idea withdrawn. The workers will take your reason into account.' : 'Idea withdrawn.')) this.withdrawing.set(null);
  }
  protected moreIdeas() { void this.store.dispatch({ type: 'RequestMoreIdeas' }, 'Workers are looking for more ideas.'); }
  // D84: every owner readies up; the vote opens by itself when the last one does.
  private ready = computed(() => this.store.state().ideaVoteReady ?? []);
  protected isReady = (id: string) => this.ready().includes(id);
  protected imReady = computed(() => this.isReady(this.store.me()?.id ?? ''));
  protected waitingFor = computed(() => this.store.state().members.filter(m => !this.isReady(m.id)).map(m => m.displayName).join(', '));
  protected setReady(ready: boolean) {
    const last = ready && this.store.state().members.filter(m => !this.isReady(m.id) && m.id !== this.store.me()?.id).length === 0;
    void this.store.dispatch({ type: 'SetIdeaVoteReady', ready }, last ? 'Everyone is ready. The idea vote is open.' : ready ? 'You’re ready. The vote opens when everyone is.' : 'Marked not ready.');
  }
  protected async castBallot(id: string) {
    if (await this.store.dispatch({ type: 'CastIdeaBallot', ballotId: id, ideaIds: this.picks() }, 'Vote cast.')) this.picks.set([]);
  }
  protected cancelBallot(id: string) { void this.store.dispatch({ type: 'CancelIdeaBallot', ballotId: id, reason: 'Cancelled by an owner' }, 'Idea vote cancelled.'); }
}
