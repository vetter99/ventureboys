import { Injectable, signal } from '@angular/core';

export type ThemeChoice = 'light' | 'dark';
const KEY = 'vb.theme';

/** Appearance choice, remembered in this browser. Dark is the default. */
@Injectable({ providedIn: 'root' })
export class Theme {
  readonly choice = signal<ThemeChoice>(Theme.read());

  set(choice: ThemeChoice) {
    this.choice.set(choice);
    try { localStorage.setItem(KEY, choice); } catch { /* storage unavailable */ }
    Theme.apply(choice);
  }

  private static read(): ThemeChoice {
    try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
  }

  static apply(choice: ThemeChoice) {
    if (choice === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
  }
}
