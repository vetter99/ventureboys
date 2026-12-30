import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DEFAULT_RULES, FOUNDING_ALLOWANCE, INITIAL_CREDITS, StartPath, describeFraction } from '@cw/domain';
import { Store } from '../../core/store';
import { DEFAULT_FOUNDER_NAME, DEFAULT_ORG_NAME } from '../../core/founder-defaults';
import { TERMS } from '../../core/format';
import { Tip } from '../../core/tip';

const STEPS = ['Organization', 'Rules', 'How to start'];

@Component({
  selector: 'app-setup',
  imports: [FormsModule, Tip],
  template: `
    <main class="setup">
      <header class="stack tight">
        <span class="faint small">VentureBoys · new organization</span>
        <h1>Set up your organization</h1>
        <p class="muted">Founder settings only. No votes are needed to get started.</p>
      </header>

      <ol class="steps" aria-label="Setup progress">
        @for (s of steps; track s; let i = $index) {
          <li [class.current]="i === step()" [class.done]="i < step()" [attr.aria-current]="i === step() ? 'step' : null">
            <span class="n">{{ i + 1 }}</span>{{ s }}
          </li>
        }
      </ol>

      <section class="card">
        @switch (step()) {
          @case (0) {
            <div class="stack">
              <h2>Organization</h2>
              <label class="field"><span>Organization name</span>
                <input type="text" [(ngModel)]="orgName" name="orgName" maxlength="80" placeholder="e.g. Venture Boys" autofocus />
              </label>
              <label class="field"><span>Your name</span>
                <input type="text" [(ngModel)]="founderName" name="founderName" maxlength="60" placeholder="How you'll appear in votes and history" />
              </label>
              <p class="faint small">Your mission, focus areas, idea criteria and validation bar are decided next, by vote, as your founding decisions.</p>
            </div>
          }
          @case (1) {
            <div class="stack">
              <h2>Rules and economy</h2>
              <p class="muted">These defaults start your charter. After setup, changing them takes a charter change proposal.</p>
              <dl class="facts">
                <dt>Treasury</dt><dd>{{ initialCredits.toLocaleString('en-US') }} credits: the workers' budget. Every worker action costs credits from a budget you approve.</dd>
                <dt>Shares</dt><dd>1,000 shares, all yours. Shares set voting weight. Up to {{ rules.rewardReserveCapTenths / 10 }} more shares are reserved for verified human tasks.</dd>
                <dt>Ordinary proposals <app-tip label="ordinary proposals" [text]="terms.ordinary" /></dt><dd>Pass with {{ ordinary }}.</dd>
                <dt>Charter changes <app-tip label="charter changes" [text]="terms.constitutional" /></dt><dd>Pass with {{ constitutional }}.</dd>
                <dt>Quorum <app-tip label="quorum" [text]="terms.quorum" /></dt><dd>{{ rules.quorum.num }}/{{ rules.quorum.den }} of all share weight must vote (approve, reject or abstain).</dd>
                <dt>Vote deadline</dt><dd>{{ rules.defaultDeadlineHours }} hours by default. As the only shareholder, your vote resolves a proposal immediately.</dd>
                <dt>Human task rewards</dt><dd>Small {{ rules.rewardTiersTenths.small / 10 }} · Medium {{ rules.rewardTiersTenths.medium / 10 }} · Large {{ rules.rewardTiersTenths.large / 10 }} shares; Exceptional {{ rules.rewardTiersTenths.exceptional / 10 }} shares by proposal.</dd>
              </dl>
              <div class="notice"><span>✓</span><span>Your first human task, <strong>Complete your founder profile</strong> ({{ rules.rewardTiersTenths.small / 10 }} shares), is created as soon as you finish setup.</span></div>
              <div class="notice info"><span>ℹ</span><span>Credits and shares are <strong>virtual</strong>: no cash value, not transferable, and shares are not equity in any real business.</span></div>
              <label class="checkbox">
                <input type="checkbox" [(ngModel)]="allowanceOk" name="allowanceOk" />
                <span>Reserve a <strong>{{ allowance }}-credit founding allowance</strong> for the workers' first discovery and drafting work.</span>
              </label>
            </div>
          }
          @case (2) {
            <div class="stack">
              <h2>How do you want to start?</h2>
              <label class="choice">
                <input type="radio" name="startPath" value="discover" [(ngModel)]="startPath" />
                <div><strong>Find opportunities for me</strong>
                  <div class="faint small">The workers research your profile and the web, then draft 2–3 venture proposals. It starts as soon as you submit your founder profile.</div></div>
              </label>
              <label class="choice">
                <input type="radio" name="startPath" value="own_idea" [(ngModel)]="startPath" />
                <div><strong>I have an idea</strong>
                  <div class="faint small">The workers research your idea and draft a validation proposal for it.</div></div>
              </label>
              @if (startPath === 'own_idea') {
                <label class="field"><span>Your idea</span>
                  <textarea [(ngModel)]="idea" name="idea" maxlength="2000" rows="4" placeholder="Who has what problem, and what you'd build"></textarea>
                </label>
              }
            </div>
          }
        }
      </section>

      <footer class="row between">
        <button class="ghost" (click)="back()" [disabled]="step() === 0">Back</button>
        @if (step() < steps.length - 1) {
          <button class="primary" (click)="next()">Continue</button>
        } @else {
          <button class="primary" (click)="finish()" [disabled]="store.busy()">Activate charter</button>
        }
      </footer>
      @if (error()) { <p class="notice warn" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .setup { max-width: 760px; margin: 0 auto; padding: 3rem 1.25rem 4rem; display: flex; flex-direction: column; gap: 1.25rem; }
    .steps { list-style: none; padding: 0; margin: 0; display: flex; gap: .5rem; flex-wrap: wrap; }
    .steps li { display: flex; align-items: center; gap: .45rem; color: var(--text-3); font-size: .88rem; padding: .3rem .7rem .3rem .35rem; border-radius: 999px; border: 1px solid var(--border); }
    .steps .n { display: inline-flex; width: 1.4rem; height: 1.4rem; border-radius: 999px; align-items: center; justify-content: center; background: var(--surface-2); font-size: .75rem; }
    .steps li.current { color: var(--text); border-color: var(--accent); }
    .steps li.current .n { background: var(--accent); color: var(--accent-ink); }
    .steps li.done { color: var(--text-2); }
  `,
})
export class SetupPage {
  protected terms = TERMS;
  protected store = inject(Store);
  private router = inject(Router);
  protected steps = STEPS;
  protected step = signal(0);
  protected error = signal<string | null>(null);
  protected rules = DEFAULT_RULES;
  protected ordinary = describeFraction(DEFAULT_RULES.ordinaryThreshold);
  protected constitutional = describeFraction(DEFAULT_RULES.constitutionalThreshold);
  protected initialCredits = INITIAL_CREDITS;
  protected allowance = FOUNDING_ALLOWANCE;

  protected orgName = DEFAULT_ORG_NAME;
  protected founderName = DEFAULT_FOUNDER_NAME;
  protected allowanceOk = true;
  protected startPath: StartPath = 'discover';
  protected idea = '';
  protected next() {
    const msg = this.validate(this.step());
    this.error.set(msg);
    if (!msg) this.step.update(s => s + 1);
  }

  protected back() {
    this.error.set(null);
    this.step.update(s => Math.max(0, s - 1));
  }

  private validate(step: number): string | null {
    if (step === 0 && (!this.orgName.trim() || !this.founderName.trim())) return 'Enter an organization name and your name.';
    if (step === 1 && !this.allowanceOk) return 'The founding allowance is needed so the workers can do their first discovery work. Confirm it to continue.';
    if (step === 2 && this.startPath === 'own_idea' && !this.idea.trim()) return 'Describe your idea, or choose "Find opportunities for me".';
    return null;
  }

  protected async finish() {
    for (let i = 0; i < STEPS.length; i++) {
      const msg = this.validate(i);
      if (msg) { this.error.set(msg); this.step.set(i); return; }
    }
    const ok = await this.store.dispatch({
      type: 'CompleteSetup', orgName: this.orgName, founderName: this.founderName,
      startPath: this.startPath, idea: this.startPath === 'own_idea' ? this.idea : null,
    }, 'Charter activated. Your first human task is waiting: complete your founder profile.');
    if (ok) await this.router.navigateByUrl('/');
  }
}
