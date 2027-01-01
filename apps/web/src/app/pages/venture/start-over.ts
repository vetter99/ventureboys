import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Store } from '../../core/store';

/**
 * D74: the prebuilt "start over" decision. Stops the venture and goes back to picking an idea.
 * Proposing it is a yes vote; with one owner that decides it right away.
 */
@Component({
  selector: 'app-start-over',
  imports: [FormsModule, RouterLink],
  template: `
    @if (store.activeVenture(); as v) {
      @if (pending(); as p) {
        <span class="small muted">A vote to start over is open. <a [routerLink]="['/records/decisions', p.id]">See it</a></span>
      } @else if (!confirming()) {
        <button class="small" [class.ghost]="!prominent()" (click)="confirming.set(true)">Start over with a new idea</button>
      } @else {
        <div class="card warn stack confirm">
          <strong>Start over?</strong>
          <p class="small">This stops {{ v.name }} and takes you back to picking an idea. Its history, builds and findings stay in the records.{{ solo() ? '' : ' The other owners vote on it first.' }}</p>
          <label class="field"><span class="small">Why? <span class="field-hint">Optional. The team uses it when it looks for new ideas.</span></span>
            <textarea rows="2" maxlength="500" [(ngModel)]="reason" name="so-reason" placeholder="e.g. Nobody we asked had this problem."></textarea></label>
          <div class="row"><button class="danger small" (click)="go()" [disabled]="store.busy()">{{ solo() ? 'Start over' : 'Vote to start over' }}</button><button class="ghost small" (click)="confirming.set(false)">Keep going</button></div>
        </div>
      }
    }
  `,
  styles: `.confirm { max-width: 520px; text-align: left; }`,
})
export class StartOver {
  protected store = inject(Store);
  private router = inject(Router);
  /** A filled button where starting over is the expected next step. */
  prominent = input(false);
  protected confirming = signal(false);
  protected reason = '';
  protected solo = computed(() => this.store.state().members.length <= 1);
  protected pending = computed(() => {
    const v = this.store.activeVenture();
    return this.store.openProposals().find(p => p.action.kind === 'CHANGE_VENTURE_STAGE' && p.action.ventureId === v?.id && p.action.toStage === 'STOPPED') ?? null;
  });

  protected async go() {
    const v = this.store.activeVenture();
    if (!v) return;
    const why = this.reason.trim();
    const before = this.store.state().nextProposalNumber;
    const ok = await this.store.dispatch({
      type: 'CreateProposal', source: 'human', openNow: true,
      input: {
        title: `Start over: pick a new idea`, summary: `Stop ${v.name} and go back to picking an idea. Its history stays in the records.${why ? ` Why: ${why}` : ''}`,
        rationale: why, action: { kind: 'CHANGE_VENTURE_STAGE', ventureId: v.id, toStage: 'STOPPED', pivotHypothesis: null },
        citations: [], risks: '', successCriteria: '', stopCriteria: '',
      },
    });
    const p = ok ? this.store.state().proposals.find(x => x.number === before) : null;
    if (!p) return;
    const voted = await this.store.dispatch({ type: 'CastVote', proposalId: p.id, choice: 'approve', feedback: why || null }, this.solo() ? `${v.name} stopped. Pick your next idea.` : 'Your vote is in. Waiting on the other owners.');
    if (voted) { this.confirming.set(false); this.reason = ''; if (!this.store.activeVenture()) void this.router.navigateByUrl('/founding'); }
  }
}
