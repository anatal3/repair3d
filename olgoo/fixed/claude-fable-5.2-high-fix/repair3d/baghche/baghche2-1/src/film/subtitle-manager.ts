// Subtitle manager: shows exactly the narrated text, at times measured from the narration audio.
import type { Cue, TitleCard } from './timeline-manager';

export class SubtitleManager {
  enabled = true; private current = ''; private titleKey = '';
  constructor(private cues: Cue[], private titles: TitleCard[], private subEl: HTMLElement, private titleEl: HTMLElement) {}
  update(t: number) {
    let text = '';
    if (this.enabled) for (const c of this.cues) { if (t >= c.showFrom && t <= c.showTo) { text = c.text; break; } if (c.showFrom > t) break; }
    if (text !== this.current) { this.current = text; this.subEl.textContent = text; this.subEl.style.opacity = text ? '1' : '0'; }
    // on-screen title cards (not subtitles: they are never spoken)
    let card: TitleCard | null = null;
    for (const c of this.titles) if (t >= c.t0 && t <= c.t1) card = c;
    const key = card ? card.kind + card.text : '';
    if (key !== this.titleKey) {
      this.titleKey = key;
      if (card) { this.titleEl.className = 'film-title film-title--' + card.kind; this.titleEl.innerHTML = ''; const a = document.createElement('div'); a.className = 'film-title__main'; a.textContent = card.text; this.titleEl.appendChild(a); if (card.sub) { const b = document.createElement('div'); b.className = 'film-title__sub'; b.textContent = card.sub; this.titleEl.appendChild(b); } }
    }
    if (card) { const o = Math.min(1, (t - card.t0) / 1.1, (card.t1 - t) / 1.1); this.titleEl.style.opacity = String(Math.max(0, o)); } else this.titleEl.style.opacity = '0';
  }
}
