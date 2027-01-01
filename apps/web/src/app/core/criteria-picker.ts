import { Component, OnInit, computed, inject, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DEFAULT_CRITERIA, matchCriterion } from '@cw/domain';
import { Toasts } from './toasts';

/**
 * D69: the idea criteria, part of the founder profile. The built-in must-haves to tick, plus your own.
 * Used wherever the profile is edited: setup, getting started and Settings.
 */
@Component({
  selector: 'app-criteria-picker',
  imports: [FormsModule],
  template: `
    <fieldset class="criteria">
      <legend>What an idea must have <span class="field-hint">Your team judges every idea by these.</span></legend>
      <div class="stack tight">
        @for (c of options(); track c) {
          <label class="checkbox"><input type="checkbox" [checked]="criteria().includes(c)" (change)="toggle(c)" /><span>{{ c }}</span></label>
        }
        <div class="row add">
          <input type="text" [(ngModel)]="custom" name="customCriterion" maxlength="200" placeholder="Add your own must-have" aria-label="Add your own must-have" (keydown.enter)="add(); $event.preventDefault()" />
          <button type="button" class="small" (click)="add()">Add</button>
        </div>
      </div>
    </fieldset>
  `,
  styles: `
    legend { font-weight: 600; }
    legend .field-hint { font-weight: 400; margin-left: .3rem; }
    .add { flex-wrap: nowrap; margin-top: .3rem; }
    .add input { flex: 1; min-width: 0; }
  `,
})
export class CriteriaPicker implements OnInit {
  private toasts = inject(Toasts);
  readonly criteria = model<string[]>([]);
  protected custom = '';
  /** Your own must-haves stay listed after you untick them, until you leave the form. */
  private extras = signal<string[]>([]);
  protected options = computed(() => [...DEFAULT_CRITERIA, ...this.extras()]);

  ngOnInit() {
    this.extras.set(this.criteria().filter(c => !DEFAULT_CRITERIA.includes(c)));
  }

  protected toggle(c: string) {
    const now = this.criteria();
    this.criteria.set(now.includes(c) ? now.filter(x => x !== c) : [...now, c]);
  }

  protected add() {
    const c = this.custom.trim();
    if (!c) return;
    this.custom = '';
    const existing = matchCriterion(c, this.options());
    if (existing !== c) {
      if (!this.criteria().includes(existing)) this.criteria.set([...this.criteria(), existing]);
      this.toasts.success(`Already on the list, so it is checked: "${existing}"`);
      return;
    }
    if (!this.options().includes(c)) this.extras.update(x => [...x, c]);
    if (!this.criteria().includes(c)) this.criteria.set([...this.criteria(), c]);
  }
}
