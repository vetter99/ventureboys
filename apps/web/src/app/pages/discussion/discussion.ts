import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Discussion, DiscussionPost, discussionTally, memberUnits, outstandingUnits } from '@cw/domain';
import { Store } from '../../core/store';
import { SHARED_PIPES } from '../../core/format';

/**
 * D72: where the owners talk. Anyone can start a thread; the team lead starts one when owners'
 * requests conflict. A thread with options is also a poll, decided by shares.
 */
@Component({
  selector: 'app-discussion',
  imports: [FormsModule, ...SHARED_PIPES],
  template: `
    <div class="page" style="max-width:860px">
      <header class="row between wrap">
        <div class="stack tight">
          <h1>Discussion</h1>
          <p class="sub">Talk things over with the other owners. Add options to make it a poll: the option backed by more than half the shares wins. Your Team Lead raises conflicts here too.</p>
        </div>
        @if (!composing()) { <button class="primary" (click)="composing.set(true)">Start a discussion</button> }
      </header>

      @if (composing()) {
        <section class="card tinted stack">
          <h2>New discussion</h2>
          <label class="field"><span>Title</span><input type="text" [(ngModel)]="title" name="d-title" maxlength="140" placeholder="e.g. Should the MVP have a leaderboard?" /></label>
          <label class="field"><span>Question or thoughts</span><textarea [(ngModel)]="body" name="d-body" rows="3" maxlength="2000"></textarea></label>
          <fieldset class="field">
            <legend>Options <span class="field-hint">Optional. Add 2 to 4 to make it a poll.</span></legend>
            @for (o of options; track $index; let i = $index) {
              <div class="row"><input type="text" [(ngModel)]="options[i]" [name]="'d-opt-' + i" maxlength="120" [placeholder]="'Option ' + (i + 1)" /><button type="button" class="ghost small" (click)="options.splice(i, 1)">Remove</button></div>
            }
            @if (options.length < 4) { <div><button type="button" class="small" (click)="options.push('')">Add an option</button></div> }
          </fieldset>
          <div class="row"><button class="primary" (click)="start()" [disabled]="store.busy() || !title.trim()">Post</button><button class="ghost" (click)="composing.set(false)">Cancel</button></div>
        </section>
      }

      @for (d of threads(); track d.id) {
        <section class="card stack thread" [id]="'d-' + d.id">
          <div class="row between wrap">
            <div class="stack tight">
              <strong>{{ d.title }}</strong>
              <span class="faint small">{{ starter(d) }} · {{ d.createdAt | ago: store.now() }}@if (d.state !== 'open') { · {{ d.state }} }</span>
            </div>
            @if (needsMe(d)) { <span class="kind">Needs your pick</span> }
          </div>
          @if (d.body) { <p class="pre">{{ d.body }}</p> }

          @if (d.options.length) {
            <div class="poll">
              @for (t of tally(d); track t.option) {
                <div class="opt" [class.mine]="myPick(d) === t.option" [class.won]="d.outcome === t.option">
                  <div class="row between">
                    @if (d.state === 'open') {
                      <label class="checkbox"><input type="radio" [name]="'pick-' + d.id" [checked]="myPick(d) === t.option" (change)="pick(d, t.option)" [disabled]="store.busy()" /><span>{{ t.option }}</span></label>
                    } @else { <span>{{ t.option }}@if (d.outcome === t.option) { <strong> · decided</strong> }</span> }
                    <span class="faint small">{{ pct(t.units) }} of shares · {{ t.owners }} owner{{ t.owners === 1 ? '' : 's' }}</span>
                  </div>
                  <div class="bar"><span [style.width.%]="pctNum(t.units)"></span></div>
                </div>
              }
            </div>
          }

          @if (d.posts.length) {
            <ul class="posts">
              @for (p of d.posts; track p.id) {
                <li><span class="small"><strong>{{ author(p) }}</strong> <span class="faint">{{ p.at | ago: store.now() }}</span></span><p class="pre">{{ p.body }}</p></li>
              }
            </ul>
          }
          @if (leadThinking(d)) { <p class="faint small">Your Team Lead is reading the thread…</p> }

          @if (d.state === 'open') {
            <div class="row answer">
              <textarea rows="1" [(ngModel)]="replies[d.id]" [name]="'r-' + d.id" maxlength="2000" placeholder="Reply…" aria-label="Reply"></textarea>
              <button class="small" (click)="reply(d)" [disabled]="store.busy() || !(replies[d.id] || '').trim()">Reply</button>
            </div>
            <div class="row small">
              @if (store.workers().length) { <button class="ghost small" (click)="askLead(d)" [disabled]="store.busy() || leadThinking(d)">Ask the Team Lead to weigh in</button> }
              <button class="ghost small" (click)="close(d)" [disabled]="store.busy()">Close</button>
            </div>
          }
        </section>
      } @empty {
        @if (!composing()) { <p class="muted">No discussions yet. Start one to put a question to the other owners.</p> }
      }
    </div>
  `,
  styles: `
    .thread { margin-top: 1rem; }
    .poll { display: flex; flex-direction: column; gap: .5rem; }
    .opt { padding: .45rem .6rem; border: 1px solid var(--border); border-radius: 6px; }
    .opt.mine { border-color: var(--accent); }
    .opt.won { background: var(--accent-soft); }
    .bar { height: 4px; background: var(--border); border-radius: 2px; margin-top: .35rem; overflow: hidden; }
    .bar span { display: block; height: 100%; background: var(--accent); }
    .posts { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .6rem; }
    .posts li { border-left: 2px solid var(--border); padding-left: .7rem; }
    .posts p { margin: .15rem 0 0; }
    .answer textarea { flex: 1; }
    .kind { color: var(--accent-strong); font-weight: 600; font-size: .85rem; }
  `,
})
export class DiscussionPage implements OnInit {
  protected store = inject(Store);
  private route = inject(ActivatedRoute);
  protected composing = signal(false);
  protected title = '';
  protected body = '';
  protected options: string[] = [];
  protected replies: Record<string, string> = {};

  private me = computed(() => this.store.founder()?.id ?? null);
  /** Polls waiting on my pick first, then open threads, then closed ones. */
  protected threads = computed(() => {
    const all = this.store.discussions();
    const rank = (d: Discussion) => (this.needsMe(d) ? 0 : d.state === 'open' ? 1 : 2);
    return [...all].sort((a, b) => rank(a) - rank(b));
  });

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    if (q.get('new')) { this.composing.set(true); this.title = q.get('title') ?? ''; }
  }

  protected needsMe(d: Discussion) { return d.state === 'open' && d.options.length > 1 && !d.answers.some(a => a.memberId === this.me()); }
  protected myPick(d: Discussion) { return d.answers.find(a => a.memberId === this.me())?.option ?? null; }
  protected tally(d: Discussion) { return discussionTally(this.store.state(), d); }
  protected pctNum(units: number) { const t = outstandingUnits(this.store.state()); return t ? (units / t) * 100 : 0; }
  protected pct(units: number) { return `${Math.round(this.pctNum(units))}%`; }
  protected starter(d: Discussion) { return d.startedBy ? this.store.memberName(d.startedBy) : `${this.store.workerRole(d.workerId)} raised this`; }
  protected author(p: DiscussionPost) {
    if (!p.memberId) return this.store.workerRole(p.workerId);
    const t = outstandingUnits(this.store.state());
    const share = t ? Math.round((memberUnits(this.store.state(), p.memberId) / t) * 100) : 0;
    return `${this.store.memberName(p.memberId)} (${share}%)`;
  }
  protected leadThinking(d: Discussion) { return this.store.runs().some(r => r.discussionId === d.id && (r.state === 'queued' || r.state === 'running')); }

  protected async start() {
    const options = this.options.map(o => o.trim()).filter(Boolean);
    if (await this.store.dispatch({ type: 'StartDiscussion', title: this.title, body: this.body, options }, 'Posted for the owners.')) {
      this.title = ''; this.body = ''; this.options = []; this.composing.set(false);
    }
  }
  protected pick(d: Discussion, option: string) { void this.store.dispatch({ type: 'AnswerDiscussion', discussionId: d.id, option }, 'Your pick is in.'); }
  protected async reply(d: Discussion) {
    if (await this.store.dispatch({ type: 'PostToDiscussion', discussionId: d.id, body: this.replies[d.id] ?? '' })) delete this.replies[d.id];
  }
  protected askLead(d: Discussion) {
    void this.store.dispatch({ type: 'AskTeamLead', message: `Please weigh in on the discussion "${d.title}".`, discussionId: d.id }, 'Your Team Lead will answer in the thread.');
  }
  protected close(d: Discussion) { void this.store.dispatch({ type: 'CloseDiscussion', discussionId: d.id }, 'Discussion closed.'); }
}
