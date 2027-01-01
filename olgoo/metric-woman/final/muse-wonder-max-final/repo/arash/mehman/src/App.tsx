import { useCallback, useEffect, useRef, useState } from 'react';
import { FilmEngine, type PlayerState } from './film/engine';
import { AudioManager } from './film/audio';
import { QUALITY } from './film/config';

// ---------------------------------------------------------------------------
// Fully automated cinematic film player shell.
// The film directs its own camera. Controls: play, pause, restart, progress,
// volume, subtitles, quality, full screen and an optional orbit camera.
// ---------------------------------------------------------------------------

type Quality = 'low' | 'medium' | 'high';

const EMPTY: PlayerState = {
  ready: false, loadProgress: 0, time: 0, total: 0, playing: false, sceneIndex: 0,
  sceneTitle: '', sceneTitleEn: '', subtitle: null, endCard: false, ended: false,
};

function fmt(t: number) {
  const s = Math.max(0, Math.floor(t));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FilmEngine | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  if (audioRef.current === null) audioRef.current = new AudioManager();
  const resumeRef = useRef<{ time: number; playing: boolean }>({ time: 0, playing: false });
  const hideRef = useRef<number>(0);

  const [quality, setQuality] = useState<Quality>('medium');
  const [st, setSt] = useState<PlayerState>(EMPTY);
  const [started, setStarted] = useState(false);
  const [subsOn, setSubsOn] = useState(true);
  const [volume, setVolume] = useState(0.88);
  const [uiVisible, setUiVisible] = useState(true);
  const [scrub, setScrub] = useState<number | null>(null);
  const [free, setFree] = useState(false);

  useEffect(() => {
    const engine = new FilmEngine(canvasRef.current!, audioRef.current!, quality, {
      onState: (s) => setSt(s),
      onFade: (o) => {
        if (fadeRef.current) fadeRef.current.style.opacity = String(o);
      },
    });
    engineRef.current = engine;
    (window as unknown as { __film?: FilmEngine }).__film = engine;
    setFree(false);
    if (resumeRef.current.time > 0) engine.seek(resumeRef.current.time);
    if (resumeRef.current.playing) engine.play();
    return () => {
      resumeRef.current = { time: engine.currentTime, playing: engine.isPlaying() };
      engine.dispose();
      engineRef.current = null;
    };
  }, [quality]);

  const start = useCallback(async () => {
    await audioRef.current!.start();
    audioRef.current!.setVolume(volume);
    setStarted(true);
    engineRef.current?.play();
  }, [volume]);

  const togglePlay = useCallback(() => {
    const e = engineRef.current;
    if (!started) {
      start();
      return;
    }
    if (!e) return;
    if (e.isPlaying()) e.pause();
    else e.play();
  }, [started, start]);

  const restart = () => {
    if (!started) return start();
    engineRef.current?.restart();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else stageRef.current?.requestFullscreen?.();
  };

  const toggleFree = () => {
    const next = !free;
    engineRef.current?.setFreeCamera(next);
    setFree(next);
  };

  const changeVolume = (v: number) => {
    setVolume(v);
    audioRef.current?.setVolume(v);
  };

  const wake = () => {
    setUiVisible(true);
    window.clearTimeout(hideRef.current);
    hideRef.current = window.setTimeout(() => {
      if (engineRef.current?.isPlaying()) setUiVisible(false);
    }, 2600);
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Space' && (ev.target as HTMLElement).tagName !== 'BUTTON') {
        ev.preventDefault();
        togglePlay();
      }
      if (ev.key === 'f' || ev.key === 'F') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  const progress = st.total ? (scrub ?? st.time) : 0;
  const hidden = started && st.playing && !uiVisible;

  return (
    <div
      ref={stageRef}
      onMouseMove={wake}
      onTouchStart={wake}
      className="relative h-screen w-screen overflow-hidden bg-black text-white select-none"
    >
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 block h-full w-full ${free ? 'cursor-grab touch-none active:cursor-grabbing' : 'pointer-events-none'}`}
      />
      <div ref={fadeRef} className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: 1 }} />

      {/* Scene title card at the start of each scene */}
      {started && st.ready && !st.ended && (
        <div key={st.sceneIndex} className="title-card" dir="rtl">
          <div className="title-fa">{st.sceneTitle}</div>
          <div className="title-en">{st.sceneTitleEn}</div>
        </div>
      )}

      {/* Synchronized Persian RTL subtitles (exact match to narrator audio) */}
      {started && subsOn && st.subtitle && !st.endCard && (
        <div key={st.subtitle.id} className="subtitle" dir="rtl" lang="fa">
          {st.subtitle.text}
        </div>
      )}

      {/* Final educational message in the closing scene */}
      {started && st.endCard && (
        <div className="end-card" dir="rtl" lang="fa">
          <p className="end-main">«فکر کردن، راهی برای بهتر فهمیدن جهان است.»</p>
        </div>
      )}

      {started && free && (
        <div className="free-hint" dir="rtl">
          دوربین آزاد: برای چرخش بکشید · چرخ ماوس برای نزدیک و دور شدن · کلیک راست برای جابه‌جایی
        </div>
      )}

      {/* Start / loading overlay */}
      {!started && (
        <div className="overlay" dir="rtl">
          <div className="overlay-card">
            <div className="overlay-kicker">درس هفتم · فارسی پایه‌ی چهارم دبستان</div>
            <h1 className="overlay-title">مهمان شهر ما</h1>
            <p className="overlay-sub">The Honored Guest of Our City · فیلم آموزشی سه‌بعدی</p>
            <p className="overlay-note">
              فیلم به‌صورت خودکار با صدای گوینده‌ی فارسی، موسیقی و زیرنویس همگام پخش می‌شود.
            </p>
            <button
              onClick={start}
              disabled={!st.ready}
              className="start-btn"
            >
              {st.ready ? 'پخش فیلم' : st.loadProgress < 0 ? 'خطا در بارگذاری' : `در حال بارگذاری… ${Math.round(st.loadProgress * 100)}٪`}
            </button>
            <div className="quality-row" dir="rtl">
              <span>کیفیت تصویر:</span>
              {(Object.keys(QUALITY) as Quality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`chip ${quality === q ? 'chip-on' : ''}`}
                >
                  {QUALITY[q].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* End of film overlay */}
      {started && st.ended && (
        <div className="overlay" dir="rtl">
          <div className="overlay-card">
            <p className="overlay-kicker">پایان فیلم</p>
            <h2 className="overlay-title small">«فکر کردن، راهی برای بهتر فهمیدن جهان است.»</h2>
            <div style={{ marginTop: '1.6rem' }}>
              <button onClick={restart} className="start-btn">پخش دوباره</button>
            </div>
          </div>
        </div>
      )}

      {/* Basic cinematic film-player controls only */}
      {started && (
        <div
          className={`controls ${hidden ? 'controls-hidden' : ''}`}
          dir="ltr"
          onMouseEnter={wake}
        >
          <input
            type="range"
            className="seek"
            min={0}
            max={st.total || 1}
            step={0.1}
            value={progress}
            aria-label="پیشروی فیلم"
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={(e) => {
              engineRef.current?.seek(Number((e.target as HTMLInputElement).value));
              setScrub(null);
            }}
            onKeyUp={(e) => {
              if (e.key.startsWith('Arrow')) engineRef.current?.seek(Number((e.target as HTMLInputElement).value));
            }}
          />
          <div className="bar" dir="rtl">
            <div className="bar-group">
              <button className="btn" onClick={togglePlay} title="پخش / توقف (Space)">
                {st.playing ? 'توقف' : 'پخش'}
              </button>
              <button className="btn" onClick={restart} title="از ابتدا">از ابتدا</button>
              <span className="time" dir="ltr">{fmt(progress)} / {fmt(st.total)}</span>
            </div>
            <div className="bar-center">
              {st.sceneTitle && <span className="chapter">{st.sceneTitle}</span>}
            </div>
            <div className="bar-group">
              <button
                className="btn"
                onClick={() => setQuality(quality === 'low' ? 'medium' : quality === 'medium' ? 'high' : 'low')}
                title="تغییر کیفیت تصویر"
              >
                کیفیت: {QUALITY[quality].label}
              </button>
              <button className={`btn ${free ? 'btn-on' : ''}`} onClick={toggleFree} title="چرخش آزاد دوربین با ماوس (OrbitControls)">
                دوربین آزاد
              </button>
              <button className={`btn ${subsOn ? 'btn-on' : ''}`} onClick={() => setSubsOn(!subsOn)} title="زیرنویس">
                زیرنویس
              </button>
              <label className="vol" title="صدا">
                صدا
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  aria-label="صدا"
                />
              </label>
              <button className="btn" onClick={toggleFullscreen} title="تمام‌صفحه (F)">تمام‌صفحه</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
