import { Component, computed, inject, input } from '@angular/core';
import { AgentRun, AgentStep } from '@cw/domain';
import { Store } from '../../core/store';

const OUTPUT_TEXT: Record<string, string> = {
  draft_proposal: 'Drafted a proposal for you to vote on',
  request_human_task: 'Asked for a human task',
  ask_question: 'Asked you a question',
  record_finding: 'Recorded a finding',
  create_artifact: 'Wrote a document',
  founding_recommendation: 'Recommended a founding decision',
  proof_suggestion: 'Suggested a proof goal',
  suggest_idea: 'Suggested an idea',
  check_idea: 'Checked an idea',
  sharpen_idea: 'Sharpened your idea',
  build_page: 'Built a new version of the product',
  report_blocker: 'Reported a problem',
};

export interface LogLine { kind: 'say' | 'do' | 'refused'; text: string; detail?: string }

/** Turn raw run steps into plain sentences (D54). Model calls are left out; they are bookkeeping. */
export function readableSteps(steps: AgentStep[]): LogLine[] {
  const out: LogLine[] = [];
  for (const st of steps) {
    const bad = st.status !== 'ok';
    switch (st.kind) {
      case 'plan': out.push({ kind: 'say', text: st.result }); break;
      case 'search': out.push(bad ? { kind: 'refused', text: `Couldn’t search for “${st.input}”`, detail: st.result } : { kind: 'do', text: `Searched the web for “${st.input}”` }); break;
      case 'read_page': out.push(bad ? { kind: 'refused', text: `Couldn’t read ${st.input}`, detail: st.result } : { kind: 'do', text: `Read ${st.result.replace(/ \(\d+ chars.*\)$/, '')}`, detail: st.input }); break;
      case 'review': out.push({ kind: 'do', text: 'Checked its own draft before showing it to you' }); break;
      case 'output': {
        const type = st.input.split(' ')[0] ?? '';
        const what = OUTPUT_TEXT[type] ?? type.replace(/_/g, ' ');
        out.push(bad ? { kind: 'refused', text: `Tried: ${what.toLowerCase()}, but the rules stopped it`, detail: st.result.replace(/^Refused by policy: /, '') } : { kind: 'do', text: what });
        break;
      }
      case 'note': out.push({ kind: bad ? 'refused' : 'do', text: st.input, detail: st.result }); break;
    }
  }
  return out;
}

@Component({
  selector: 'app-run-log',
  template: `
    @if (run().assignedBecause) { <p class="why small"><span class="tag">Why {{ firstName() }}</span> {{ run().assignedBecause }}</p> }
    @if (shown().length || live()) {
      <ol class="log small">
        @if (hidden() > 0) { <li class="faint more">… {{ hidden() }} earlier step{{ hidden() === 1 ? '' : 's' }}</li> }
        @for (l of shown(); track $index) {
          <li [class]="l.kind">
            @if (l.kind === 'say') { <span class="quote">“{{ l.text }}”</span> }
            @else { <span>{{ l.text }}</span> @if (l.detail) { <span class="faint detail">{{ l.detail }}</span> } }
          </li>
        }
        @if (live()) { <li class="live" aria-live="polite"><span class="dot" aria-hidden="true"></span> {{ store.activity() || 'Thinking…' }}</li> }
      </ol>
    } @else if (run().state === 'queued') {
      <p class="faint small">Waiting for its turn.</p>
    }
  `,
  styles: `
    :host { display: block; }
    .why { margin: .35rem 0 .5rem; color: var(--text-2); }
    .tag { display: inline-block; font-size: .7rem; text-transform: uppercase; letter-spacing: .06em; color: var(--text-3); margin-right: .35rem; }
    .log { list-style: none; margin: 0; padding: 0 0 0 .9rem; border-left: 2px solid var(--border); display: flex; flex-direction: column; gap: .35rem; }
    .log li { position: relative; }
    .log li::before { content: ''; position: absolute; left: calc(-.9rem - 5px); top: .5em; width: 8px; height: 8px; border-radius: 50%; background: var(--border); }
    .log li.say::before { background: var(--accent); }
    .log li.refused { color: var(--warn); }
    .log li.refused::before { background: var(--warn); }
    .log li.more::before, .log li.live::before { display: none; }
    .quote { font-style: italic; color: var(--text); }
    .detail { display: block; overflow-wrap: anywhere; }
    .live { color: var(--text-2); display: flex; align-items: center; gap: .45rem; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--good, var(--accent)); margin-left: calc(-.9rem - 5px); animation: pulse 1.4s ease-in-out infinite; flex: none; }
    @keyframes pulse { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
  `,
})
export class RunLog {
  protected store = inject(Store);
  readonly run = input.required<AgentRun>();
  /** Show only the last N lines (0 = all). */
  readonly limit = input(0);
  protected lines = computed(() => readableSteps(this.run().steps));
  protected shown = computed(() => (this.limit() ? this.lines().slice(-this.limit()) : this.lines()));
  protected hidden = computed(() => this.lines().length - this.shown().length);
  protected live = computed(() => this.run().state === 'running');
  protected firstName = computed(() => this.store.workerName(this.run().workerId, false).split(' ')[0]);
}
