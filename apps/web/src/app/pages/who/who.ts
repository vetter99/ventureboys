import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ACHIEVEMENTS, DEFAULT_PROFILE_CRITERIA, FounderProfile, activeVenture, memberUnits, outstandingUnits } from '@cw/domain';
import { PROFILE_FIELDS } from '../../core/founder-defaults';
import { Store } from '../../core/store';

const BLANK: FounderProfile = { skills: '', experience: '', problems: '', customerAccess: '', assets: '', interests: '', inspiration: '', constraints: '', ideaCriteria: [...DEFAULT_PROFILE_CRITERIA] };

/**
 * D80: "Who are you?" Reached after opening the invite link. Pick your name to sign in, or join as a new owner.
 * There are no passwords in the MVP: picking a name is the sign-in.
 */
@Component({
  selector: 'app-who',
  imports: [FormsModule],
  template: `
    <main class="who">
      <h1>You're in. Welcome to {{ store.org()?.name }}.</h1>
      @if (!joining()) {
        <section class="card welcome">
          <p>Okay, so here's the idea. A few of us own a company together, and instead of hiring people we've got a crew of AI workers. They research, they build, they test. We just point them in the right direction and make the calls.</p>
          <p>We go after small stuff: one web page that does one thing really well. Cheap to build, quick to try, and if one takes off, we all win.</p>
          <p>The second you join you own the same share as everyone else, and you earn more just by pitching in. Vote, throw in ideas, help the team out when they're stuck.</p>
          <p>And yes, there are achievements. Your first vote is easy. Your first dollar is where it gets good. A $1,000 month is the dream.</p>
          <div class="path" aria-label="Achievements">
            @for (a of path(); track a.key) {
              <span [class]="'step' + (a.done ? ' done' : '')" [title]="a.description">{{ a.name }}</span>
            }
          </div>
          <p class="faint small">{{ unlocked() }} of {{ total }} unlocked so far.</p>
          <p class="now"><strong>Where we're at:</strong> {{ happening() }}</p>
        </section>
        <p class="muted">Who are you?</p>
        <ul class="people">
          @for (m of owners(); track m.id) {
            <li><button class="person" (click)="pick(m.id)" [disabled]="store.busy()">
              <span class="avatar" aria-hidden="true">{{ m.name.charAt(0) }}</span>
              <span><strong>{{ m.name }}</strong><span class="faint small">{{ m.pct }} of the shares{{ m.id === store.me()?.id ? ' · signed in' : '' }}</span></span>
            </button></li>
          }
        </ul>
        <button class="primary" (click)="joining.set(true)">I'm new, let me in</button>
        <p class="faint small" style="margin-top:1.2rem">Anyone with the invite link can sign in as any owner. Only pick your own name.</p>
      } @else {
        <section class="card">
          <h2>Join as an owner</h2>
          <p class="muted small">You get an equal share of {{ store.org()?.name }}: the same as the average owner now. You work as one of the company's CEOs: ask the Team Lead for anything, and vote on big decisions.</p>
          <form (ngSubmit)="join()">
            <label class="field"><span>Your name</span><input type="text" [(ngModel)]="name" name="name" maxlength="60" autocomplete="given-name" required /></label>
            <h3 class="h3">Your founder profile</h3>
            <p class="faint small">The team looks for work where the owners' strengths meet. Fill in what you can; you can change it later in Settings.</p>
            <div class="form-grid">
              @for (f of fields; track f.key) {
                <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                  <textarea [(ngModel)]="profile[f.key]" [name]="'pf-' + f.key" rows="2" maxlength="2000"></textarea></label>
              }
            </div>
            @if (problem()) { <p class="notice small">{{ problem() }}</p> }
            <div class="row end" style="margin-top:.8rem">
              <button type="button" class="ghost" (click)="joining.set(false)">Back</button>
              <button type="submit" class="primary" [disabled]="store.busy()">Join {{ store.org()?.name }}</button>
            </div>
          </form>
        </section>
      }
    </main>
  `,
  styles: `
    .who { max-width: 640px; margin: 4rem auto; padding: 0 1rem; }
    .who h1 { font-size: 1.6rem; margin-bottom: .2rem; }
    .people { list-style: none; padding: 0; margin: 1rem 0; display: flex; flex-direction: column; gap: .5rem; }
    .person { width: 100%; display: flex; align-items: center; gap: .8rem; text-align: left; padding: .7rem .9rem; }
    .person > span:last-child { display: flex; flex-direction: column; }
    .avatar { width: 2rem; height: 2rem; border-radius: 50%; display: grid; place-items: center; background: var(--accent-soft, #fde7dc); color: var(--accent, #c2410c); font-weight: 600; }
    .h3 { font-size: .95rem; margin: 1rem 0 .3rem; }
    .welcome { margin: 1rem 0 1.5rem; }
    .welcome p { margin: 0 0 .7rem; }
    .welcome .now { margin: 0; }
    .path { display: flex; flex-wrap: wrap; gap: .35rem; margin: .2rem 0 .4rem; }
    .step { font-size: .8rem; padding: .2rem .55rem; border-radius: 999px; background: var(--surface-2, #f4f4f5); color: var(--muted, #71717a); white-space: nowrap; }
    .step.done { background: var(--accent-soft, #fde7dc); color: var(--accent, #c2410c); font-weight: 600; }
    .now { margin: 0; padding-top: .7rem; border-top: 1px solid var(--border, #eee); }
  `,
})
export class WhoPage {
  protected store = inject(Store);
  private router = inject(Router);
  protected fields = PROFILE_FIELDS;
  protected joining = signal(false);
  protected problem = signal<string | null>(null);
  protected name = '';
  protected profile: FounderProfile = { ...BLANK, ideaCriteria: [...BLANK.ideaCriteria] };

  protected owners = computed(() => {
    const s = this.store.state();
    const total = outstandingUnits(s) || 1;
    return s.members.map(m => ({ id: m.id, name: m.displayName, pct: `${((memberUnits(s, m.id) / total) * 100).toFixed(1).replace(/\.0$/, '')}%` }));
  });

  /** The road from first vote to a $1,000 month, lit where anyone in the company has unlocked it. */
  private readonly pathKeys = ['first_vote', 'team_assembled', 'first_build', 'launched', 'first_user', 'users_100', 'first_dollar', 'month_100', 'month_1000'];
  protected total = ACHIEVEMENTS.length;
  private done = computed(() => new Set((this.store.state().achievements ?? []).map(a => a.key)));
  protected unlocked = computed(() => ACHIEVEMENTS.filter(a => this.done().has(a.key)).length);
  protected path = computed(() => this.pathKeys.map(k => ACHIEVEMENTS.find(a => a.key === k)!).filter(Boolean).map(a => ({ ...a, done: this.done().has(a.key) })));

  /** One plain sentence on where the company is, for someone who just opened the invite link. */
  protected happening = computed(() => {
    const s = this.store.state();
    const v = activeVenture(s);
    if (v) return `the team is building ${v.name}.`;
    const ballot = (s.ideaBallots ?? []).find(b => b.status === 'OPEN');
    if (ballot) return `we're voting on which idea to build. There are ${ballot.candidateIds.length} on the ballot.`;
    const n = (s.ideas ?? []).filter(i => i.state === 'candidate').length;
    return n ? `still collecting ideas, ${n} so far. Throw yours in, then hit "I'm ready to vote" when you're done.` : 'just getting started, no ideas yet. Bring one.';
  });

  protected async pick(id: string) {
    if (await this.store.signIn(id)) void this.router.navigateByUrl('/');
  }

  protected async join() {
    if (!this.name.trim()) return this.problem.set('Add your name.');
    if (!this.profile.skills.trim() && !this.profile.problems.trim()) return this.problem.set('Add at least your skills or a problem you have run into. The team builds on it.');
    this.problem.set(null);
    if (await this.store.join(this.name.trim(), this.profile)) void this.router.navigateByUrl('/');
  }
}
