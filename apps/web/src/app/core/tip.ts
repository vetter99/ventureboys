import { Component, input } from '@angular/core';

let nextId = 0;

/** Small "?" marker that explains a term on hover or keyboard focus. */
@Component({
  selector: 'app-tip',
  template: `
    <span class="tip" [class.end]="align() === 'end'">
      <button type="button" class="tip-btn" [attr.aria-label]="'What is ' + (label() || 'this') + '?'" [attr.aria-describedby]="id">?</button>
      <span class="tip-text" role="tooltip" [id]="id">{{ text() }}</span>
    </span>
  `,
  styles: `
    :host { display: inline-flex; vertical-align: middle; text-transform: none; letter-spacing: normal; font-weight: 400; }
    .tip { position: relative; display: inline-flex; }
    .tip-btn { all: unset; cursor: help; width: 1rem; height: 1rem; border-radius: 50%; border: 1px solid var(--border); color: var(--text-3); font-size: .65rem; line-height: 1rem; text-align: center; background: var(--surface); }
    .tip-btn:hover, .tip-btn:focus-visible { color: var(--text); border-color: var(--text-3); }
    .tip-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .tip-text { position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 16rem; padding: .45rem .6rem; border-radius: 6px; background: var(--text); color: var(--bg); font-size: .78rem; line-height: 1.35; white-space: normal; text-align: left; box-shadow: 0 4px 14px rgba(0,0,0,.18); opacity: 0; visibility: hidden; transition: opacity .12s; z-index: 50; pointer-events: none; }
    .tip.end .tip-text { left: auto; right: -.4rem; transform: none; }
    .tip:hover .tip-text, .tip:focus-within .tip-text { opacity: 1; visibility: visible; }
  `,
})
export class Tip {
  readonly text = input.required<string>();
  readonly label = input<string>('');
  /** 'end' lines the bubble up with the right edge, for markers near the right side of the screen. */
  readonly align = input<'center' | 'end'>('center');
  protected id = `tip-${++nextId}`;
}
