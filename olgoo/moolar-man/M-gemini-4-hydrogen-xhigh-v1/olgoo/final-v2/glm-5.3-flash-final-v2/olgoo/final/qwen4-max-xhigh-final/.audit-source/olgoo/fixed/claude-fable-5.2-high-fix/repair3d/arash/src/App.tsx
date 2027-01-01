import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Camera, ListVideo, Maximize, Minimize, Pause, Play, RotateCcw, Settings2, Subtitles, Users, Volume2, VolumeX } from 'lucide-react';
import Gallery from './components/Gallery';
import { FilmEngine, FilmState, Quality } from './film/engine';
import { Actor } from './film/actor';
import { SCENES, TOTAL, cue, cueAt, mmss } from './film/data';

const QUALITY_LABEL: Record<Quality, string> = { high: 'کیفیت بالا', medium: 'متوسط', low: 'پایین' };

export default function App() {
  const shell = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const engine = useRef<FilmEngine | null>(null);
  const hideTimer = useRef(0);

  const [progress, setProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('');
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);
  const [film, setFilm] = useState<FilmState>({ time: 0, playing: false, scene: SCENES[0], fade: 0, cameraMode: 'auto', quality: 'high' });
  const [subs, setSubs] = useState(true);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controls, setControls] = useState(true);
  const [menu, setMenu] = useState(false);
  const [scenesOpen, setScenesOpen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [gallery, setGallery] = useState(false);
  const closeGallery = useCallback(() => {
    setGallery(false);
    engine.current?.suspend(false);
  }, []);
  const openGallery = () => {
    engine.current?.pause();
    engine.current?.suspend(true);
    setGallery(true);
  };

  useEffect(() => {
    const qa = window.location.hash.startsWith('#qa');
    let e: FilmEngine;
    try {
      e = new FilmEngine(stage.current!, setFilm);
    } catch (err) {
      setError('مرورگر شما WebGL2 را پشتیبانی نمی‌کند.');
      console.error(err);
      return;
    }
    engine.current = e;
    e.load((f, label) => {
      setProgress(f);
      setLoadLabel(label);
    }, qa).catch((err) => {
      console.error(err);
      setError('بارگذاری فیلم ناموفق بود: ' + String(err?.message ?? err));
    });
    if (qa) Object.assign(window, { __film: e, __actors: Actor.all });
    return () => e.dispose();
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const reveal = useCallback(() => {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setControls(false);
      setMenu(false);
      setScenesOpen(false);
    }, 3200);
  }, []);
  useEffect(() => {
    if (film.playing) reveal();
    else {
      window.clearTimeout(hideTimer.current);
      setControls(true);
    }
  }, [film.playing, reveal]);

  const ready = progress >= 1;
  const toggle = () => {
    if (!ready) return;
    setStarted(true);
    if (film.playing) engine.current?.pause();
    else engine.current?.play();
  };
  const restart = () => {
    setStarted(true);
    engine.current?.restart();
  };
  const toggleMute = () => {
    engine.current?.audio.setMuted(!muted);
    setMuted(!muted);
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shell.current?.requestFullscreen?.();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!started || gallery) return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.key.toLowerCase() === 'c') setSubs((s) => !s);
      else if (e.key.toLowerCase() === 'm') toggleMute();
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const active = cueAt(film.time);
  const finale = film.scene.id === 17 && started;
  const finished = started && !film.playing && film.time >= TOTAL - 0.05;
  const quote1 = finale && film.time >= cue('S17_01').start - 0.3 && film.time < cue('S17_02a').start - 0.5;
  const quote2 = finale && film.time >= cue('S17_02a').start - 0.5;
  const pct = (film.time / TOTAL) * 100;

  const chip = 'flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-medium border transition cursor-pointer';
  const off = 'bg-stone-800/80 border-stone-700 text-stone-300 hover:text-amber-200';

  return (
    <div ref={shell} dir="rtl" onMouseMove={reveal} onTouchStart={reveal} className="relative w-full h-full overflow-hidden bg-black font-persian">
      <div ref={stage} className="absolute inset-0" />
      {started && <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: film.fade }} />}

      {started && !finished && !finale && (
        <div className={`pointer-events-none absolute top-4 right-5 flex items-center gap-2 rounded-full border border-amber-200/15 bg-black/45 px-4 py-1.5 backdrop-blur-md transition-opacity duration-500 ${controls ? 'opacity-100' : 'opacity-0'}`}>
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-soft-pulse" />
          <span className="text-xs sm:text-sm text-amber-100">
            پرده‌ی {film.scene.id.toLocaleString('fa-IR')} از {SCENES.length.toLocaleString('fa-IR')} · {film.scene.title}
          </span>
        </div>
      )}

      {started && showStats && film.stats && (
        <div dir="ltr" className="pointer-events-none absolute top-4 left-5 flex items-center gap-3 rounded-full border border-emerald-400/25 bg-stone-950/75 px-3.5 py-1.5 font-mono text-[11px] text-emerald-200 backdrop-blur-md">
          <span>{film.stats.fps} FPS</span>
          <span className="text-stone-500">|</span>
          <span>{film.stats.calls} calls</span>
          <span className="text-stone-500">|</span>
          <span>{(film.stats.triangles / 1000).toFixed(0)}k tris</span>
        </div>
      )}

      {(quote1 || quote2) && !finished && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
          <p key={quote1 ? 'a' : 'b'} className="max-w-3xl text-center text-2xl sm:text-4xl font-semibold leading-loose text-amber-50 drop-shadow-[0_4px_20px_rgba(0,0,0,0.95)] animate-fade-in">
            {quote1 ? `«${cue('S17_01').text}»` : `«${cue('S17_02a').text} ${cue('S17_02b').text}»`}
          </p>
        </div>
      )}

      {started && subs && active && !finale && !finished && (
        <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-4 transition-all duration-300 ${controls ? 'bottom-28' : 'bottom-7'}`}>
          <div className="subtitle-box max-w-4xl rounded-lg px-6 sm:px-10 py-2 text-center">
            <p className="text-base sm:text-xl md:text-2xl font-medium leading-relaxed text-amber-50">{active.text}</p>
          </div>
        </div>
      )}

      {!started && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-black/65 via-black/25 to-black/75 px-6 text-center">
          <span className="mb-4 rounded-full border border-amber-300/30 bg-amber-950/45 px-4 py-1 text-xs sm:text-sm text-amber-300 backdrop-blur-md">
            فیلم انیمیشن سه‌بعدی · بر پایه‌ی درس ششم فارسی چهارم دبستان
          </span>
          <h1 className="font-persian-title mb-3 text-5xl sm:text-7xl text-amber-100 drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)]">آرش کمان‌گیر</h1>
          <p className="mb-7 max-w-xl text-sm sm:text-lg leading-relaxed text-stone-200 drop-shadow">افسانه‌ی کهن پهلوانی که بر فراز دماوند، همه‌ی توان خود را در یک تیر گذاشت.</p>
          {error ? (
            <p className="rounded-lg bg-red-950/80 px-5 py-3 text-sm text-red-200">{error}</p>
          ) : ready ? (
            <button onClick={toggle} className="flex items-center gap-3 rounded-full bg-gradient-to-l from-amber-500 to-yellow-400 px-9 py-4 text-lg sm:text-xl font-bold text-stone-950 shadow-[0_0_35px_rgba(245,185,78,0.45)] transition hover:scale-105 cursor-pointer">
              <Play className="h-6 w-6 fill-stone-950" />
              پخش فیلم
            </button>
          ) : (
            <div className="w-72 max-w-full">
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-700/80" dir="ltr">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="mt-3 text-xs text-stone-300">
                {loadLabel || 'آماده‌سازی'} · {Math.round(progress * 100).toLocaleString('fa-IR')}٪
              </p>
            </div>
          )}
          {ready && (
            <button onClick={openGallery} className="mt-4 flex items-center gap-2 rounded-full border border-amber-300/40 bg-stone-950/60 px-5 py-2.5 text-sm text-amber-100 backdrop-blur-md transition hover:border-amber-300 hover:bg-stone-900/80 cursor-pointer">
              <Users className="h-4 w-4" />
              گالری شخصیت‌ها
            </button>
          )}
          <p className="mt-5 text-xs text-stone-400">{mmss(TOTAL)} دقیقه · یک راوی · زیرنویس فارسی</p>
        </div>
      )}

      {finished && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 px-6 text-center backdrop-blur-sm">
          <h2 className="font-persian-title mb-5 text-4xl sm:text-6xl text-amber-100">پایان</h2>
          <p className="mb-8 max-w-2xl text-base sm:text-xl leading-loose text-stone-200">«{cue('S17_02a').text} {cue('S17_02b').text}»</p>
          <button onClick={restart} className="flex items-center gap-2 rounded-full bg-amber-400 px-7 py-3.5 font-bold text-stone-950 transition hover:bg-amber-300 cursor-pointer">
            <RotateCcw className="h-5 w-5" />
            تماشای دوباره
          </button>
        </div>
      )}

      {started && (
        <div className={`absolute inset-x-0 bottom-0 z-30 px-3 sm:px-7 pb-3 transition-opacity duration-300 ${controls ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
          <div className="mx-auto max-w-5xl rounded-2xl border border-amber-200/15 bg-stone-950/75 px-4 py-2.5 shadow-2xl backdrop-blur-md">
            <div className="mb-2 flex items-center gap-3" dir="ltr">
              <span className="w-10 text-right font-mono text-xs text-amber-100">{mmss(film.time)}</span>
              <input
                type="range"
                min={0}
                max={TOTAL}
                step={0.01}
                value={film.time}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => engine.current?.seek(Number(e.target.value))}
                aria-label="پیشرفت پخش"
                className="cinema-range flex-1"
                style={{ background: `linear-gradient(to right,#f5c56a ${pct}%,#44403c ${pct}%)`, height: 5, borderRadius: 9 }}
              />
              <span className="w-10 font-mono text-xs text-stone-400">{mmss(TOTAL)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button onClick={toggle} title={film.playing ? 'توقف' : 'پخش'} className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400 text-stone-950 hover:bg-amber-300 cursor-pointer">
                  {film.playing ? <Pause className="h-5 w-5 fill-stone-950" /> : <Play className="h-5 w-5 fill-stone-950" />}
                </button>
                <button onClick={restart} title="پخش از ابتدا" className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-800/80 text-stone-200 hover:bg-stone-700 cursor-pointer">
                  <RotateCcw className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2 rounded-full border border-stone-800 bg-stone-900/70 px-3 h-9">
                  <button onClick={toggleMute} title="صدا" className="text-stone-200 hover:text-amber-300 cursor-pointer">
                    {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    dir="ltr"
                    value={muted ? 0 : volume}
                    aria-label="بلندی صدا"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      setMuted(false);
                      engine.current?.audio.setMuted(false);
                      engine.current?.audio.setVolume(v);
                    }}
                    className="cinema-range w-16 sm:w-24"
                    style={{ background: `linear-gradient(to right,#f5d08a ${(muted ? 0 : volume) * 100}%,#44403c ${(muted ? 0 : volume) * 100}%)`, height: 4, borderRadius: 9 }}
                  />
                </div>
              </div>
              <div className="relative flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setScenesOpen((s) => !s);
                    setMenu(false);
                  }}
                  title="انتخاب پرده"
                  className={`${chip} ${scenesOpen ? 'border-amber-400/50 bg-amber-400/20 text-amber-200' : off}`}
                >
                  <ListVideo className="h-4 w-4" />
                  <span className="hidden md:inline">پرده‌ها</span>
                </button>
                {scenesOpen && (
                  <div className="absolute bottom-11 right-0 z-40 max-h-72 w-56 overflow-y-auto rounded-xl border border-amber-200/20 bg-stone-950/95 p-1.5 shadow-2xl">
                    {SCENES.map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => {
                          engine.current?.seekScene(sc.id);
                          setScenesOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-xs cursor-pointer ${film.scene.id === sc.id ? 'bg-amber-400/25 text-amber-200 font-semibold' : 'text-stone-300 hover:bg-stone-800'}`}
                      >
                        <span>
                          {sc.id.toLocaleString('fa-IR')}. {sc.title}
                        </span>
                        <span className="font-mono text-[10px] text-stone-400">{mmss(sc.start)}</span>
                      </button>
                    ))}
                  </div>
                )}
                <button onClick={openGallery} title="گالری شخصیت‌ها" className={`${chip} ${off}`}>
                  <Users className="h-4 w-4" />
                  <span className="hidden md:inline">شخصیت‌ها</span>
                </button>
                <button onClick={() => setSubs((s) => !s)} title="زیرنویس" className={`${chip} ${subs ? 'border-amber-400/50 bg-amber-400/20 text-amber-200' : off}`}>
                  <Subtitles className="h-4 w-4" />
                  <span className="hidden sm:inline">زیرنویس</span>
                </button>
                <button onClick={() => engine.current?.setCameraMode(film.cameraMode === 'auto' ? 'orbit' : 'auto')} title="دوربین خودکار / چرخش آزاد" className={`${chip} ${film.cameraMode === 'orbit' ? 'border-sky-400/50 bg-sky-500/20 text-sky-200' : off}`}>
                  <Camera className="h-4 w-4" />
                  <span className="hidden md:inline">{film.cameraMode === 'auto' ? 'دوربین فیلم' : 'چرخش آزاد'}</span>
                </button>
                <button
                  onClick={() => {
                    setMenu((m) => !m);
                    setScenesOpen(false);
                  }}
                  title="کیفیت گرافیک و آمار رندر"
                  className={`${chip} ${off}`}
                >
                  <Settings2 className="h-4 w-4" />
                  <span className="hidden sm:inline">{QUALITY_LABEL[film.quality]}</span>
                </button>
                {menu && (
                  <div className="absolute bottom-11 left-0 z-40 flex min-w-[148px] flex-col gap-1 rounded-xl border border-amber-200/20 bg-stone-950/95 p-1.5 shadow-2xl">
                    {(['high', 'medium', 'low'] as Quality[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => {
                          engine.current?.setQuality(q);
                          setMenu(false);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-right text-xs cursor-pointer ${film.quality === q ? 'bg-amber-400/25 text-amber-200' : 'text-stone-300 hover:bg-stone-800'}`}
                      >
                        {QUALITY_LABEL[q]}
                      </button>
                    ))}
                    <div className="my-1 h-px bg-stone-800" />
                    <button
                      onClick={() => {
                        setShowStats((s) => !s);
                        setMenu(false);
                      }}
                      className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-right text-xs cursor-pointer ${showStats ? 'bg-emerald-500/20 text-emerald-200' : 'text-stone-300 hover:bg-stone-800'}`}
                    >
                      <span>آمار رندرینگ</span>
                      <Activity className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <button onClick={toggleFullscreen} title="تمام‌صفحه" className={`${chip} ${off} !px-2.5`}>
                  {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {gallery && <Gallery onClose={closeGallery} />}
    </div>
  );
}
