import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  private seq = 0;
  readonly items = signal<Toast[]>([]);

  success(text: string) { this.push('success', text, 3500); }
  error(text: string) { this.push('error', text, 7000); }

  dismiss(id: number) {
    this.items.update(list => list.filter(t => t.id !== id));
  }

  private push(kind: Toast['kind'], text: string, ms: number) {
    const id = ++this.seq;
    this.items.update(list => [...list.slice(-3), { id, kind, text }]);
    setTimeout(() => this.dismiss(id), ms);
  }
}
