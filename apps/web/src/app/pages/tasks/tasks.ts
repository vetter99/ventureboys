import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FounderProfile, HumanTask } from '@cw/domain';
import { FOUNDER_DEFAULTS } from '../../core/founder-defaults';
import { Store } from '../../core/store';
import { SHARED_PIPES, TERMS } from '../../core/format';

type TaskTab = 'open' | 'progress' | 'done';

@Component({
  selector: 'app-tasks',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:900px">
      <div class="page-head">
        <div>
          <h1>Human tasks</h1>
          <p class="sub">Real-world work only a person can do, and questions that need your judgment.</p>
        </div>
      </div>

      <div class="tabs" role="tablist" aria-label="Sections">
        <button role="tab" [attr.aria-selected]="view() === 'tasks'" (click)="view.set('tasks')">Tasks <span class="faint">{{ grouped().open.length + grouped().progress.length }}</span></button>
        <button role="tab" [attr.aria-selected]="view() === 'questions'" (click)="view.set('questions')">Questions <span class="faint">{{ openQuestions().length }}</span></button>
      </div>

      @if (view() === 'tasks') {
        <section class="stack" style="gap:1rem" aria-label="Human tasks">
          <div class="row between">
            <span class="muted small">Reward reserve: <strong>{{ store.reserveLeft() | sh }}</strong> left</span> <app-tip label="reward reserve" [text]="terms.rewardReserve" />
            <button class="primary small" (click)="creating.set(!creating())">{{ creating() ? 'Close' : 'New human task' }}</button>
          </div>

          @if (creating()) {
            <div class="card stack">
              <p class="muted small">Usually the workers ask for these. You can add your own too.</p>
              <label class="field"><span>Title</span><input type="text" [(ngModel)]="nt.title" name="nttitle" maxlength="140" placeholder="e.g. Interview 3 freelance designers about invoicing" /></label>
              <label class="field"><span>Instructions</span><textarea [(ngModel)]="nt.instructions" name="ntinst" rows="3"></textarea></label>
              <label class="field"><span>Evidence required</span><textarea [(ngModel)]="nt.evidence" name="ntev" rows="2" placeholder="e.g. A summary of each conversation: their current process, the pain, what they'd pay"></textarea></label>
              <p class="notice info small"><span>ℹ</span><span>Tasks you create for yourself <strong>&nbsp;don't pay shares</strong>. Rewards come from tasks the workers request, or from a <a routerLink="/records/decisions/new" [queryParams]="{ kind: 'REWARD_EXCEPTION' }">Rewarded task decision</a> the owners approve.</span></p>
              <div class="row end"><button class="primary" (click)="publish()" [disabled]="store.busy()">Publish human task</button></div>
            </div>
          }

          <div class="row" role="tablist" aria-label="Task status">
            @for (t of tabs; track t.key) {
              <button role="tab" class="small" [class.primary]="tab() === t.key" [attr.aria-selected]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }} {{ grouped()[t.key].length }}</button>
            }
          </div>

          @for (t of grouped()[tab()]; track t.id) {
            <article class="card stack" [attr.aria-labelledby]="'t-' + t.id">
              <div class="row between">
                <h3 [id]="'t-' + t.id">{{ t.title }}</h3>
                <div class="row small"><span class="chip" [class.accent]="t.rewardUnits > 0">{{ t.rewardUnits ? (t.rewardUnits | sh) : 'No reward' }}</span><span class="chip" [class.good]="t.state === 'verified'" [class.bad]="t.state === 'rejected'" [class.info]="t.state === 'submitted'">{{ stateText(t) }}</span>@if (t.workerId) { <span class="faint">Requested by {{ store.workerName(t.workerId) }}</span> }</div>
              </div>
              <dl class="facts small">
                <dt>Instructions</dt><dd>{{ t.instructions }}</dd>
                <dt>Evidence required</dt><dd>{{ t.evidenceRequirements }}</dd>
                @if (t.ventureId) { <dt>Venture</dt><dd>{{ store.ventureName(t.ventureId) }}</dd> }
                @if (t.evidence) { <dt>Evidence</dt><dd>{{ t.evidence }}</dd> }
                @if (t.revisionNote) { <dt>{{ t.state === 'rejected' ? 'Rejection reason' : 'Revision note' }}</dt><dd>{{ t.revisionNote }}</dd> }
                @if (t.state === 'verified') { <dt>Verified</dt><dd>{{ t.verifiedAt | ago: store.now() }}{{ t.selfVerified ? ' · self-verified (recorded in the audit log)' : '' }}</dd> }
              </dl>

              @switch (t.state) {
                @case ('open') {
                  <div class="row"><button class="primary small" (click)="claim(t)">Claim</button>
                    <button class="ghost small" (click)="cancelTask(t)">Cancel task</button></div>
                }
                @case ('claimed') {
                  @if (t.special === 'founder_profile') {
                    <div class="notice warn small"><span>⚠</span><span>The workers' <strong>web searches and page visits leave this computer</strong>. Don't include secrets, bank details or other people's personal information.</span></div>
                    <div class="form-grid">
                      @for (f of profileFields; track f.key) {
                        <label class="field" [class.full]="f.full"><span>{{ f.label }} <span class="field-hint">{{ f.hint }}</span></span>
                          <textarea [(ngModel)]="profileDraft[f.key]" [name]="'pf-' + f.key" rows="3" maxlength="2000"></textarea></label>
                      }
                    </div>
                    <div class="row"><button class="primary small" (click)="submitProfile(t)" [disabled]="store.busy()">Submit profile</button></div>
                  } @else {
                  <label class="field"><span class="small">Your evidence <span class="field-hint">Summarize what you learned. Don't paste interviewees' names, contact details or other personal data.</span></span>
                    <textarea [(ngModel)]="evidence[t.id]" [name]="'ev' + t.id" rows="4"></textarea></label>
                  <div class="row"><button class="primary small" (click)="submit(t)" [disabled]="store.busy()">Submit evidence</button>
                    <button class="ghost small" (click)="cancelTask(t)">Cancel task</button></div>
                  }
                }
                @case ('submitted') {
                  @if (cannotSelfVerify(t)) {
                    <p class="notice small">Waiting for another owner to verify your evidence. Nobody verifies their own work once there's more than one owner.</p>
                  } @else {
                  @if (t.assigneeId === store.founder()?.id) { <p class="notice small">Solo mode: you're verifying your own work. That's recorded as <strong>&nbsp;self-verified</strong>. Once friends join, someone else has to verify it.</p> }
                  <label class="field"><span class="small">Note <span class="field-hint">required to send back or reject</span></span><textarea [(ngModel)]="notes[t.id]" [name]="'note' + t.id" rows="2"></textarea></label>
                  <div class="row"><button class="good small" (click)="verify(t)">{{ t.rewardUnits ? 'Verify & issue ' + (t.rewardUnits | sh) : 'Verify' }}</button>
                    <button class="small" (click)="revise(t)">Request revision</button>
                    @if (t.special !== 'founder_profile') { <button class="danger small" (click)="reject(t)">Reject</button> }</div>
                  }
                }
              }
            </article>
          } @empty {
            <div class="card"><div class="empty"><h3>{{ tab() === 'open' ? 'No open human tasks' : tab() === 'progress' ? 'Nothing in progress' : 'Nothing finished yet' }}</h3>
              @if (tab() === 'open') { <p>Nothing to grab. Your team only asks for things a person must do, like creating an account or giving a login.</p> }</div></div>
          }
        </section>
      } @else {
        <section class="stack" style="gap:1rem" aria-label="Questions">
          <div class="row end"><button class="small" (click)="asking.set(!asking())">{{ asking() ? 'Close' : 'Add question' }}</button></div>
          @if (asking()) {
            <div class="card stack">
              <p class="muted small">A question you want answered on the record.</p>
              <label class="field"><span>Question</span><textarea [(ngModel)]="nq.prompt" name="nqp" rows="2"></textarea></label>
              <label class="field"><span>Options <span class="field-hint">one per line; leave blank for a free-text answer</span></span><textarea [(ngModel)]="nq.options" name="nqo" rows="3"></textarea></label>
              <div class="row end"><button class="primary small" (click)="ask()" [disabled]="store.busy()">Add question</button></div>
            </div>
          }
          @for (q of openQuestions(); track q.id) {
            <article class="card stack">
              <p><strong>{{ q.prompt }}</strong></p>
              @if (q.options.length) {
                <div class="stack tight">
                  @for (o of q.options; track o) { <button class="small" style="justify-content:flex-start" (click)="answer(q.id, o)">{{ o }}</button> }
                </div>
              }
              <label class="field"><span class="small">{{ q.options.length ? 'Or answer in your own words' : 'Your answer' }}</span><textarea [(ngModel)]="answers[q.id]" [name]="'ans' + q.id" rows="2"></textarea></label>
              <div class="row"><button class="primary small" (click)="answer(q.id, answers[q.id] ?? '')" [disabled]="store.busy()">Answer</button>
                <button class="ghost small" (click)="dismissQuestion(q.id)">Dismiss</button></div>
            </article>
          } @empty { <div class="card"><p class="muted small">No questions waiting.</p></div> }

          @if (answered().length) {
            <div class="card">
              <h3 class="small muted" style="margin-bottom:.5rem">Answered</h3>
              <ul class="list small">
                @for (q of answered(); track q.id) { <li><p>{{ q.prompt }}</p><p class="muted">→ {{ q.state === 'dismissed' ? '(dismissed)' : q.answer }}</p></li> }
              </ul>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class TasksPage implements OnInit {
  protected terms = TERMS;
  protected store = inject(Store);
  /** D46: with more than one owner, nobody verifies their own task (the profile is exempt). */
  protected cannotSelfVerify = (t: HumanTask) => this.store.state().members.length > 1 && t.assigneeId === this.store.founder()?.id && t.special !== 'founder_profile';
  protected tabs: { key: TaskTab; label: string }[] = [
    { key: 'open', label: 'Open' }, { key: 'progress', label: 'In progress' }, { key: 'done', label: 'Done' },
  ];
  readonly tabParam = input<string | undefined>(undefined, { alias: 'tab' });
  protected tab = signal<TaskTab>('open');
  readonly viewParam = input<string | undefined>(undefined, { alias: 'view' });
  protected view = signal<'tasks' | 'questions'>('tasks');

  ngOnInit() {
    if (this.viewParam() === 'questions') this.view.set('questions');
    const p = this.tabParam();
    if (p === 'open' || p === 'progress' || p === 'done') this.tab.set(p);
    else if (!this.grouped().open.length && this.grouped().progress.length) this.tab.set('progress');
  }
  protected creating = signal(false);
  protected asking = signal(false);

  protected nt = { title: '', instructions: '', evidence: '' };
  protected nq = { prompt: '', options: '' };
  protected evidence: Record<string, string> = {};
  protected notes: Record<string, string> = {};
  protected answers: Record<string, string> = {};

  protected profileDraft: FounderProfile = this.initialProfile();
  protected profileFields: { key: keyof FounderProfile; label: string; hint: string; full?: boolean }[] = [
    { key: 'skills', label: 'Skills', hint: 'What can you do well?' },
    { key: 'experience', label: 'Domain experience', hint: 'Industries, jobs, communities' },
    { key: 'problems', label: 'Problems you have run into', hint: 'Recurring pains you have seen firsthand. This matters most.', full: true },
    { key: 'customerAccess', label: 'Customer access', hint: 'People you could talk to this week' },
    { key: 'assets', label: 'Assets and resources', hint: 'Tools, audience, time, money' },
    { key: 'interests', label: 'Interests', hint: 'What you would enjoy working on' },
    { key: 'inspiration', label: 'Ideas you wish you had thought of', hint: 'Products you admire and why', full: true },
    { key: 'constraints', label: 'Constraints', hint: 'Time, budget, anything off-limits' },
  ];

  private initialProfile(): FounderProfile {
    const saved = this.store.state().profile;
    const out = { ...FOUNDER_DEFAULTS };
    if (saved) for (const k of Object.keys(out) as (keyof FounderProfile)[]) if (saved[k]) out[k] = saved[k];
    return out;
  }

  protected async submitProfile(t: HumanTask) {
    await this.store.dispatch({ type: 'SubmitProfileTask', taskId: t.id, profile: this.profileDraft }, 'Profile submitted. Verify it to earn the reward.');
  }

  protected grouped = computed(() => {
    const ts = [...this.store.state().humanTasks].reverse();
    return {
      open: ts.filter(t => t.state === 'open'),
      progress: ts.filter(t => t.state === 'claimed' || t.state === 'submitted'),
      done: ts.filter(t => t.state === 'verified' || t.state === 'rejected' || t.state === 'cancelled'),
    };
  });
  protected openQuestions = computed(() => this.store.state().questions.filter(q => q.state === 'open'));
  protected answered = computed(() => this.store.state().questions.filter(q => q.state !== 'open').reverse());

  protected stateText(t: HumanTask) {
    return { open: 'Open', claimed: 'Claimed', submitted: 'Evidence submitted', verified: 'Verified', rejected: 'Rejected', cancelled: 'Cancelled' }[t.state];
  }

  protected claim(t: HumanTask) { void this.store.dispatch({ type: 'ClaimHumanTask', taskId: t.id }, 'Task claimed.'); }
  protected cancelTask(t: HumanTask) { void this.store.dispatch({ type: 'CancelHumanTask', taskId: t.id }, 'Task cancelled; reward returned to the reserve.'); }
  protected verify(t: HumanTask) { void this.store.dispatch({ type: 'VerifyHumanTask', taskId: t.id }, t.rewardUnits ? `Verified. ${t.rewardUnits / 10} ${t.rewardUnits === 10 ? 'share' : 'shares'} issued.` : 'Verified.'); }
  protected async revise(t: HumanTask) {
    if (await this.store.dispatch({ type: 'RequestRevision', taskId: t.id, note: this.notes[t.id] ?? '' }, 'Sent back for revision.')) delete this.notes[t.id];
  }
  protected async reject(t: HumanTask) {
    if (await this.store.dispatch({ type: 'RejectHumanTask', taskId: t.id, note: this.notes[t.id] ?? '' }, 'Rejected; reward returned to the reserve.')) delete this.notes[t.id];
  }
  protected dismissQuestion(id: string) { void this.store.dispatch({ type: 'DismissQuestion', questionId: id }, 'Question dismissed.'); }

  protected async publish() {
    const ok = await this.store.dispatch({ type: 'PublishHumanTask', task: { title: this.nt.title, instructions: this.nt.instructions, evidenceRequirements: this.nt.evidence } }, 'Human task published.');
    if (ok) { this.nt = { title: '', instructions: '', evidence: '' }; this.creating.set(false); this.tab.set('open'); }
  }

  protected async submit(t: HumanTask) {
    if (await this.store.dispatch({ type: 'SubmitEvidence', taskId: t.id, evidence: this.evidence[t.id] ?? '' }, 'Evidence submitted. Review it to verify.')) delete this.evidence[t.id];
  }

  protected async ask() {
    const ok = await this.store.dispatch({ type: 'AskQuestion', prompt: this.nq.prompt, options: this.nq.options.split('\n') }, 'Question added.');
    if (ok) { this.nq = { prompt: '', options: '' }; this.asking.set(false); }
  }

  protected async answer(id: string, text: string) {
    if (await this.store.dispatch({ type: 'AnswerQuestion', questionId: id, answer: text }, 'Answer saved.')) delete this.answers[id];
  }
}
