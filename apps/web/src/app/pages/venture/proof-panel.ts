import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProofGoal, ProposalAction, TESTING_STAGES, describeProofGoal, proofStatus } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

/**
 * D50: customer proof for the active venture. Owners log each real conversation; the tally is
 * measured against the venture's proof goal, and building can only be voted on once it is met.
 */
@Component({
  selector: 'app-proof-panel',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    @if (venture(); as v) {
      <section class="card proof stack" aria-labelledby="proof-h">
        <div class="row between">
          <span class="eyebrow">Customer proof</span>
          <span [class]="'chip ' + statusTone()">{{ statusLabel() }}</span>
        </div>
        <h2 id="proof-h">{{ testing() ? 'Prove people want it before you build' : 'Customer proof' }}</h2>
        <p class="muted small">Goal: {{ goalText() }}. A commitment is someone who pays a deposit, pre-orders or tries a done-by-hand version. Compliments don't count.</p>

        <div class="meters">
          @for (m of meters(); track m.label) {
            <div class="meter">
              <div class="row between small"><span>{{ m.label }}</span><strong>{{ m.value }} <span class="faint">of {{ m.goal }}</span></strong></div>
              <div class="bar" role="progressbar" [attr.aria-label]="m.label" [attr.aria-valuenow]="m.value" aria-valuemin="0" [attr.aria-valuemax]="m.goal"><span [style.width.%]="m.pct" [class.full]="m.value >= m.goal"></span></div>
            </div>
          }
        </div>

        @if (testing()) {
          @if (status().state === 'met') {
            <div class="checkpoint good stack tight">
              <strong>Proof goal met. Decide what's next.</strong>
              <span class="small muted">Build it, keep testing to be more sure, or stop. Building means planning and making the first version.</span>
              <div class="row">
                <button class="primary small" (click)="proposeStage('BUILD')" [disabled]="store.busy() || !!pendingStage()">{{ solo() ? 'Build it' : 'Vote to build' }}</button>
                <button class="small" (click)="keepTesting()" [disabled]="store.busy()">Keep testing</button>
                <button class="ghost small" (click)="confirmStop.set(true)" [disabled]="store.busy() || !!pendingStage()">Stop</button>
              </div>
            </div>
          } @else if (status().state === 'missed') {
            <div class="checkpoint warn stack tight">
              <strong>{{ status().talked }} conversations without meeting the goal.</strong>
              <span class="small muted">That's useful to know before spending time building. Keep testing with a sharper pitch or a narrower customer, pivot the idea, or stop.</span>
              <div class="row">
                <button class="small" (click)="keepTesting()" [disabled]="store.busy()">Keep testing</button>
                <a class="btn small" routerLink="/records/decisions/new" [queryParams]="{ kind: 'CHANGE_VENTURE_STAGE' }">Pivot</a>
                <button class="ghost small" (click)="confirmStop.set(true)" [disabled]="store.busy() || !!pendingStage()">Stop</button>
              </div>
            </div>
          }
          @if (confirmStop()) {
            <div class="checkpoint bad row between">
              <span class="small">Stop “{{ v.name }}”? It is archived, its unused credits return to the treasury and its open tasks are cancelled.</span>
              <div class="row"><button class="small" (click)="confirmStop.set(false)">Cancel</button><button class="danger small" (click)="proposeStage('STOPPED')" [disabled]="store.busy()">{{ solo() ? 'Stop the venture' : 'Vote to stop' }}</button></div>
            </div>
          }
          @if (pendingStage(); as p) { <p class="small"><a [routerLink]="['/records/decisions', p.id]">Vote open: {{ p.title }} →</a></p> }

          @if (suggestion(); as sg) {
            <div class="advice">
              <div class="row between"><strong class="small">Workers suggest for this idea</strong>
                <button class="small" (click)="useSuggestion(sg.goal)" [disabled]="store.busy() || !!pendingGoal()">{{ solo() ? 'Use this goal' : 'Vote for this goal' }}</button></div>
              <p class="small">{{ describe(sg.goal) }}</p>
              @if (sg.rationale) { <p class="muted small">{{ sg.rationale }}</p> }
            </div>
          }
          @if (pendingGoal(); as p) { <p class="small"><a [routerLink]="['/records/decisions', p.id]">Vote open: {{ p.title }} →</a></p> }

          <div class="row">
            <button class="primary" (click)="logging.set(!logging())">{{ logging() ? 'Close' : 'Log a conversation' }}</button>
            <button class="ghost small" (click)="editing.set(!editing())">{{ editing() ? 'Close' : 'Change the goal' }}</button>
          </div>

          @if (editing()) {
            <div class="card tinted flat stack">
              <div class="row">
                <label class="field"><span class="small">Conversations</span><input type="number" [(ngModel)]="draft.conversations" name="g-conv" min="3" max="100" style="width:7rem" /></label>
                <label class="field"><span class="small">Confirm the problem</span><input type="number" [(ngModel)]="draft.confirmations" name="g-conf" min="1" style="width:7rem" /></label>
                <label class="field"><span class="small">Commit</span><input type="number" [(ngModel)]="draft.commitments" name="g-com" min="0" style="width:7rem" /></label>
              </div>
              @if (lowers()) { <div class="notice warn small"><span>⚠</span><span>This lowers the bar after results are in. That is how people talk themselves into building something nobody pays for. Make sure there is a reason beyond the results so far.</span></div> }
              <div class="row end"><button class="primary small" (click)="proposeGoal(draft)" [disabled]="store.busy() || !!pendingGoal()">{{ solo() ? 'Save the goal' : 'Vote for this goal' }}</button></div>
            </div>
          }

          @if (logging()) {
            <div class="card tinted flat stack">
              <label class="field"><span>Who you talked to <span class="field-hint">A description is enough, e.g. "owner of a 3-person landscaping company". No full names or contact details.</span></span>
                <input type="text" [(ngModel)]="who" name="c-who" maxlength="120" /></label>
              <label class="field"><span>What they said <span class="field-hint">Facts about what they do today and what they pay for, not opinions about your idea.</span></span>
                <textarea [(ngModel)]="notes" name="c-notes" rows="3" maxlength="2000"></textarea></label>
              <label class="checkbox"><input type="checkbox" [(ngModel)]="confirmed" name="c-conf" /><span>They have this problem now</span></label>
              <label class="checkbox"><input type="checkbox" [(ngModel)]="committed" name="c-com" /><span>They committed: paid a deposit, pre-ordered or agreed to try a done-by-hand version</span></label>
              <div class="row end"><button class="primary small" (click)="saveConversation()" [disabled]="store.busy()">Save conversation</button></div>
            </div>
          }
        }

        @if (log().length) {
          <ul class="list small convo">
            @for (c of log(); track c.id) {
              <li>
                <div class="row between">
                  <strong>{{ c.who }}</strong>
                  <span class="row tight">
                    @if (c.committed) { <span class="chip good">Committed</span> } @else if (c.confirmed) { <span class="chip info">Confirmed</span> } @else { <span class="chip muted">Not confirmed</span> }
                  </span>
                </div>
                <p class="pre">{{ c.notes }}</p>
                <div class="row between faint">
                  <span>Logged by {{ memberName(c.loggedBy) }} · {{ c.at | ago: store.now() }}</span>
                  @if (c.loggedBy === me()) {
                    @if (removing() === c.id) {
                      <span class="row tight"><button class="ghost small" (click)="removing.set(null)">Keep</button><button class="danger small" (click)="remove(c.id)">Remove</button></span>
                    } @else { <button class="ghost small" (click)="removing.set(c.id)">Remove</button> }
                  }
                </div>
              </li>
            }
          </ul>
        } @else if (testing()) {
          <p class="faint small">No conversations logged yet. Each one you log counts toward the goal, and the workers read them before every run.</p>
        }
      </section>
    }
  `,
  styles: `
    .meters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: .9rem; }
    .meter { display: flex; flex-direction: column; gap: .35rem; }
    .bar { height: 8px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
    .bar span { display: block; height: 100%; background: var(--accent); border-radius: 999px; transition: width .3s ease; }
    .bar span.full { background: var(--good); }
    .checkpoint { padding: .8rem .9rem; border-radius: var(--radius-sm); border: 1px solid var(--border); gap: .5rem; flex-wrap: wrap; }
    .checkpoint.good { border-color: var(--good); background: var(--good-soft); }
    .checkpoint.warn { border-color: var(--warn); background: var(--warn-soft); }
    .checkpoint.bad { border-color: var(--bad); background: var(--bad-soft); }
    .advice { border: 1px dashed color-mix(in srgb, var(--accent) 50%, var(--border)); border-radius: var(--radius-sm); padding: .7rem .85rem; background: var(--accent-soft); display: flex; flex-direction: column; gap: .3rem; }
    .convo li { display: flex; flex-direction: column; gap: .3rem; }
    .row.tight { gap: .3rem; }
  `,
})
export class ProofPanel {
  protected store = inject(Store);
  protected describe = describeProofGoal;

  protected logging = signal(false);
  protected editing = signal(false);
  protected confirmStop = signal(false);
  protected removing = signal<string | null>(null);
  protected who = '';
  protected notes = '';
  protected confirmed = false;
  protected committed = false;
  protected draft: ProofGoal = { conversations: 10, confirmations: 5, commitments: 2 };

  protected venture = computed(() => this.store.activeVenture());
  protected testing = computed(() => { const v = this.venture(); return !!v && TESTING_STAGES.includes(v.stage); });
  protected status = computed(() => proofStatus(this.store.state(), this.venture()!.id));
  protected goalText = computed(() => describeProofGoal(this.status().goal));
  protected solo = computed(() => this.store.state().members.length <= 1);
  protected me = computed(() => this.store.founder()?.id ?? null);
  protected log = computed(() => (this.store.state().conversations ?? []).filter(c => c.ventureId === this.venture()?.id).slice().reverse());
  protected meters = computed(() => {
    const p = this.status();
    const m = (label: string, value: number, goal: number) => ({ label, value, goal, pct: goal ? Math.min(100, (value / goal) * 100) : 100 });
    return [m('Conversations', p.talked, p.goal.conversations), m('Confirmed the problem', p.confirmed, p.goal.confirmations), m('Committed', p.committed, p.goal.commitments)];
  });
  protected statusLabel = computed(() => !this.testing() ? 'Past testing' : ({ testing: 'Testing', met: 'Goal met', missed: 'Goal not met' } as const)[this.status().state]);
  protected statusTone = computed(() => !this.testing() ? 'muted' : ({ testing: 'info', met: 'good', missed: 'warn' } as const)[this.status().state]);
  /** The workers' suggestion, while it differs from the current goal. */
  protected suggestion = computed(() => {
    const sg = this.venture()?.proofSuggestion;
    const g = this.status().goal;
    return sg && (sg.goal.conversations !== g.conversations || sg.goal.confirmations !== g.confirmations || sg.goal.commitments !== g.commitments) ? sg : null;
  });
  /** Open votes only; worker drafts wait on the Decisions page. */
  private openVote = (match: (a: ProposalAction) => boolean) => this.store.state().proposals.find(p =>
    p.status === 'OPEN' && match(p.action) && 'ventureId' in p.action && p.action.ventureId === this.venture()?.id) ?? null;
  protected pendingGoal = computed(() => this.openVote(a => a.kind === 'SET_PROOF_GOAL'));
  protected pendingStage = computed(() => this.openVote(a => a.kind === 'CHANGE_VENTURE_STAGE' && (a.toStage === 'BUILD' || a.toStage === 'STOPPED')));
  protected lowers = () => {
    const g = this.status().goal;
    return this.status().talked > 0 && (this.draft.confirmations < g.confirmations || this.draft.commitments < g.commitments);
  };

  protected memberName(id: string) { return this.store.state().members.find(m => m.id === id)?.displayName ?? 'a former owner'; }

  protected async saveConversation() {
    const ok = await this.store.dispatch({ type: 'LogConversation', who: this.who, notes: this.notes, confirmed: this.confirmed, committed: this.committed }, 'Conversation logged.');
    if (ok) { this.who = ''; this.notes = ''; this.confirmed = false; this.committed = false; this.logging.set(false); }
  }
  protected remove(id: string) { this.removing.set(null); void this.store.dispatch({ type: 'RemoveConversation', conversationId: id }, 'Conversation removed.'); }

  protected keepTesting() {
    const g = this.status().goal;
    this.draft = { ...g, conversations: Math.max(g.conversations, this.status().talked) + 5 };
    this.editing.set(true);
  }
  protected useSuggestion(goal: ProofGoal) { void this.proposeGoal(goal); }

  protected async proposeGoal(goal: ProofGoal) {
    const v = this.venture()!;
    const g = { conversations: Number(goal.conversations), confirmations: Number(goal.confirmations), commitments: Number(goal.commitments) };
    if (await this.propose(`Proof goal for ${v.name}`, `Set the proof goal to: ${describeProofGoal(g)}.`, { kind: 'SET_PROOF_GOAL', ventureId: v.id, goal: g }, 'Proof goal updated.')) this.editing.set(false);
  }

  protected async proposeStage(toStage: 'BUILD' | 'STOPPED') {
    const v = this.venture()!;
    const p = this.status();
    const evidence = `${p.talked} conversations, ${p.confirmed} confirmed the problem, ${p.committed} committed (goal: ${describeProofGoal(p.goal)}).`;
    const ok = toStage === 'BUILD'
      ? await this.propose(`Build ${v.name}`, `The proof goal is met: ${evidence} Move the venture to Build.`, { kind: 'CHANGE_VENTURE_STAGE', ventureId: v.id, toStage, pivotHypothesis: null }, `${v.name} moves to Build.`)
      : await this.propose(`Stop ${v.name}`, `Stop the venture. Evidence so far: ${evidence}`, { kind: 'CHANGE_VENTURE_STAGE', ventureId: v.id, toStage, pivotHypothesis: null }, `${v.name} stopped.`);
    if (ok) this.confirmStop.set(false);
  }

  /** Proposing is voting for it; solo, that decides it right away. */
  private async propose(title: string, summary: string, action: ProposalAction, soloDone: string): Promise<boolean> {
    const before = this.store.state().nextProposalNumber;
    const ok = await this.store.dispatch({
      type: 'CreateProposal', source: 'human', openNow: true,
      input: { title, summary, rationale: '', action, citations: [], risks: '', successCriteria: '', stopCriteria: '' },
    });
    const p = ok ? this.store.state().proposals.find(x => x.number === before) : null;
    if (!p) return false;
    return this.store.dispatch({ type: 'CastVote', proposalId: p.id, choice: 'approve', feedback: null }, this.solo() ? soloDone : 'Your vote is in. Waiting on the other owners.');
  }
}
