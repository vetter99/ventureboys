import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ACTION_LABELS, CharterRules, FOUNDING_TITLES, describeFoundingValue, STAGE_LABELS, TIER_LABELS, VoteChoice, describeEffect, describeFraction, formatShares, tally,
} from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES, safeUrl, statusTone, TERMS } from '../../core/format';

const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

@Component({
  selector: 'app-proposal-detail',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    @if (proposal(); as p) {
      <div class="page">
        <div class="page-head">
          <div class="stack tight">
            <a routerLink="/records/decisions" class="small">← Decisions</a>
            <h1><span class="faint mono" style="font-weight:500" [title]="terms.proposalNumber">{{ p.number | pnum }}</span> · {{ p.title }}</h1>
            <div class="row small">
              <span [class]="'chip ' + tone()">{{ statusText() }}</span>
              <span class="chip">{{ actionLabels[p.action.kind] }}</span>
              <span class="chip" [class.warn]="p.category === 'constitutional'">{{ p.category === 'constitutional' ? 'Charter change' : 'Ordinary' }} <app-tip [label]="p.category === 'constitutional' ? 'charter change' : 'ordinary'" [text]="p.category === 'constitutional' ? terms.constitutional : terms.ordinary" /></span>
              @if (p.source === 'agent_manual') { <span class="chip accent">AI draft (pasted in)</span> }
              @if (p.source === 'agent') { <span class="chip accent">Drafted by {{ p.workerId ? store.workerName(p.workerId) : 'the workers' }}</span> }
              <span class="faint">@if (p.source !== 'agent') { by {{ store.memberName(p.authorId) }} · }{{ p.createdAt | ago: store.now() }}</span>
            </div>
          </div>
        </div>

        <div class="grid main-side">
          <div class="stack" style="gap:1rem">
            <section class="card">
              <p style="font-size:1.02rem">{{ p.summary }}</p>
              @if (p.requestedCredits) { <p class="row" style="margin-top:.75rem"><span class="chip accent">{{ p.requestedCredits | cr }} requested</span><span class="faint small">virtual credits, from the treasury</span></p> }
            </section>

            <section class="card" aria-labelledby="effect">
              <div class="card-head"><h2 id="effect">{{ p.status === 'APPROVED' ? 'What it did' : p.status === 'DRAFT' || p.status === 'OPEN' ? 'If approved' : 'What it would have done' }}</h2></div>
              <div class="grid cols-2">
                <div><h3 class="small muted" style="margin-bottom:.4rem">This will</h3><ul class="plain">@for (d of effect().does; track d) { <li>✓ {{ d }}</li> }</ul></div>
                <div><h3 class="small muted" style="margin-bottom:.4rem">This will not</h3><ul class="plain">@for (d of effect().doesNot; track d) { <li class="muted">✕ {{ d }}</li> }</ul></div>
              </div>
            </section>

            <section class="card" aria-labelledby="details">
              <div class="card-head"><h2 id="details">Details</h2></div>
              <dl class="facts">
                @switch (p.action.kind) {
                  @case ('CREATE_VENTURE') {
                    <dt>Venture</dt><dd>{{ p.action.venture.name }}</dd>
                    <dt>Customer</dt><dd>{{ p.action.venture.customer }}</dd>
                    <dt>Problem</dt><dd>{{ p.action.venture.problem }}</dd>
                    <dt>Hypothesis</dt><dd>{{ p.action.venture.hypothesis }}</dd>
                    @if (p.action.venture.founderFit) { <dt>Founder fit</dt><dd>{{ p.action.venture.founderFit }}</dd> }
                    @if (p.action.venture.validationPlan) { <dt>Validation plan</dt><dd>{{ p.action.venture.validationPlan }}</dd> }
                    @if (p.action.venture.successCriteria) { <dt>Venture success</dt><dd>{{ p.action.venture.successCriteria }}</dd> }
                    @if (p.action.venture.stopCriteria) { <dt>Venture stop</dt><dd>{{ p.action.venture.stopCriteria }}</dd> }
                    <dt>Budget</dt><dd>{{ p.action.budget | cr }}</dd>
                  }
                  @case ('AUTHORIZE_BUDGET') {
                    <dt>For</dt><dd>{{ p.action.scope === 'venture' ? 'Active venture' : 'Operations' }}</dd>
                    <dt>Amount</dt><dd>{{ p.action.amount | cr }}</dd>
                    <dt>Allowed use</dt><dd>{{ p.action.allowedUse }}</dd>
                    <dt>Expiry</dt><dd>{{ p.action.expiresInDays ? p.action.expiresInDays + ' days after approval' : 'None' }}</dd>
                  }
                  @case ('CHANGE_VENTURE_STAGE') {
                    <dt>Venture</dt><dd>{{ store.ventureName(p.action.ventureId) }}</dd>
                    <dt>Move to</dt><dd>{{ stageLabels[p.action.toStage] }}</dd>
                    @if (p.action.pivotHypothesis) { <dt>New hypothesis</dt><dd>{{ p.action.pivotHypothesis }}</dd> }
                  }
                  @case ('REWARD_EXCEPTION') {
                    <dt>Task</dt><dd>{{ p.action.task.title }}</dd>
                    <dt>Instructions</dt><dd>{{ p.action.task.instructions }}</dd>
                    <dt>Evidence</dt><dd>{{ p.action.task.evidenceRequirements }}</dd>
                    <dt>Reward</dt><dd>{{ p.action.rewardTenths | sh }} ({{ tierLabels.exceptional }})</dd>
                  }
                  @case ('FOUNDING_DECISION') {
                    <dt>Decision</dt><dd>{{ foundingTitles[p.action.value.key] }}</dd>
                    <dt>Proposed</dt><dd><strong>{{ describeFounding(p.action.value) }}</strong></dd>
                  }
                  @case ('AMEND_CHARTER') {
                    @for (c of charterDiff(); track c.label) { <dt>{{ c.label }}</dt><dd>{{ c.from }} → <strong>{{ c.to }}</strong></dd> }
                  }
                }
                @if (p.rationale) { <dt>Evidence for</dt><dd>{{ p.rationale }}</dd> }
                @if (p.risks) { <dt>Evidence against</dt><dd>{{ p.risks }}</dd> }
                @if (p.successCriteria) { <dt>Success criteria</dt><dd>{{ p.successCriteria }}</dd> }
                @if (p.stopCriteria) { <dt>Stop / pivot</dt><dd>{{ p.stopCriteria }}</dd> }
              </dl>
              @if (p.citations.length) {
                <h3 class="small muted" style="margin:1rem 0 .4rem">Citations</h3>
                <ul class="plain small">
                  @for (c of p.citations; track $index) {
                    <li>@if (link(c); as url) { <a [href]="url" target="_blank" rel="noopener noreferrer">{{ c }}</a> } @else { {{ c }} }</li>
                  }
                </ul>
              } @else {
                <p class="notice" style="margin-top:1rem">No citations. Treat factual claims in this decision as assumptions.</p>
              }
              @if (p.selfReviewNotes) { <p class="notice info small" style="margin-top:.8rem"><span>Workers' self-review:</span><span>{{ p.selfReviewNotes }}</span></p> }
            </section>

            <section class="card" aria-labelledby="discussion">
              <div class="card-head"><h2 id="discussion">Discussion</h2></div>
              <ul class="list small">
                @for (c of comments(); track c.id) {
                  <li><strong>{{ store.memberName(c.memberId) }}</strong> <span class="faint">{{ c.createdAt | ago: store.now() }}</span><p class="pre">{{ c.body }}</p></li>
                } @empty { <li class="muted">No comments yet.</li> }
              </ul>
              @if (p.status !== 'DISMISSED') {
                <div class="row" style="margin-top:.75rem; align-items:flex-end">
                  <label class="field grow"><span class="sr-only">Comment</span><textarea [(ngModel)]="commentText" name="comment" rows="2" placeholder="Add a note to the record"></textarea></label>
                  <button (click)="addComment()" [disabled]="!commentText.trim() || store.busy()">Comment</button>
                </div>
              }
            </section>

            <section class="card" aria-labelledby="hist">
              <div class="card-head"><h2 id="hist">History</h2></div>
              <ul class="list small">
                @for (e of history(); track e.id) {
                  <li class="row between"><span>{{ e.summary }}</span><span class="faint nowrap">{{ e.at | ago: store.now() }}</span></li>
                }
              </ul>
            </section>
          </div>

          <aside class="stack" style="gap:1rem">
            @if (p.status === 'DRAFT') {
              <section class="card accent" aria-labelledby="draft">
                <div class="card-head"><h2 id="draft">Draft</h2></div>
                <p class="muted small">{{ p.source !== 'human' ? 'A drafted decision needs a human sponsor before anyone can vote on it. Sponsoring is not a vote.' : 'Open this decision when it is ready for a vote.' }}</p>
                <label class="field" style="margin-top:.8rem"><span class="small">Voting deadline (hours) <span class="field-hint">blank = no deadline</span></span>
                  <input type="number" [(ngModel)]="openDeadline" name="odl" min="1" max="720" /></label>
                <div class="stack tight" style="margin-top:.8rem">
                  <button class="primary" (click)="sponsor()" [disabled]="store.busy()">{{ p.source !== 'human' ? 'Sponsor & open vote' : 'Open vote' }}</button>
                  @if (p.source !== 'human') {
                    <button (click)="dismiss()" [disabled]="store.busy()">Dismiss draft</button>
                  } @else {
                    <button class="danger" (click)="cancel()" [disabled]="store.busy()">Cancel draft</button>
                  }
                </div>
              </section>
            }

            @if (p.snapshot; as snap) {
              <section class="card" aria-labelledby="vote">
                <div class="card-head"><h2 id="vote">Weighted vote</h2>
                  @if (p.status === 'OPEN') { <span class="small faint">{{ p.deadline ? 'ends ' + (p.deadline | ago: store.now()) : 'no deadline' }}</span> }
                </div>

                <div class="row between small"><span><strong class="approve-t">{{ t().approve | sh: false }}</strong> approve</span><span><strong class="reject-t">{{ t().reject | sh: false }}</strong> reject</span></div>
                <div class="bar-wrap" style="margin:.4rem 0 .25rem">
                  <div class="bar" role="img" [attr.aria-label]="barLabel()">
                    <span class="approve" [style.width.%]="pctOf(t().approve)"></span>
                    <span class="reject" [style.width.%]="pctOf(t().reject)"></span>
                    <span class="abstain" [style.width.%]="pctOf(t().abstain)"></span>
                  </div>
                  <span class="bar-marker" [style.left.%]="thresholdPct()" title="Approval threshold"></span>
                </div>
                <p class="faint small">Out of <strong>all eligible share weight</strong> ({{ snap.eligibleUnits | sh }}) <app-tip label="eligible weight" [text]="terms.eligible" />. The marker shows the approval threshold.</p>

                <dl class="facts small" style="margin-top:.8rem">
                  <dt>Approval <app-tip label="approval threshold" [text]="terms.threshold" /></dt><dd>{{ pctOf(t().approve).toFixed(1) }}% · needs {{ thresholdText() }} <span [class]="t().thresholdMet ? 'approve-t' : 'faint'">{{ t().thresholdMet ? '✓' : '' }}</span></dd>
                  <dt>Quorum <app-tip label="quorum" [text]="terms.quorum" /></dt><dd>{{ pctOf(t().participated).toFixed(1) }}% voted · needs {{ snap.quorum.num }}/{{ snap.quorum.den }} <span [class]="t().quorumMet ? 'approve-t' : 'faint'">{{ t().quorumMet ? '✓' : '' }}</span></dd>
                  <dt>Your weight</dt><dd>{{ myWeight() | sh }} ({{ pctOf(myWeight()).toFixed(1) }}%)</dd>
                  <dt>Voters</dt><dd>{{ t().votersCount }} of {{ t().eligibleCount }}</dd>
                  <dt>Rules <app-tip label="charter" [text]="terms.charter" /></dt><dd>Charter v{{ snap.rulesVersion }}, frozen when the vote opened</dd>
                </dl>

                @if (myVote(); as mv) {
                  <p class="notice" style="margin-top:.8rem">You voted <strong>&nbsp;{{ mv.choice }}&nbsp;</strong>{{ mv.revisedAt ? '(revised)' : '' }}{{ mv.feedback ? ': “' + mv.feedback + '”' : '' }}</p>
                }

                @if (p.status === 'OPEN') {
                  @if (pending(); as choice) {
                    <div class="notice warn stack tight" style="margin-top:.8rem" role="alertdialog" aria-label="Confirm vote">
                      <strong>Confirm {{ choice }}</strong>
                      @if (choice === 'approve' && p.requestedCredits) { <span>Approving reserves <strong>{{ p.requestedCredits | cr }}</strong> from the treasury.</span> }
                      @if (willResolve()) { <span>Your vote settles this immediately. It can't be changed afterwards.</span> }
                      <div class="row" style="margin-top:.4rem"><button class="primary small" (click)="confirmVote()" [disabled]="store.busy()">Confirm</button><button class="ghost small" (click)="pending.set(null)">Back</button></div>
                    </div>
                  } @else {
                    <label class="field" style="margin-top:.8rem"><span class="small">Feedback <span class="field-hint">{{ p.source === 'agent' ? 'if you reject, the workers redraft using this' : 'optional' }}</span></span>
                      <textarea [(ngModel)]="feedback" name="feedback" rows="2"></textarea></label>
                    <div class="votes" style="margin-top:.6rem">
                      <button class="good" (click)="pending.set('approve')">✓ Approve</button>
                      <button class="danger" (click)="pending.set('reject')">✕ Reject</button>
                      <button (click)="pending.set('abstain')">– Abstain</button>
                    </div>
                  }
                  <button class="ghost small" style="margin-top:.6rem" (click)="cancel()">Cancel decision…</button>
                } @else {
                  <div class="notice" style="margin-top:.8rem" [class.info]="p.status === 'APPROVED'">
                    <span><strong>{{ p.status }}</strong> {{ p.resolvedAt | ago: store.now() }}. Voting is closed.</span>
                  </div>
                }
              </section>
            }

            @if (p.status === 'APPROVED') {
              <section class="card" [class.warn]="p.executionStatus === 'FAILED'" aria-labelledby="exec">
                <div class="card-head"><h2 id="exec">Execution</h2><span class="chip" [class.good]="p.executionStatus === 'COMPLETED'" [class.bad]="p.executionStatus === 'FAILED'">{{ p.executionStatus }}</span></div>
                @if (p.executionStatus === 'FAILED') {
                  <p>The vote passed, but the action couldn't run: {{ executionMessage() }}</p>
                  <p class="muted small" style="margin-top:.4rem">The approval stays on record. Nothing was reserved or changed. Create a new decision once the problem is fixed.</p>
                } @else {
                  <p class="muted small">The approved action ran once.</p>
                  @if (p.action.kind === 'CREATE_VENTURE' || p.action.kind === 'CHANGE_VENTURE_STAGE') { <a routerLink="/records/venture" class="small">Open venture →</a> }
                  @if (p.action.kind === 'FOUNDING_DECISION') { <a [routerLink]="store.foundingComplete() ? '/records/venture' : '/founding'" class="small">{{ store.foundingComplete() ? 'Founding complete. Workers are starting →' : 'Next founding decision →' }}</a> }
                  @if (p.action.kind === 'REWARD_EXCEPTION') { <a routerLink="/tasks" class="small">Open human tasks →</a> }
                  @if (p.action.kind === 'AUTHORIZE_BUDGET') { <a routerLink="/records/shares" class="small">Open finances →</a> }
                }
              </section>
            }

            @if (p.resolutionNote) { <section class="card"><h3>Cancellation reason</h3><p class="muted pre" style="margin-top:.4rem">{{ p.resolutionNote }}</p></section> }

            @if (cancelling()) {
              <section class="card warn" role="dialog" aria-labelledby="cancelt">
                <h3 id="cancelt">Cancel {{ p.number | pnum }}?</h3>
                <label class="field" style="margin-top:.6rem"><span class="small">Reason {{ p.status === 'OPEN' ? '(required)' : '(optional)' }}</span><textarea [(ngModel)]="cancelReason" name="creason" rows="2"></textarea></label>
                <div class="row" style="margin-top:.6rem"><button class="danger solid small" (click)="confirmCancel()" [disabled]="store.busy()">Cancel decision</button><button class="ghost small" (click)="cancelling.set(false)">Keep it</button></div>
              </section>
            }
          </aside>
        </div>
      </div>
    } @else {
      <div class="page"><div class="empty"><h3>Decision not found</h3><a routerLink="/records/decisions">Back to decisions</a></div></div>
    }
  `,
  styles: `
    ul.plain { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .35rem; }
    .approve-t { color: var(--good); }
    .reject-t { color: var(--bad); }
    .votes { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: .5rem; }
  `,
})
export class ProposalDetailPage {
  protected terms = TERMS;
  protected store = inject(Store);
  readonly id = input.required<string>();

  protected actionLabels = ACTION_LABELS;
  protected stageLabels = STAGE_LABELS;
  protected tierLabels = TIER_LABELS;
  protected link = safeUrl;
  protected foundingTitles = FOUNDING_TITLES;
  protected describeFounding = describeFoundingValue;

  protected feedback = '';
  protected commentText = '';
  protected cancelReason = '';
  protected openDeadline: number | null = this.store.charter()?.rules.defaultDeadlineHours ?? null;
  protected pending = signal<VoteChoice | null>(null);
  protected cancelling = signal(false);

  protected proposal = computed(() => this.store.state().proposals.find(p => p.id === this.id()) ?? null);
  protected t = computed(() => tally(this.proposal()!, this.store.state().votes));
  protected comments = computed(() => this.store.state().comments.filter(c => c.proposalId === this.id()));
  protected history = computed(() => this.store.state().audit.filter(e => e.subjectId === this.id()).reverse());
  protected myVote = computed(() => this.store.state().votes.find(v => v.proposalId === this.id() && v.memberId === this.store.founder()?.id) ?? null);
  protected myWeight = computed(() => this.proposal()?.snapshot?.weights.find(w => w.memberId === this.store.founder()?.id)?.units ?? 0);
  protected effect = computed(() => describeEffect(this.proposal()!.action, id => this.store.ventureName(id)));
  protected thresholdText = computed(() => describeFraction(this.proposal()!.snapshot!.threshold));
  protected thresholdPct = computed(() => { const th = this.proposal()!.snapshot!.threshold; return (th.num / th.den) * 100; });
  protected tone = computed(() => { const p = this.proposal()!; return p.status === 'APPROVED' && p.executionStatus === 'FAILED' ? 'warn' : statusTone(p.status); });
  protected statusText = computed(() => { const p = this.proposal()!; return p.status === 'APPROVED' && p.executionStatus === 'FAILED' ? 'Approved · execution failed' : p.status.charAt(0) + p.status.slice(1).toLowerCase(); });
  protected executionMessage = computed(() => (this.proposal()?.executionError ?? '').replace(/^[a-z_]+:\s*/, ''));
  protected barLabel = computed(() => `${this.pctOf(this.t().approve).toFixed(1)}% approve, ${this.pctOf(this.t().reject).toFixed(1)}% reject, ${this.pctOf(this.t().abstain).toFixed(1)}% abstain of eligible weight`);
  /** In solo, any vote resolves immediately (approval passes; reject/abstain means everyone has voted). */
  protected willResolve = computed(() => (this.proposal()?.snapshot?.weights.length ?? 0) === 1);

  protected charterDiff = computed(() => {
    const p = this.proposal();
    if (p?.action.kind !== 'AMEND_CHARTER') return [];
    const base = p.snapshot ? this.store.state().charters.find(c => c.version === p.snapshot!.rulesVersion)?.rules : this.store.charter()!.rules;
    const ch = p.action.changes;
    const out: { label: string; from: string; to: string }[] = [];
    const add = <K extends keyof CharterRules>(k: K, label: string, fmt: (v: CharterRules[K]) => string) => {
      if (ch[k] !== undefined && base) out.push({ label, from: fmt(base[k]), to: fmt(ch[k] as CharterRules[K]) });
    };
    add('ordinaryThreshold', 'Ordinary threshold', describeFraction);
    add('constitutionalThreshold', 'Constitutional threshold', describeFraction);
    add('quorum', 'Quorum', q => `${q.num}/${q.den}`);
    add('defaultDeadlineHours', 'Default deadline', h => (h === null ? 'none' : `${h} h`));
    add('rewardTiersTenths', 'Reward tiers (shares)', r => `${formatShares(r.small)} / ${formatShares(r.medium)} / ${formatShares(r.large)} / ${formatShares(r.exceptional)}`);
    add('rewardReserveCapTenths', 'Reward reserve', u => `${formatShares(u)} shares`);
    add('creditPrices', 'Credit prices (model / page / search)', c => `${c.modelCall} / ${c.pageRead} / ${c.webSearch}`);
    add('runCaps', 'Run caps (tools / model / min)', c => `${c.toolCalls} / ${c.modelCalls} / ${c.minutes}`);
    add('dailySearchCap', 'Daily search cap', n => String(n));
    return out;
  });

  protected pctOf(units: number) {
    return pct(units, this.proposal()?.snapshot?.eligibleUnits ?? 0);
  }

  protected async sponsor() {
    const dl = this.openDeadline === null || (this.openDeadline as unknown) === '' ? null : Number(this.openDeadline);
    await this.store.dispatch({ type: 'SponsorAndOpen', proposalId: this.id(), deadlineHours: dl }, 'Vote opened.');
  }

  protected async dismiss() {
    await this.store.dispatch({ type: 'DismissDraft', proposalId: this.id() }, 'Draft dismissed.');
  }

  protected cancel() {
    this.cancelling.set(true);
  }

  protected async confirmCancel() {
    if (await this.store.dispatch({ type: 'CancelProposal', proposalId: this.id(), reason: this.cancelReason }, 'Decision cancelled.')) this.cancelling.set(false);
  }

  protected async confirmVote() {
    const choice = this.pending();
    if (!choice) return;
    const ok = await this.store.dispatch({ type: 'CastVote', proposalId: this.id(), choice, feedback: this.feedback || null });
    if (ok) {
      this.pending.set(null);
      this.feedback = '';
    }
  }

  protected async addComment() {
    if (await this.store.dispatch({ type: 'CommentOnProposal', proposalId: this.id(), body: this.commentText })) this.commentText = '';
  }
}
