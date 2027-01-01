import { Component, computed, inject, input } from '@angular/core';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

/** D71: the team lead's short kickoff plan, which the team works from. */
@Component({
  selector: 'app-kickoff-plan',
  imports: [...SHARED_PIPES],
  template: `
    @if (store.activeVenture(); as v) {
      @if (v.kickoff; as k) {
        <section class="card accent">
          <div class="card-head"><h2>Kickoff plan</h2><span class="faint small">{{ store.workerRole(k.workerId) }} · {{ k.at | ago: store.now() }}</span></div>
          <dl class="facts" [class.small]="compact()">
            <dt>For</dt><dd>{{ k.customer }}</dd>
            <dt>Riskiest assumption</dt><dd>{{ k.riskiestAssumption }}</dd>
            <dt>The MVP</dt><dd>{{ k.mvp }}</dd>
            @if (!compact()) {
              <dt>Not in the MVP</dt><dd>{{ k.notInMvp }}</dd>
              <dt>First users from</dt><dd>{{ k.firstUsers }}</dd>
            }
            <dt>The number to watch</dt><dd>{{ k.measure }}</dd>
          </dl>
        </section>
      } @else if (writing()) {
        <section class="card">
          <div class="card-head"><h2>Kickoff plan</h2></div>
          <p class="muted small">Your Team Lead is writing a short plan first: who it's for, the riskiest assumption, what the MVP does and leaves out, and the one number to watch. Then the MVP gets built.</p>
        </section>
      }
    }
  `,
})
export class KickoffPlanCard {
  protected store = inject(Store);
  /** Home shows the short version. */
  compact = input(false);
  protected writing = computed(() => this.store.state().agentRuns.some(r => r.purpose === 'kickoff' && (r.state === 'queued' || r.state === 'running')));
}
