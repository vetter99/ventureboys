import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FounderProfile, profileHasText } from '@cw/domain';
import { Store } from '../../core/store';
import { CriteriaPicker } from '../../core/criteria-picker';
import { SHARED_PIPES } from '../../core/format';
import { PROFILE_FIELDS, profileFormFrom } from '../../core/founder-defaults';
import { IdeaPool } from '../venture/idea-pool';
import { TeamPicker } from '../agent/team-picker';

interface JourneyStep { title: string; state: 'done' | 'current' | 'upcoming'; progress?: string }
type Stage = 'profile' | 'ideas' | 'vote' | 'team' | 'open';

/**
 * Getting started: one guided page for everything before the first venture: profile (with the idea
 * criteria), idea pool, idea vote and the team. D69: no founding decisions to vote on; the team starts
 * gathering ideas right after setup. The rest of the app stays locked until the team starts work.
 */
@Component({
  selector: 'app-founding',
  imports: [FormsModule, RouterLink, IdeaPool, TeamPicker, CriteriaPicker, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:860px">
      <header class="stack tight">
        <h1>{{ lastStopped() ? 'Pick your next venture' : 'Getting started' }}</h1>
        <p class="sub">{{ lastStopped() ? 'Your last venture was stopped, so you are back to choosing one. Your profile carries over; the rest of the app opens again once the next venture is chosen.' : 'A few steps to choose your first venture and its team. The rest of the app opens once they start work.' }}</p>
        @if (lastStopped(); as v) { <p class="notice small"><span>{{ v.name }} was stopped. Its history stays in the records. Your team lead can help: ask for ideas below. The Team page opens again once the next idea is voted in.</span></p> }
      </header>

      <section class="card journey" aria-label="Progress">
        <div class="row between">
          <h2 class="small muted">Your progress</h2>
          <span class="faint small">{{ stepsDone() }} of {{ journey().length }} done</span>
        </div>
        <ol class="timeline">
          @for (st of journey(); track st.title; let i = $index) {
            <li [class.done]="st.state === 'done'" [class.current]="st.state === 'current'" [class.viewing]="viewing() === i" [attr.aria-current]="viewing() === i ? 'step' : null">
              @if (canGo(i)) {
                <button type="button" class="go" (click)="goTo(i)" [title]="viewing() === i ? 'You are here' : 'Go back to ' + st.title.toLowerCase()">
                  <span class="dot" aria-hidden="true">{{ st.state === 'done' ? '✓' : i + 1 }}</span>
                  <span class="t">{{ st.title }}</span>
                  @if (st.progress) { <span class="p faint small">{{ st.progress }}</span> }
                </button>
              } @else {
                <span class="dot" aria-hidden="true">{{ st.state === 'done' ? '✓' : i + 1 }}</span>
                <span class="t">{{ st.title }}</span>
                @if (st.progress) { <span class="p faint small">{{ st.progress }}</span> }
              }
            </li>
          }
          <li class="finale" [class.done]="stage() === 'open'">
            <span class="dot" aria-hidden="true">★</span>
            <span class="t">Venture opens</span>
          </li>
        </ol>
      </section>

      @if (stage() === 'open') {
        <section class="card accent stack" aria-labelledby="opened">
          <h2 id="opened">Your venture is open: {{ store.activeVenture()?.name }}</h2>
          <p class="muted">The rest of the app is unlocked. Your team now works on the venture by itself, taking turns, and stops when something needs you: a vote, a question or a task. Big calls, like building, come to you as decisions to vote on, with the evidence for and against.</p>
          <div class="row"><a class="btn primary" routerLink="/">Go to Home</a><a class="btn" routerLink="/records/venture">See the venture</a></div>
        </section>
      } @else if (stage() === 'team') {
        <app-team-picker />
      } @else if (stage() === 'profile') {
        <section class="card stack" aria-labelledby="profile-h">
          <span class="eyebrow">{{ editingProfile() ? 'Your profile' : 'Step 1 · Founder profile' }}</span>
          <h2 id="profile-h">{{ editingProfile() ? 'Update your profile' : 'Tell the workers about yourself' }}</h2>
          <p class="muted">{{ editingProfile() ? 'Workers read this before every idea search. Be specific about what you use, play and know: that is where the best small tools come from.' : 'Their advice and ideas build on this. The problems you have run into matter most. You can change it any time in Settings.' }}</p>
          <div class="notice warn small"><span>⚠</span><span>The workers' <strong>web searches and page visits leave this computer</strong>. Don't include secrets, bank details or other people's personal information.</span></div>
          <div class="form-grid">
            @for (f of profileFields; track f.key) {
              <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                <textarea [(ngModel)]="profileDraft[f.key]" [name]="'pf-' + f.key" rows="3" maxlength="2000"></textarea></label>
            }
          </div>
          <app-criteria-picker [(criteria)]="profileDraft.ideaCriteria" />
          <div class="row end">
            @if (editingProfile()) { <button class="ghost" (click)="editingProfile.set(false)">Cancel</button> }
            <button class="primary" (click)="saveProfile()" [disabled]="store.busy()">{{ editingProfile() ? 'Save profile' : 'Save and continue' }}</button>
          </div>
        </section>
      } @else {
        <section class="stack tight">
          <span class="eyebrow">{{ stage() === 'vote' ? 'Step 3 · Vote on an idea' : 'Step 2 · Gather ideas' }}</span>
          <h2>{{ stage() === 'vote' ? 'Pick the idea to pursue' : (lastStopped() ? 'Bring ideas for your next vote' : 'Bring ideas for your first vote') }}</h2>
          <p class="muted">{{ stage() === 'vote' ? 'Approve every idea you would be happy with. The winner becomes your venture.' : 'Bring your own ideas: a worker researches each one and sends back a sharpened one-page version. You can also ask workers to brainstorm. When you like the list, open the idea vote.' }}</p>
        </section>
        @if (stage() === 'ideas') {
          <p class="faint small">Ideas not right? Your team builds on your profile and idea criteria. Click Set up and profile above to change them.</p>
        }
        <app-idea-pool />
      }

    </div>
  `,
  styles: `
    .track { list-style: none; margin: 0; padding: 0; display: flex; gap: .4rem; flex-wrap: wrap; }
    .track .step { border-radius: 999px; padding: .35rem .8rem .35rem .4rem; gap: .45rem; color: var(--text-2); background: var(--surface); }
    .track .step .n { display: inline-flex; width: 1.4rem; height: 1.4rem; border-radius: 50%; align-items: center; justify-content: center; background: var(--surface-2); font-size: .75rem; }
    .track .step.current { border-color: var(--accent); color: var(--text); }
    .track .step.current .n { background: var(--accent); color: var(--accent-ink); }
    .track .step.done .n { background: var(--good-soft); color: var(--good); }
    .journey { display: flex; flex-direction: column; gap: .9rem; }
    .timeline { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .timeline li { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; gap: .3rem; padding: 0 .25rem; }
    .timeline li::before { content: ''; position: absolute; top: .8rem; left: -50%; width: 100%; height: 2px; background: var(--border); z-index: 0; }
    .timeline li:first-child::before { display: none; }
    .timeline li.done::before, .timeline li.current::before { background: var(--good); }
    .timeline .dot { position: relative; z-index: 1; width: 1.6rem; height: 1.6rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: .75rem; background: var(--surface-2); color: var(--text-3); border: 2px solid var(--border); }
    .timeline li.done .dot { background: linear-gradient(var(--good-soft), var(--good-soft)), var(--surface); color: var(--good); border-color: var(--good); }
    .timeline li.current .dot { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-soft); }
    .timeline .t { font-size: .82rem; line-height: 1.25; color: var(--text-2); }
    .timeline li.current .t { color: var(--text); font-weight: 600; }
    .timeline li.finale .dot { color: var(--warn); }
    .timeline .go { all: unset; position: relative; z-index: 1; cursor: pointer; display: flex; flex-direction: inherit; align-items: center; gap: .3rem; padding: .2rem .35rem; border-radius: var(--radius, 8px); }
    .timeline .go:hover .t { color: var(--text); text-decoration: underline; text-underline-offset: 3px; }
    .timeline .go:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .timeline li.viewing .t { color: var(--text); font-weight: 600; }
    .timeline li.viewing.done .dot { box-shadow: 0 0 0 4px var(--good-soft); }
    .journey .now { padding: .6rem .8rem; border-radius: var(--radius-sm); background: var(--accent-soft); gap: .75rem; flex-wrap: wrap; }
    @media (max-width: 640px) {
      .timeline { grid-template-columns: 1fr; gap: .6rem; }
      .timeline li { flex-direction: row; text-align: left; gap: .6rem; padding: 0; }
      .timeline li::before { display: none; }
    }
  `,
})
export class FoundingPage {
  protected store = inject(Store);

  // ---- Getting started flow
  protected ventureChosen = computed(() => !!this.store.activeVenture());
  protected lastStopped = computed(() => this.store.pastVentures().at(-1) ?? null);
  private profileTask = computed(() => this.store.state().humanTasks.find(t => t.special === 'founder_profile' && t.state === 'claimed' && t.assigneeId === this.store.me()?.id) ?? null);
  // The profile counts once it has content, however its task ended up (it can also be edited in Settings).
  private profileDone = computed(() => !this.profileTask() && profileHasText(this.store.myProfile()));
  private openBallot = computed(() => (this.store.state().ideaBallots ?? []).find(b => b.status === 'OPEN') ?? null);
  protected soloOwner = computed(() => this.store.state().members.length <= 1);
  /** The owners chose to update their profile from the idea step. */
  protected editingProfile = signal(false);

  // D69 order: profile (in setup) → idea pool → idea vote → team → venture opens.
  protected stage = computed<Stage>(() => {
    if (!this.profileDone() || this.editingProfile()) return 'profile';
    if (!this.ventureChosen()) return this.openBallot() ? 'vote' : 'ideas';
    if (this.store.staffing()) return 'team';
    return 'open';
  });

  protected journey = computed<JourneyStep[]>(() => {
    const ideas = (this.store.state().ideas ?? []).filter(i => i.state === 'candidate').length;
    const venture = this.ventureChosen();
    const done = [this.profileDone(), venture || !!this.openBallot(), venture, venture && !this.store.staffing()];
    const firstOpen = done.indexOf(false);
    const state = (i: number): JourneyStep['state'] => (done[i] ? 'done' : i === firstOpen ? 'current' : 'upcoming');
    return [
      { title: 'Set up and profile', state: state(0) },
      { title: 'Gather ideas', state: state(1), progress: !venture && ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : undefined },
      { title: 'Vote on an idea', state: state(2) },
      { title: 'Build your team', state: state(3) },
    ];
  });
  /** Which timeline step the page is showing. */
  protected viewing = computed(() => ({ profile: 0, ideas: 1, vote: 2, team: 3, open: -1 } as Record<Stage, number>)[this.stage()]);
  /** Finished steps and the current one can be opened again from the timeline. */
  protected canGo(i: number) {
    const st = this.journey()[i]?.state;
    if (this.stage() === 'open' || !st || st === 'upcoming') return false;
    if (this.ventureChosen() && (i === 1 || i === 2)) return false;
    if (i >= 1) return this.profileDone();
    return true;
  }
  protected goTo(i: number) {
    if (i === 0) { if (!this.editingProfile()) this.editProfile(); return; }
    this.editingProfile.set(false);
  }
  protected stepsDone = computed(() => this.journey().filter(s => s.state === 'done').length);

  // ---- profile (step 1)
  protected profileDraft: FounderProfile = this.initialProfile();
  protected profileFields = PROFILE_FIELDS;
  private initialProfile(): FounderProfile { return profileFormFrom(this.store.myProfile()); }
  protected editProfile() {
    this.profileDraft = this.initialProfile();
    this.editingProfile.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  protected async saveProfile() {
    const t = this.profileTask();
    if (!t) {
      if (await this.store.dispatch({ type: 'UpdateProfile', profile: this.profileDraft }, 'Profile saved. New idea searches will use it.')) this.editingProfile.set(false);
      return;
    }
    const ok = await this.store.dispatch({ type: 'SubmitProfileTask', taskId: t.id, profile: this.profileDraft }, 'Profile saved. Your team is gathering ideas.');
    // Solo, there is no one else to review it; record it as self-verified.
    if (ok && this.soloOwner()) await this.store.dispatch({ type: 'VerifyHumanTask', taskId: t.id });
  }
}
