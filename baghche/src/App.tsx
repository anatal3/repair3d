import { useCallback, useEffect, useRef, useState } from 'react';
import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-500.css';
import '@fontsource/vazirmatn/arabic-700.css';
import './css/style.css';
import './css/subtitles.css';
import { Film, type Quality } from './film/main';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const Icon = ({ d, size = 20 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
);
const I = {
  play: 'M8 5.14v13.72a1 1 0 0 0 1.53.85l10.8-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  restart: 'M12 5V2L7 6.5 12 11V7.5a5.5 5.5 0 1 1-5.3 7H4.6A7.5 7.5 0 1 0 12 5z',
  vol: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zm11.5 2.5a3.5 3.5 0 0 0-2-3.15v6.3a3.5 3.5 0 0 0 2-3.15zm-2-7.2v2.1a5.5 5.5 0 0 1 0 10.2v2.1a7.5 7.5 0 0 0 0-14.4z',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zm16.3.1-1.4-1.4L16.5 10.6 14.1 8.2l-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4-2.4-2.4z',
  full: 'M5 5h5v2H7v3H5V5zm9 0h5v5h-2V7h-3V5zM5 14h2v3h3v2H5v-5zm12 3v-3h2v5h-5v-2h3z',
};

export default function App() {
  const rootRef = useRef<HTMLDivElement>(null), hostRef = useRef<HTMLDivElement>(null), subRef = useRef<HTMLDivElement>(null), titleRef = useRef<HTMLDivElement>(null), fadeRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<Film | null>(null); const hideTimer = useRef<number>(0);
  const [load, setLoad] = useState({ p: 0, label: '' }); const [ready, setReady] = useState(false); const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false); const [ended, setEnded] = useState(false); const [time, setTime] = useState(0); const [dur, setDur] = useState(656);
  const [vol, setVol] = useState(0.9); const [cc, setCc] = useState(true); const [quality, setQuality] = useState<Quality>('medium'); const [ui, setUi] = useState(true); const [error, setError] = useState('');

  useEffect(() => {
    if (!hostRef.current || !subRef.current || !titleRef.current || !fadeRef.current) return;
    let film: Film;
    try {
      film = new Film(hostRef.current, { sub: subRef.current, title: titleRef.current, fade: fadeRef.current, onTime: (t, d) => { setTime(t); setDur(d); }, onState: (p, e) => { setPlaying(p); setEnded(e); } });
    } catch (e) { setError('WebGL در این مرورگر در دسترس نیست.'); return; }
    filmRef.current = film; (window as any).__film = film;
    film.load((p, label) => setLoad({ p, label })).then(() => { setDur(film.tl.duration); setReady(true); }).catch((e) => { console.error(e); setError(String(e?.message || e)); });
    return () => film.dispose();
  }, []);

  const poke = useCallback(() => { setUi(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setUi(false), 3200); }, []);
  const toggle = useCallback(() => { const f = filmRef.current; if (!f || !ready) return; if (!started) setStarted(true); if (f.playing) f.pause(); else f.play(); poke(); }, [ready, started, poke]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); toggle(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [toggle]);
  const start = (q: Quality) => { const f = filmRef.current; if (!f) return; setQuality(q); f.setQuality(q); setStarted(true); f.restart(); poke(); };
  const full = () => { const el = rootRef.current; if (!el) return; if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.().catch(() => undefined); };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); filmRef.current?.seek(((e.clientX - r.left) / r.width) * dur); };
  const showUi = ui || !playing;

  return (
    <div ref={rootRef} className="player" onMouseMove={poke} onTouchStart={poke} style={{ cursor: showUi ? 'default' : 'none' }}>
      <div className="stage">
        <div ref={hostRef} className="stage__canvas" />
        <div ref={fadeRef} className="stage__fade" style={{ opacity: 1 }} />
        <div className="stage__bar stage__bar--top" /><div className="stage__bar stage__bar--bottom" />
        <div ref={titleRef} className="film-title" style={{ opacity: 0 }} />
        <div className="subtitle-wrap"><div ref={subRef} className="subtitle" dir="rtl" lang="fa" style={{ opacity: 0 }} /></div>

        {started && !playing && !ended && <div className="hint" dir="rtl">فیلم متوقف است — برای نگاه کردن به اطراف صحنه، بکشید.</div>}

        {!started && (
          <div className="poster" dir="rtl" lang="fa">
            <div className="poster__inner">
              <div className="poster__kicker">فارسی چهارم دبستان · درس دهم</div>
              <h1 className="poster__title">باغچه‌ی اطفال</h1>
              <p className="poster__sub">فیلمی سه‌بعدی درباره‌ی زندگی جبار باغچه‌بان؛ از کودکی کنجکاو تا آموزگاری که راه یادگیری را برای کودکان ناشنوا هموار کرد.</p>
              {error ? <p className="poster__error">{error}</p> : !ready ? (
                <div className="poster__load"><div className="poster__track"><div className="poster__fill" style={{ width: `${Math.round(load.p * 100)}%` }} /></div><div className="poster__label">{load.label || 'در حال آماده‌سازی…'} · {Math.round(load.p * 100)}٪</div></div>
              ) : (
                <>
                  <button className="poster__play" onClick={() => start(quality)}><Icon d={I.play} size={26} /><span>پخش فیلم</span></button>
                  <div className="poster__quality" role="group" aria-label="کیفیت تصویر">
                    <span>کیفیت:</span>
                    {(['low', 'medium', 'high'] as Quality[]).map((q) => (<button key={q} className={quality === q ? 'is-on' : ''} onClick={() => setQuality(q)}>{q === 'low' ? 'کم' : q === 'medium' ? 'متوسط' : 'زیاد'}</button>))}
                  </div>
                  <div className="poster__meta">{fmt(dur)} دقیقه · روایت فارسی با زیرنویس</div>
                </>
              )}
            </div>
          </div>
        )}
        {ended && started && (
          <div className="endcard" dir="rtl"><button className="poster__play" onClick={() => filmRef.current?.restart()}><Icon d={I.restart} size={24} /><span>پخش دوباره</span></button></div>
        )}

        {started && (
          <div className={`controls ${showUi ? 'is-visible' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="controls__progress" onClick={seek} role="slider" aria-label="پیشرفت پخش" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(time)} tabIndex={0}>
              <div className="controls__progress-fill" style={{ width: `${(time / dur) * 100}%` }} />
            </div>
            <div className="controls__row">
              <button onClick={toggle} aria-label={playing ? 'توقف' : 'پخش'} title={playing ? 'Pause' : 'Play'}><Icon d={playing ? I.pause : I.play} /></button>
              <button onClick={() => filmRef.current?.restart()} aria-label="شروع دوباره" title="Restart"><Icon d={I.restart} /></button>
              <div className="controls__vol">
                <button onClick={() => { const v = vol > 0 ? 0 : 0.9; setVol(v); filmRef.current?.setVolume(v); }} aria-label="صدا" title="Volume"><Icon d={vol > 0 ? I.vol : I.mute} /></button>
                <input type="range" min={0} max={1} step={0.01} value={vol} aria-label="میزان صدا" onChange={(e) => { const v = Number(e.target.value); setVol(v); filmRef.current?.setVolume(v); }} />
              </div>
              <div className="controls__time">{fmt(time)} / {fmt(dur)}</div>
              <div className="controls__spacer" />
              <select value={quality} aria-label="کیفیت تصویر" title="Quality" onChange={(e) => { const q = e.target.value as Quality; setQuality(q); filmRef.current?.setQuality(q); }}>
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
              </select>
              <button className={cc ? 'is-on' : ''} onClick={() => { setCc(!cc); filmRef.current?.setSubtitles(!cc); }} aria-pressed={cc} aria-label="زیرنویس" title="Subtitles"><span className="controls__cc">CC</span></button>
              <button onClick={full} aria-label="تمام‌صفحه" title="Full screen"><Icon d={I.full} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
