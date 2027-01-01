import { Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { JOB_TIER, MODEL_TIERS, ModelSettings, ModelTier, WorkerJob, recommendedTier, tierDef } from '@cw/domain';
import { Store } from '../../core/store';

/** D75: pick the model a worker runs on. The job's usual model is marked recommended. */
@Component({
  selector: 'app-model-picker',
  imports: [FormsModule, RouterLink],
  template: `
    <label class="field">
      <span [class.small]="compact()">Model</span>
      <select [ngModel]="tier()" (ngModelChange)="tier.set($event)" [name]="name()" [attr.aria-label]="'Model for ' + (label() || 'this worker')">
        @for (t of tiers(); track t.key) {
          <option [value]="t.key" [disabled]="t.key !== 'local' && !connected()">{{ t.name }} · {{ t.modelLabel }}{{ t.key === recommended() ? ' (recommended)' : '' }}{{ t.key !== 'local' && !connected() ? ' · connect Claude' : '' }}</option>
        }
      </select>
      <span class="faint small">{{ def().summary }} {{ def().runCostHint }}.
        @if (!connected() && recommended() !== 'local') { <a routerLink="/settings" [queryParams]="{ tab: 'models' }">Connect Claude</a> for the recommended model. }</span>
    </label>
  `,
})
export class ModelPicker {
  protected store = inject(Store);
  readonly tier = model.required<ModelTier>();
  readonly job = input.required<WorkerJob>();
  readonly name = input('model');
  readonly label = input('');
  readonly compact = input(false);
  /** D80: the hosted app has no local model. */
  protected readonly tiers = computed(() => MODEL_TIERS.filter(t => !(this.store.state().modelSettings.noLocal && t.key === 'local')));
  protected connected = computed(() => this.store.state().modelSettings.connected);
  protected recommended = computed(() => recommendedTier(this.store.state(), this.job()));
  protected def = computed(() => tierDef(this.tier()));
}

/** The tier to start a picker on: the job's recommended one, or Local until Claude is connected. */
export function startingTier(job: WorkerJob, connected: boolean, settings?: Pick<ModelSettings, 'noLocal'>): ModelTier {
  if (settings?.noLocal) return recommendedTier({ modelSettings: settings as ModelSettings }, job);
  return connected ? JOB_TIER[job] : 'local';
}
