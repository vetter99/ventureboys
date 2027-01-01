import { Component, DestroyRef, booleanAttribute, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AgentPurpose, AgentRun } from '@cw/domain';
import { Store } from '../../core/store';
import { readableSteps } from './run-log';

/** The spinner frames, like a terminal "thinking" mark. */
const FRAMES = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];

/** Rotating verbs per job, so waiting feels like watching someone work. */
const VERBS: Partial<Record<AgentPurpose, string[]>> = {
  discover: ['Scouting ideas', 'Digging through forums', 'Sizing up rivals', 'Hunting for gaps', 'Brainstorming', 'Sketching ideas'],
  check_ideas: ['Poking holes', 'Fact-checking', 'Weighing the odds', 'Stress-testing'],
  validate_idea: ['Sharpening your idea', 'Checking demand', 'Sizing up rivals', 'Trimming it to one page'],
  founding_advice: ['Deliberating', 'Weighing options', 'Drafting advice', 'Reading your profile'],
  execute: ['Researching', 'Plotting', 'Drafting', 'Crunching numbers', 'Tinkering'],
  next_step: ['Plotting the next move', 'Reviewing progress', 'Weighing options'],
  incorporate_evidence: ['Reading the evidence', 'Connecting dots', 'Updating the plan'],
  incorporate_answer: ['Reading your answer', 'Updating the plan'],
  redraft: ['Redrafting', 'Polishing', 'Rewriting'],
  assignment: ['On your assignment', 'Researching', 'Drafting', 'Tinkering'],
  build: ['Writing code', 'Laying out the page', 'Wiring up the logic', 'Styling', 'Testing the math', 'Polishing'],
};
const DEFAULT_VERBS = ['Working', 'Thinking', 'Researching'];

/**
 * Live "work is happening" feedback. Shows the running (or next waiting) run for the given jobs:
 * an animated mark, a rotating verb, who is on it, how long, and the latest thing they did.
 */
@Component({
  selector: 'app-working',
  imports: [RouterLink],
  template: `
    @if (run(); as r) {
      @if (compact()) {
        <span class="compact" [class.wait]="waiting()" role="status" [attr.aria-label]="waiting() ? 'Work waiting' : 'Working'"><span class="mark" aria-hidden="true">{{ waiting() ? '·' : frame() }}</span>{{ waiting() ? 'waiting' : 'working' }}</span>
      } @else {
        <div class="working" [class.wait]="waiting()" role="status" aria-live="polite">
          <span class="mark" aria-hidden="true">{{ waiting() ? '◌' : frame() }}</span>
          <div class="body">
            <div class="head">
              @if (waiting()) {
                <strong>{{ waitText() }}</strong>
              } @else {
                <strong class="verb">{{ verb() }}…</strong>
                <span class="faint small">{{ who(r) }} · {{ elapsed() }}</span>
              }
            </div>
            @if (!waiting()) {
              <div class="latest small muted">{{ latest() }}</div>
            } @else if (paused()) {
              <div class="small muted">@if (store.activeVenture()) { <a routerLink="/team">Resume the team</a> } @else { <button type="button" class="link" (click)="resume()">Resume the team</button> } to start it.</div>
            }
          </div>
          @if (!waiting() && store.activeVenture()) { <a class="small watch" routerLink="/team">Watch →</a> }
        </div>
      }
    }
  `,
  styles: `
    .link { all: unset; color: var(--accent); cursor: pointer; }
    .link:hover { text-decoration: underline; }
    .link:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    :host { display: contents; }
    .working { display: flex; align-items: center; gap: .8rem; padding: .75rem 1rem; border-radius: var(--radius-sm, 8px);
      border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border)); background: linear-gradient(var(--accent-soft), var(--accent-soft)), var(--surface);
      position: relative; overflow: hidden; }
    .working::after { content: ''; position: absolute; inset: auto 0 0 0; height: 2px;
      background: linear-gradient(90deg, transparent, var(--accent), transparent); background-size: 40% 100%; background-repeat: no-repeat;
      animation: sweep 1.8s ease-in-out infinite; }
    .working.wait { border-color: var(--border); background: var(--surface-2); }
    .working.wait::after { display: none; }
    .mark { font-size: 1.35rem; line-height: 1; width: 1.5rem; text-align: center; color: var(--accent); flex: none; }
    .wait .mark { color: var(--text-3); animation: breathe 2.4s ease-in-out infinite; }
    .body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: .15rem; }
    .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: .5rem; }
    .verb { color: var(--accent-strong, var(--accent)); }
    .latest { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .watch { flex: none; }
    .compact { display: inline-flex; align-items: center; gap: .25rem; font-size: .72rem; color: var(--good); padding: .05rem .45rem; border-radius: 999px; background: var(--good-soft); }
    .compact.wait { color: var(--text-3); background: var(--surface-2); }
    .compact .mark { font-size: .85rem; width: .9rem; color: inherit; }
    @keyframes sweep { from { background-position: -40% 0; } to { background-position: 140% 0; } }
    @keyframes breathe { 50% { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { .working::after, .wait .mark { animation: none; } }
  `,
})
export class Working {
  protected store = inject(Store);
  /** Only show runs for these jobs. Empty = any job. */
  readonly purposes = input<AgentPurpose[]>([]);
  /** A small pill for menus. */
  readonly compact = input(false, { transform: booleanAttribute });

  private tick = signal(0);
  private reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    const id = setInterval(() => this.tick.update(t => t + 1), 130);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  private matches = (r: AgentRun) => !this.purposes().length || this.purposes().includes(r.purpose);
  protected run = computed(() => {
    const runs = this.store.runs();
    return runs.find(r => r.state === 'running' && this.matches(r)) ?? runs.find(r => r.state === 'queued' && this.matches(r)) ?? null;
  });
  protected waiting = computed(() => this.run()?.state === 'queued');
  protected paused = computed(() => !!this.store.org()?.agentPaused);

  protected frame = computed(() => (this.reduced ? '✻' : FRAMES[this.tick() % FRAMES.length]));
  protected verb = computed(() => {
    const list = VERBS[this.run()?.purpose as AgentPurpose] ?? DEFAULT_VERBS;
    return list[Math.floor(this.tick() / 27) % list.length]; // a new verb every ~3.5 seconds
  });
  protected elapsed = computed(() => {
    this.tick();
    const start = this.run()?.startedAt;
    if (!start) return '0s';
    const s = Math.max(0, Math.floor((Date.now() - Date.parse(start)) / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  });
  protected latest = computed(() => {
    const live = this.store.activity();
    const lines = readableSteps(this.run()?.steps ?? []);
    const last = lines.length ? lines[lines.length - 1] : null;
    const lastText = last ? (last.kind === 'say' ? `“${last.text}”` : last.text) : '';
    // "Thinking…" alone says little; pair it with the last real thing they did.
    if (live && !/^thinking/i.test(live)) return live;
    if (lastText) return `${lastText} · now thinking it over`;
    return live || 'Getting started…';
  });
  protected waitText = computed(() => {
    const r = this.run();
    if (!r) return '';
    if (this.paused()) return `${this.who(r)} is ready to start. The team is paused.`;
    const busy = this.store.runningRun();
    return busy ? `Up next: ${this.who(r)}, once ${this.who(busy)} finishes.` : `${this.who(r)} is starting…`;
  });
  protected resume() { void this.store.dispatch({ type: 'SetAgentPaused', paused: false }, 'The team is back at work.'); }
  protected who(r: AgentRun) { return r.workerId ? this.store.workerRole(r.workerId) : 'The team'; }
}
