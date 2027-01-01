import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DEFAULT_RULES, FounderProfile, INITIAL_CREDITS, describeFraction } from '@cw/domain';
import { Store } from '../../core/store';
import { DEFAULT_FOUNDER_NAME, DEFAULT_ORG_NAME, DEFAULT_SEED_IDEA, FOUNDER_DEFAULTS, PROFILE_FIELDS } from '../../core/founder-defaults';
import { TERMS } from '../../core/format';
import { Tip } from '../../core/tip';

const STEPS = ['Organization', 'Rules', 'Your profile'];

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
              <p class="faint small">Next you set your direction: mission, where you look, and idea criteria. Then you gather ideas that fit and vote on one. The winner becomes your venture.</p>
            </div>
          }
          @case (1) {
            <div class="stack">
              <h2>Rules and economy</h2>
              <dl class="facts">
                
                <dt>Shares</dt><dd>1,000 shares, all yours. Shares set voting weight. Up to {{ rules.rewardReserveCapTenths / 10 }} more shares are reserved for verified human tasks.</dd>
                <dt>Ordinary proposals <app-tip label="ordinary proposals" [text]="terms.ordinary" /></dt><dd>Pass with {{ ordinary }}.</dd>
                <dt>Charter changes <app-tip label="charter changes" [text]="terms.constitutional" /></dt><dd>Pass with {{ constitutional }}.</dd>
                <dt>Quorum <app-tip label="quorum" [text]="terms.quorum" /></dt><dd>{{ rules.quorum.num }}/{{ rules.quorum.den }} of all share weight must vote (approve, reject or abstain).</dd>
                <dt>Vote deadline</dt><dd>{{ rules.defaultDeadlineHours }} hours by default. As the only shareholder, your vote resolves a proposal immediately.</dd>
                <dt>Human task rewards</dt><dd>Tasks the workers request pay Small {{ rules.rewardTiersTenths.small / 10 }} · Medium {{ rules.rewardTiersTenths.medium / 10 }} · Large {{ rules.rewardTiersTenths.large / 10 }} shares. Tasks you create pay nothing unless the owners approve a reward.</dd>
              </dl>
              <p class="faint small">These defaults start your charter. After setup, changing them takes a charter change proposal.</p>
            </div>
          }
          @case (2) {
            <div class="stack">
              <h2>Your founder profile</h2>
              <p class="muted">The workers build their ideas and advice on this. The problems you have run into matter most. You can change it any time in Settings.</p>
              <div class="notice warn small"><span>⚠</span><span>The workers' <strong>web searches and page visits leave this computer</strong>. Don't include secrets, bank details or other people's personal information.</span></div>
              <div class="form-grid">
                @for (f of profileFields; track f.key) {
                  <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                    <textarea [(ngModel)]="profile[f.key]" [name]="'pf-' + f.key" rows="3" maxlength="2000"></textarea></label>
                }
              </div>
              @if (seed) {
                <label class="seed small"><input type="checkbox" [(ngModel)]="useSeed" name="seed" />
                  <span><strong>Start with a prototype idea: {{ seed.name }}</strong><span class="muted">It goes into your idea pool, ready to vote on and build. You can withdraw it any time.</span></span></label>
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
    .seed { display: flex; gap: .6rem; align-items: flex-start; padding: .7rem .8rem; border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); }
    .seed input { margin-top: .2rem; }
    .seed > span { display: flex; flex-direction: column; gap: .15rem; }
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

  protected orgName = DEFAULT_ORG_NAME;
  protected founderName = DEFAULT_FOUNDER_NAME;
  protected profile: FounderProfile = { ...FOUNDER_DEFAULTS };
  protected profileFields = PROFILE_FIELDS;
  protected seed = DEFAULT_SEED_IDEA;
  protected useSeed = !!DEFAULT_SEED_IDEA;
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
    if (step === 2 && !this.profile.problems.trim() && !this.profile.skills.trim()) return 'Add at least your skills or a problem you have run into. The workers build on it.';
    return null;
  }

  protected async finish() {
    for (let i = 0; i < STEPS.length; i++) {
      const msg = this.validate(i);
      if (msg) { this.error.set(msg); this.step.set(i); return; }
    }
    const ok = await this.store.dispatch({
      type: 'CompleteSetup', orgName: this.orgName, founderName: this.founderName,
      profile: this.profile, startPath: 'discover', idea: null, seedIdea: this.useSeed ? this.seed : null,
    }, 'Charter activated. Next: gather ideas for your first vote.');
    if (ok) await this.router.navigateByUrl('/');
  }
}
