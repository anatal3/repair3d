import { useEffect, useRef, useState } from 'react';
import { Footprints, MessageCircle, PersonStanding, ScanFace, Target, X, ArrowDownToLine } from 'lucide-react';
import { CAST, Pose, Shot, Studio } from '../film/studio';

const POSES: { id: Pose; label: string; icon: typeof X }[] = [
  { id: 'stand', label: 'ایستاده', icon: PersonStanding },
  { id: 'talk', label: 'گفت‌وگو', icon: MessageCircle },
  { id: 'walk', label: 'راه رفتن', icon: Footprints },
  { id: 'bow', label: 'کشیدن کمان', icon: Target },
  { id: 'kneel', label: 'زانو زدن', icon: ArrowDownToLine },
];

export default function Gallery({ onClose }: { onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const studio = useRef<Studio | null>(null);
  const [id, setId] = useState('arash');
  const [pose, setPose] = useState<Pose>('stand');
  const [shot, setShot] = useState<Shot>('full');
  const [busy, setBusy] = useState(true);
  const subject = CAST.find((c) => c.id === id)!;

  useEffect(() => {
    const s = new Studio(host.current!);
    studio.current = s;
    if (window.location.hash.startsWith('#qa')) Object.assign(window, { __studio: s });
    return () => {
      studio.current = null;
      s.dispose();
    };
  }, []);

  useEffect(() => {
    setBusy(true);
    // let the spinner paint before the (synchronous) character build
    const timer = window.setTimeout(() => {
      studio.current?.show(id);
      setBusy(false);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [id]);

  useEffect(() => studio.current?.setPose(pose), [pose]);
  useEffect(() => studio.current?.frame(shot), [shot]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const chip = (on: boolean) =>
    `flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs sm:text-sm transition cursor-pointer ${on ? 'border-amber-300 bg-amber-400 font-bold text-stone-950' : 'border-stone-600/70 bg-stone-950/70 text-stone-200 hover:border-amber-300/70 hover:text-amber-100'}`;

  return (
    <div className="absolute inset-0 z-40 bg-[radial-gradient(ellipse_at_50%_30%,#5a3b2a_0%,#24180f_45%,#0c0806_100%)]">
      <div ref={host} className="absolute inset-0 touch-none" />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="max-w-md">
          <p className="text-xs text-amber-300/80">گالری شخصیت‌ها</p>
          <h2 className="font-persian-title mt-1 text-3xl sm:text-5xl text-amber-100 drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">{subject.name}</h2>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-stone-300">{subject.about}</p>
        </div>
        <button onClick={onClose} aria-label="بستن گالری" className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-600 bg-stone-950/70 text-stone-200 hover:text-amber-200 cursor-pointer">
          <X className="h-5 w-5" />
        </button>
      </div>

      {busy && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-black/60 px-5 py-2 text-sm text-amber-200 animate-soft-pulse">در حال آماده‌سازی شخصیت…</span>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/80 to-transparent p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {POSES.filter((p) => p.id !== 'bow' || subject.spec.bow).map((p) => (
            <button key={p.id} onClick={() => setPose(p.id)} className={chip(pose === p.id)}>
              <p.icon className="h-4 w-4" />
              {p.label}
            </button>
          ))}
          <span className="mx-1 hidden h-6 w-px bg-stone-600 sm:block" />
          <button onClick={() => setShot(shot === 'face' ? 'full' : 'face')} className={chip(shot === 'face')}>
            <ScanFace className="h-4 w-4" />
            نمای نزدیک
          </button>
        </div>
        <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto pb-1 sm:justify-center">
          {CAST.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                if (pose === 'bow' && !c.spec.bow) setPose('stand');
                setId(c.id);
              }}
              className={chip(c.id === id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
