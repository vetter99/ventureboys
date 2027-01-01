import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  ACTION_HELP, ACTION_LABELS, ActionKind, CharterChanges, CharterRules, Fraction, ProposalAction, ProposalSource,
  STAGE_LABELS, STAGE_ORDER, VentureStage, describeFraction,
} from '@cw/domain';
import { Store } from '../../core/store';
import { founderFitFrom } from '../../core/founder-defaults';
import { SHARED_PIPES } from '../../core/format';

// D55: credits are off, so no budget proposals for now.
const KINDS: ActionKind[] = ['CHANGE_VENTURE_STAGE', 'REWARD_EXCEPTION', 'AMEND_CHARTER', 'RECORD_DECISION'];
const THRESHOLDS: Fraction[] = [
  { num: 1, den: 2, strict: true }, { num: 3, den: 5, strict: false }, { num: 2, den: 3, strict: false },
  { num: 3, den: 4, strict: false }, { num: 1, den: 1, strict: false },
];
const QUORUMS = [{ num: 1, den: 4 }, { num: 1, den: 3 }, { num: 1, den: 2 }, { num: 2, den: 3 }, { num: 3, den: 4 }];
const fkey = (f: { num: number; den: number; strict?: boolean }) => `${f.num}/${f.den}${f.strict ? 's' : ''}`;

@Component({
  selector: 'app-proposal-new',
  imports: [FormsModule, RouterLink, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:900px">
      <div class="page-head">
        <div>
          <a routerLink="/records/decisions" class="small">← Decisions</a>
          <h1 style="margin-top:.3rem">New decision</h1>
          <p class="sub">Say exactly what you want authorized. Approval executes this action and nothing else.</p>
        </div>
      </div>

      <fieldset>
        <legend>Who wrote this?</legend>
        <div class="grid cols-2">
          <label class="choice"><input type="radio" name="source" value="human" [(ngModel)]="source" />
            <div><strong>I wrote it</strong><div class="faint small">Your own decision. You can open it for a vote right away.</div></div></label>
          <label class="choice"><input type="radio" name="source" value="agent_manual" [(ngModel)]="source" />
            <div><strong>AI draft, pasted in</strong><div class="faint small">Paste a draft from any AI assistant. It's saved as a draft for you to review, sponsor or dismiss.</div></div></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Action</legend>
        <div class="stack">
          <label class="field"><span>What should approval do?</span>
            <select [ngModel]="kind()" (ngModelChange)="setKind($event)" name="kind">
              @for (k of kinds; track k) { <option [value]="k">{{ actionLabels[k] }}</option> }
            </select>
          </label>
          <p class="muted small">{{ actionHelp[kind()] }}</p>

          @switch (kind()) {
            @case ('CREATE_VENTURE') {
              @if (store.activeVenture(); as v) {
                <div class="notice warn">“{{ v.name }}” is still active. Only one venture can be active at a time, so this can't open until it's stopped or completed.</div>
              }
              <div class="form-grid">
                <label class="field"><span>Venture name</span><input type="text" [(ngModel)]="v.name" name="vname" maxlength="80" /></label>
                <label class="field"><span>Research budget (credits) <span class="field-hint">{{ store.credits().available | cr }} available</span></span>
                  <input type="number" [(ngModel)]="v.budget" name="vbudget" min="0" step="1" /></label>
                <label class="field full"><span>Target customer <span class="field-hint">Be specific: who exactly?</span></span><textarea [(ngModel)]="v.customer" name="vcustomer" rows="2"></textarea></label>
                <label class="field full"><span>Problem</span><textarea [(ngModel)]="v.problem" name="vproblem" rows="2"></textarea></label>
                <label class="field full"><span>Hypothesis <span class="field-hint">What you believe, stated so it can be proven wrong</span></span><textarea [(ngModel)]="v.hypothesis" name="vhyp" rows="2"></textarea></label>
                <label class="field full"><span>Founder fit <span class="field-hint">Why you (from your profile)</span></span><textarea [(ngModel)]="v.founderFit" name="vfit" rows="2"></textarea></label>
                <label class="field full"><span>Validation plan <span class="field-hint">Who, how, by when, measured how</span></span><textarea [(ngModel)]="v.validationPlan" name="vplan" rows="3"></textarea></label>
                <label class="field"><span>Venture success criteria</span><textarea [(ngModel)]="v.successCriteria" name="vsucc" rows="2"></textarea></label>
                <label class="field"><span>Venture stop criteria</span><textarea [(ngModel)]="v.stopCriteria" name="vstop" rows="2"></textarea></label>
              </div>
            }
            @case ('AUTHORIZE_BUDGET') {
              <div class="form-grid">
                <label class="field"><span>For</span>
                  <select [(ngModel)]="b.scope" name="bscope">
                    <option value="venture" [disabled]="!store.activeVenture()">Active venture{{ store.activeVenture() ? ': ' + store.activeVenture()!.name : ' (none)' }}</option>
                    <option value="operations">Operations</option>
                  </select></label>
                <label class="field"><span>Amount (credits) <span class="field-hint">{{ store.credits().available | cr }} available</span></span><input type="number" [(ngModel)]="b.amount" name="bamount" min="1" step="1" /></label>
                <label class="field full"><span>Allowed use</span><input type="text" [(ngModel)]="b.allowedUse" name="buse" maxlength="500" placeholder="e.g. Competitor research and interview prep" /></label>
                <label class="field"><span>Expires after (days)</span><input type="number" [(ngModel)]="b.expiresInDays" name="bexp" min="1" max="365" [disabled]="b.noExpiry" /></label>
                <label class="checkbox" style="align-self:end"><input type="checkbox" [(ngModel)]="b.noExpiry" name="bnoexp" /><span>No expiry</span></label>
              </div>
            }
            @case ('CHANGE_VENTURE_STAGE') {
              @if (ventures().length) {
                <div class="form-grid">
                  <label class="field"><span>Venture</span>
                    <select [(ngModel)]="st.ventureId" name="sventure">
                      @for (x of ventures(); track x.id) { <option [value]="x.id">{{ x.name }} ({{ stageLabels[x.stage] }})</option> }
                    </select></label>
                  <label class="field"><span>Move to</span>
                    <select [(ngModel)]="st.toStage" name="sstage">
                      @for (s of stages; track s) { <option [value]="s">{{ stageLabels[s] }}</option> }
                    </select></label>
                  <label class="checkbox full"><input type="checkbox" [(ngModel)]="st.pivot" name="spivot" /><span>This is a <strong>pivot</strong>: replace the hypothesis</span></label>
                  @if (st.pivot) {
                    <label class="field full"><span>New hypothesis</span><textarea [(ngModel)]="st.pivotHypothesis" name="spivoth" rows="2"></textarea></label>
                  }
                </div>
                <p class="faint small">Stopping or completing archives the venture, cancels its open human tasks.</p>
              } @else {
                <div class="notice">There is no active venture to change. <a routerLink="/records/venture">Choose one from the idea pool.</a></div>
              }
            }
            @case ('REWARD_EXCEPTION') {
              <div class="form-grid">
                <label class="field full"><span>Human task title</span><input type="text" [(ngModel)]="rx.title" name="rxtitle" maxlength="140" /></label>
                <label class="field full"><span>Instructions</span><textarea [(ngModel)]="rx.instructions" name="rxinst" rows="3"></textarea></label>
                <label class="field full"><span>Evidence required</span><textarea [(ngModel)]="rx.evidence" name="rxev" rows="2"></textarea></label>
                <label class="field"><span>Reward (shares) <span class="field-hint">{{ store.reserveLeft() | sh }} left in reserve</span></span><input type="number" [(ngModel)]="rx.rewardSh" name="rxsh" min="0.1" step="0.1" /></label>
              </div>
            }
            @case ('AMEND_CHARTER') {
              <p class="notice info">Charter change: needs {{ constitutionalText() }}. Only the fields you change are included.</p>
              <div class="form-grid">
                <label class="field"><span>Ordinary threshold</span>
                  <select [(ngModel)]="ch.ordinary" name="cord">@for (t of thresholds; track key(t)) { <option [value]="key(t)">{{ describe(t) }}</option> }</select></label>
                <label class="field"><span>Constitutional threshold</span>
                  <select [(ngModel)]="ch.constitutional" name="ccon">@for (t of thresholds; track key(t)) { <option [value]="key(t)">{{ describe(t) }}</option> }</select></label>
                <label class="field"><span>Quorum</span>
                  <select [(ngModel)]="ch.quorum" name="cq">@for (q of quorums; track key(q)) { <option [value]="key(q)">{{ q.num }}/{{ q.den }} of eligible weight</option> }</select></label>
                <label class="field"><span>Default vote deadline (hours)</span><input type="number" [(ngModel)]="ch.deadline" name="cdl" min="1" max="720" [disabled]="ch.noDeadline" /></label>
                <label class="checkbox" style="align-self:end"><input type="checkbox" [(ngModel)]="ch.noDeadline" name="cnodl" /><span>No default deadline</span></label>
                <label class="field"><span>Small reward (shares)</span><input type="number" [(ngModel)]="ch.small" name="csmall" step="0.1" min="0.1" /></label>
                <label class="field"><span>Medium reward (shares)</span><input type="number" [(ngModel)]="ch.medium" name="cmed" step="0.1" min="0.1" /></label>
                <label class="field"><span>Large reward (shares)</span><input type="number" [(ngModel)]="ch.large" name="clarge" step="0.1" min="0.1" /></label>
                <label class="field"><span>Exceptional reward (shares)</span><input type="number" [(ngModel)]="ch.exceptional" name="cexc" step="0.1" min="0.1" /></label>
                <label class="field"><span>Reward reserve cap (shares)</span><input type="number" [(ngModel)]="ch.reserve" name="cres" step="0.1" min="0" /></label>
                <label class="field"><span>Credits per model call</span><input type="number" [(ngModel)]="ch.priceModel" name="cpm" min="0" step="1" /></label>
                <label class="field"><span>Credits per page read</span><input type="number" [(ngModel)]="ch.pricePage" name="cpp" min="0" step="1" /></label>
                <label class="field"><span>Credits per web search</span><input type="number" [(ngModel)]="ch.priceSearch" name="cps" min="0" step="1" /></label>
                <label class="field"><span>Tool calls per worker run</span><input type="number" [(ngModel)]="ch.capTools" name="cct" min="1" step="1" /></label>
                <label class="field"><span>Model calls per worker run</span><input type="number" [(ngModel)]="ch.capModel" name="ccm" min="1" step="1" /></label>
                <label class="field"><span>Minutes per worker run</span><input type="number" [(ngModel)]="ch.capMinutes" name="ccmin" min="1" step="1" /></label>
                <label class="field"><span>Web searches per day</span><input type="number" [(ngModel)]="ch.dailySearch" name="cds" min="0" step="1" /></label>
              </div>
            }
            @case ('RECORD_DECISION') {
              <p class="muted small">Use this to record a decision formally, for example "We'll only target freelancers this quarter". Nothing executes.</p>
            }
          }
        </div>
      </fieldset>

      <fieldset>
        <legend>Decision</legend>
        <div class="form-grid">
          <label class="field full"><span>Title</span><input type="text" [(ngModel)]="title" name="title" maxlength="140" /></label>
          <label class="field full"><span>Summary <span class="field-hint">One or two sentences</span></span><textarea [(ngModel)]="summary" name="summary" rows="2" maxlength="1000"></textarea></label>
          <label class="field full"><span>Evidence for <span class="field-hint">why vote yes</span></span><textarea [(ngModel)]="rationale" name="rationale" rows="4"></textarea></label>
          <label class="field full"><span>Citations <span class="field-hint">One per line: URLs or task evidence. Uncited claims should be marked as assumptions.</span></span><textarea [(ngModel)]="citations" name="citations" rows="3"></textarea></label>
          <label class="field full"><span>Evidence against <span class="field-hint">risks and reasons to vote no</span></span><textarea [(ngModel)]="risks" name="risks" rows="2"></textarea></label>
          <label class="field"><span>Success criteria</span><textarea [(ngModel)]="successCriteria" name="succ" rows="2"></textarea></label>
          <label class="field"><span>Stop / pivot criteria</span><textarea [(ngModel)]="stopCriteria" name="stop" rows="2"></textarea></label>
        </div>
      </fieldset>

      @if (source === 'human') {
        <fieldset>
          <legend>Voting deadline</legend>
          <div class="row">
            <label class="checkbox"><input type="radio" name="dl" value="default" [(ngModel)]="deadlineMode" /><span>Charter default ({{ defaultDeadline() }})</span></label>
            <label class="checkbox"><input type="radio" name="dl" value="custom" [(ngModel)]="deadlineMode" /><span>Custom</span></label>
            @if (deadlineMode === 'custom') { <input type="number" [(ngModel)]="deadlineHours" name="dlh" min="1" max="720" style="width:7rem" aria-label="Deadline in hours" /> <span class="muted">hours</span> }
            <label class="checkbox"><input type="radio" name="dl" value="none" [(ngModel)]="deadlineMode" /><span>No deadline</span></label>
          </div>
        </fieldset>
      }

      <div class="row end">
        <a class="btn ghost" routerLink="/records/decisions">Cancel</a>
        @if (source === 'human') {
          <button (click)="save(false)" [disabled]="store.busy()">Save as draft</button>
          <button class="primary" (click)="save(true)" [disabled]="store.busy()">Create and open vote</button>
        } @else {
          <button class="primary" (click)="save(false)" [disabled]="store.busy()">Save AI draft</button>
        }
      </div>
    </div>
  `,
})
export class ProposalNewPage implements OnInit {
  protected store = inject(Store);
  private router = inject(Router);

  /** Query params (component input binding). */
  readonly kindParam = input<string | undefined>(undefined, { alias: 'kind' });

  protected kinds = KINDS;
  protected actionLabels = ACTION_LABELS;
  protected actionHelp = ACTION_HELP;
  protected stageLabels = STAGE_LABELS;
  protected stages: VentureStage[] = [...STAGE_ORDER, 'PAUSED', 'STOPPED', 'COMPLETED'];
  protected thresholds = THRESHOLDS;
  protected quorums = QUORUMS;
  protected key = fkey;
  protected describe = describeFraction;

  protected kind = signal<ActionKind>('CHANGE_VENTURE_STAGE');
  protected source: ProposalSource = 'human';
  protected title = '';
  protected summary = '';
  protected rationale = '';
  protected citations = '';
  protected risks = '';
  protected successCriteria = '';
  protected stopCriteria = '';
  protected deadlineMode: 'default' | 'custom' | 'none' = 'default';
  protected deadlineHours = 48;

  protected v = { name: '', budget: 300, customer: '', problem: '', hypothesis: '', founderFit: founderFitFrom(this.store.state().profile), validationPlan: '', successCriteria: '', stopCriteria: '' };
  protected b = { scope: 'venture' as 'venture' | 'operations', amount: 200, allowedUse: '', expiresInDays: 30, noExpiry: false };
  protected st = { ventureId: '', toStage: 'BUILD' as VentureStage, pivot: false, pivotHypothesis: '' };
  protected rx = { title: '', instructions: '', evidence: '', rewardSh: 20 };
  protected ch = this.charterForm(this.store.charter()!.rules);

  protected ventures = computed(() => this.store.state().ventures.filter(x => !x.archivedAt));
  protected constitutionalText = computed(() => describeFraction(this.store.charter()!.rules.constitutionalThreshold));
  protected defaultDeadline = computed(() => {
    const h = this.store.charter()!.rules.defaultDeadlineHours;
    return h === null ? 'no deadline' : `${h} hours`;
  });

  ngOnInit() {
    const k = this.kindParam();
    if (k && (KINDS as string[]).includes(k)) this.setKind(k as ActionKind);
    if (!this.store.activeVenture()) this.b.scope = 'operations';
  }

  protected setKind(k: ActionKind) {
    this.kind.set(k);
    if (k === 'CHANGE_VENTURE_STAGE') {
      const active = this.store.activeVenture();
      if (active) {
        this.st.ventureId = active.id;
        const i = STAGE_ORDER.indexOf(active.stage);
        this.st.toStage = i >= 0 && i < STAGE_ORDER.length - 1 ? STAGE_ORDER[i + 1] : active.stage === 'PAUSED' && active.stageBeforePause ? active.stageBeforePause : 'COMPLETED';
      }
    }
  }

  private charterForm(r: CharterRules) {
    return {
      ordinary: fkey(r.ordinaryThreshold), constitutional: fkey(r.constitutionalThreshold), quorum: fkey(r.quorum),
      deadline: r.defaultDeadlineHours ?? 48, noDeadline: r.defaultDeadlineHours === null,
      small: r.rewardTiersTenths.small / 10, medium: r.rewardTiersTenths.medium / 10, large: r.rewardTiersTenths.large / 10, exceptional: r.rewardTiersTenths.exceptional / 10,
      reserve: r.rewardReserveCapTenths / 10,
      priceModel: r.creditPrices.modelCall, pricePage: r.creditPrices.pageRead, priceSearch: r.creditPrices.webSearch,
      capTools: r.runCaps.toolCalls, capModel: r.runCaps.modelCalls, capMinutes: r.runCaps.minutes, dailySearch: r.dailySearchCap,
    };
  }

  private charterChanges(): CharterChanges {
    const cur = this.store.charter()!.rules;
    const c = this.ch;
    const tenths = (x: number) => Math.round(Number(x) * 10);
    const next: CharterRules = {
      ordinaryThreshold: THRESHOLDS.find(t => fkey(t) === c.ordinary) ?? cur.ordinaryThreshold,
      constitutionalThreshold: THRESHOLDS.find(t => fkey(t) === c.constitutional) ?? cur.constitutionalThreshold,
      quorum: QUORUMS.find(q => fkey(q) === c.quorum) ?? cur.quorum,
      defaultDeadlineHours: c.noDeadline ? null : Number(c.deadline),
      rewardTiersTenths: { small: tenths(c.small), medium: tenths(c.medium), large: tenths(c.large), exceptional: tenths(c.exceptional) },
      rewardReserveCapTenths: tenths(c.reserve),
      creditPrices: { modelCall: Number(c.priceModel), pageRead: Number(c.pricePage), webSearch: Number(c.priceSearch) },
      runCaps: { toolCalls: Number(c.capTools), modelCalls: Number(c.capModel), minutes: Number(c.capMinutes) },
      dailySearchCap: Number(c.dailySearch),
    };
    const changes: Record<string, unknown> = {};
    for (const k of Object.keys(next) as (keyof CharterRules)[]) {
      if (JSON.stringify(next[k]) !== JSON.stringify(cur[k])) changes[k] = next[k];
    }
    return changes as CharterChanges;
  }

  private buildAction(): ProposalAction {
    switch (this.kind()) {
      case 'CREATE_VENTURE':
        return { kind: 'CREATE_VENTURE', budget: Number(this.v.budget), venture: { ...this.v } };
      case 'AUTHORIZE_BUDGET':
        return { kind: 'AUTHORIZE_BUDGET', scope: this.b.scope, amount: Number(this.b.amount), allowedUse: this.b.allowedUse, expiresInDays: this.b.noExpiry ? null : Number(this.b.expiresInDays) };
      case 'CHANGE_VENTURE_STAGE':
        return { kind: 'CHANGE_VENTURE_STAGE', ventureId: this.st.ventureId, toStage: this.st.toStage, pivotHypothesis: this.st.pivot ? this.st.pivotHypothesis : null };
      case 'REWARD_EXCEPTION':
        return { kind: 'REWARD_EXCEPTION', rewardTenths: Math.round(Number(this.rx.rewardSh) * 10), task: { title: this.rx.title, instructions: this.rx.instructions, evidenceRequirements: this.rx.evidence } };
      case 'AMEND_CHARTER':
        return { kind: 'AMEND_CHARTER', changes: this.charterChanges() };
      default:
        return { kind: 'RECORD_DECISION' };
    }
  }

  protected async save(openNow: boolean) {
    const before = this.store.state().nextProposalNumber;
    const ok = await this.store.dispatch({
      type: 'CreateProposal',
      source: this.source,
      openNow,
      deadlineHours: this.deadlineMode === 'default' ? undefined : this.deadlineMode === 'none' ? null : Number(this.deadlineHours),
      input: {
        title: this.title, summary: this.summary, rationale: this.rationale,
        citations: this.citations.split('\n'), risks: this.risks,
        successCriteria: this.successCriteria, stopCriteria: this.stopCriteria,
        action: this.buildAction(),
      },
    }, openNow ? 'Decision created and opened for voting.' : this.source === 'agent_manual' ? 'AI draft saved. Review it, then sponsor or dismiss it.' : 'Draft saved.');
    if (ok) {
      const p = this.store.state().proposals.find(x => x.number === before);
      await this.router.navigate(p ? ['/proposals', p.id] : ['/proposals']);
    }
  }
}
