'use client';
// Character studio: turntable busts of the film's cast with soft lighting, orbit controls and gentle idle
// animation, next to the dossier that says what each face is based on (photograph / age regression /
// artistic reconstruction / unnamed composite).
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadCharacterLibrary, Cast, Character } from '@/film/animation-manager';
import { charUrls } from '@/film/asset-manifest';
import { BASIS_LABEL, type DossierEntry } from '@/lib/dossier';

const MAKERS: Record<string, (bare: boolean) => Character> = {
  jabbarChild: (b) => Cast.jabbarChild(!b), jabbarTeen: (b) => Cast.jabbarTeen(!b), jabbarAdult: () => Cast.jabbarAdult(false),
  jabbarMature: () => Cast.jabbarMature(false), jabbarElder: () => Cast.jabbarElder(false), jabbarElderGlasses: () => Cast.jabbarElder(true),
  father: () => Cast.father(), akhund: () => Cast.akhund(), mother: () => Cast.woman(0),
  deafChild: () => new Character({ age: 'kid', robe: 0x3f6a8a, sash: 0xb98f45, hat: 'araqchin', hatColor: 0x8a2f2a, skin: 0xd9a47c, hair: 0x2a1c14 }),
  boy: () => Cast.boy(3, 'kid'), girl: () => Cast.girl(4), man: () => Cast.man(2), woman: () => Cast.woman(2),
};
const TONE: Record<string, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/40', sky: 'bg-sky-500/15 text-sky-200 ring-sky-400/40',
  amber: 'bg-amber-500/15 text-amber-200 ring-amber-400/40', stone: 'bg-stone-500/20 text-stone-200 ring-stone-400/40',
};
interface StudioApi { show: (cast: string, bare: boolean) => void; setRotate: (on: boolean) => void }

export default function CharacterStudio({ entries, source }: { entries: DossierEntry[]; source: string }) {
  const host = useRef<HTMLDivElement>(null); const api = useRef<StudioApi | null>(null);
  const [sel, setSel] = useState(entries[0]?.id ?? ''); const [ready, setReady] = useState(false); const [err, setErr] = useState('');
  const [rotate, setRotate] = useState(true); const [bare, setBare] = useState(false);
  const entry = entries.find((e) => e.id === sel) ?? entries[0];

  useEffect(() => {
    const el = host.current; if (!el) return;
    const q = new URLSearchParams(window.location.search); const still = q.has('still');
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still }); } catch { setErr('WebGL در این مرورگر در دسترس نیست.'); return; }
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') === 'light' ? 0xa9a59c : 0x1d1b18);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
    // soft three-point lighting
    const key = new THREE.DirectionalLight(0xfff0dc, 1.9); key.position.set(1.4, 2.7, 2.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015;
    const sc = key.shadow.camera; sc.left = -1.2; sc.right = 1.2; sc.top = 2.2; sc.bottom = -0.2; sc.near = 0.5; sc.far = 8; scene.add(key);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 0.7));
    const rim = new THREE.DirectionalLight(0xbcd0ff, 1.1); rim.position.set(-1.6, 2.2, -2.2); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ opacity: 0.35 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 24), 1, 0.05, 40);
    const controls = new OrbitControls(cam, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false; controls.autoRotateSpeed = 0.9;
    let cur: Character | null = null, disposed = false, raf = 0, t = 0, last = performance.now(), auto = !still, frames = 0; const target = new THREE.Vector3();
    const size = () => { const w = el.clientWidth || 800, h = el.clientHeight || 600; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'; cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    const show = (cast: string, bareHead: boolean) => {
      if (cur) scene.remove(cur.root);
      const c = (MAKERS[cast] ?? MAKERS.jabbarMature)(bareHead); c.at(0, 0, 0).do(0, 'stand');
      if (still) c.expr(0, Number(q.get('brow') ?? 0), Number(q.get('smile') ?? 0.25)); else c.expr(0, 0.05, 0.3).expr(4, 0.3, 0.7).expr(8, 0.5, 0.2).expr(11.5, 0.05, 0.3);
      scene.add(c.root); cur = c; c.update(still ? Number(q.get('t') ?? 1.3) : 0.02); c.root.updateMatrixWorld(true);
      c.faceWorld(target); const k = (c.height / 1.78) * (c.j.head?.scale.x ?? 1) ** 0.6; const full = q.has('body');
      if (full) target.y = c.height * 0.52; else target.y += 0.012 * k;
      const d = (full ? 3.7 * (c.height / 1.78) : 0.86 * k) * Number(q.get('zoom') ?? 1); const yaw = (Number(q.get('yaw') ?? 14) * Math.PI) / 180, pitch = (Number(q.get('pitch') ?? 2) * Math.PI) / 180;
      cam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d);
      controls.target.copy(target); controls.minDistance = d * 0.35; controls.maxDistance = d * 5; controls.update(); frames = 0;
    };
    const loop = () => {
      if (disposed) return; raf = requestAnimationFrame(loop);
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (cur && !still) cur.update((t % 12) + 0.02);
      controls.autoRotate = auto; controls.update(); renderer.render(scene, cam);
      if (cur && ++frames === 3) (window as unknown as { __studio?: string }).__studio = 'ready';
    };
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    loadCharacterLibrary((u) => loader.loadAsync(u), charUrls).then(() => {
      if (disposed) return;
      api.current = { show, setRotate: (on) => { auto = on && !still; } };
      const first = q.get('c'); show(first && MAKERS[first] ? first : entries[0]?.cast ?? 'jabbarMature', q.has('bare')); setReady(true); loop();
    }).catch((e) => { console.error(e); setErr(String(e?.message ?? e)); });
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (e: DossierEntry) => { setSel(e.id); api.current?.show(e.cast, bare); };
  const groups: { key: DossierEntry['group']; title: string }[] = [
    { key: 'jabbar', title: 'جبار باغچه‌بان — یک چهره در پنج سن' }, { key: 'named', title: 'شخصیت‌های نام‌دار دیگر' }, { key: 'unnamed', title: 'شخصیت‌های بی‌نام' },
  ];
  const b = entry ? BASIS_LABEL[entry.basis] : null;

  return (
    <div dir="rtl" lang="fa" className="min-h-screen bg-[#141311] text-stone-100" style={{ fontFamily: 'Vazirmatn, system-ui, sans-serif' }}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div>
          <h1 className="text-lg font-bold text-amber-100">چهره‌های فیلم «باغچه‌ی اطفال»</h1>
          <p className="text-xs text-stone-400">هر چهره بر چه پایه‌ای ساخته شده است — عکس مستند، بازسازی سنی یا بازآفرینی هنری</p>
        </div>
        <Link href="/" className="rounded-full bg-amber-500/90 px-4 py-1.5 text-sm font-bold text-stone-900 hover:bg-amber-400">تماشای فیلم</Link>
      </header>
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]">
        <section className="relative h-[58vh] min-h-[380px] lg:h-[calc(100vh-61px)]">
          <div ref={host} className="absolute inset-0" />
          {!ready && !err && <div className="absolute inset-0 grid place-items-center text-sm text-stone-400">در حال آماده‌سازی مدل‌ها…</div>}
          {err && <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-red-300">{err}</div>}
          {entry && b && (
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-4">
              <div>
                <div className="text-base font-bold drop-shadow">{entry.nameFa}</div>
                <div className="text-xs text-stone-300" dir="ltr">{entry.nameEn}{entry.years ? ` · ~${entry.years} yrs` : ''}</div>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${TONE[b.tone]}`}>{b.fa}</span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-2 p-3 text-xs">
            <button onClick={() => { const v = !rotate; setRotate(v); api.current?.setRotate(v); }} className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20" aria-pressed={rotate}>{rotate ? 'توقف چرخش' : 'چرخش آرام'}</button>
            {entry && (entry.cast === 'jabbarChild' || entry.cast === 'jabbarTeen') && (
              <button onClick={() => { const v = !bare; setBare(v); api.current?.show(entry.cast, v); }} className="rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20" aria-pressed={bare}>{bare ? 'با کلاه' : 'بدون کلاه'}</button>
            )}
            <span className="text-stone-400">برای چرخاندن بکشید · برای بزرگ‌نمایی اسکرول کنید</span>
          </div>
        </section>
        <aside className="max-h-none overflow-y-auto border-white/10 px-5 py-4 lg:max-h-[calc(100vh-61px)] lg:border-r">
          {groups.map((g) => (
            <div key={g.key} className="mb-5">
              <h2 className="mb-2 text-sm font-bold text-amber-200">{g.title}</h2>
              <div className="flex flex-wrap gap-2">
                {entries.filter((e) => e.group === g.key).map((e) => (
                  <button key={e.id} onClick={() => pick(e)} aria-pressed={e.id === sel}
                    className={`rounded-xl px-3 py-2 text-right text-xs ring-1 transition ${e.id === sel ? 'bg-amber-400/20 ring-amber-300/70' : 'bg-white/5 ring-white/10 hover:bg-white/10'}`}>
                    <span className="block font-bold">{g.key === 'jabbar' && e.years ? `${e.years.toLocaleString('fa-IR')} سالگی` : e.nameFa}</span>
                    <span className="block text-[11px] text-stone-400">{BASIS_LABEL[e.basis].fa}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {entry && (
            <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
              <div className="text-xs text-stone-400">{entry.roleFa}</div>
              <p className="mt-2 text-sm leading-7 text-stone-200">{entry.notesFa}</p>
              {entry.featuresFa && (
                <ul className="mt-3 list-disc space-y-1 pr-5 text-[13px] leading-6 text-stone-300">{entry.featuresFa.map((f) => <li key={f}>{f}</li>)}</ul>
              )}
              {entry.refs && entry.refs.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {entry.refs.map((r) => (
                    <figure key={r.src} className="overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.src} alt={r.captionFa} className="h-36 w-full object-cover object-top" loading="lazy" />
                      <figcaption className="p-2 text-[11px] leading-5 text-stone-300">{r.captionFa}<a href={r.url} target="_blank" rel="noreferrer" className="mt-1 block text-stone-500 underline" dir="ltr">{r.credit}</a></figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          )}
          <p className="mt-4 text-[11px] leading-6 text-stone-500">
            مدل‌ها اسکن سه‌بعدی نیستند: بر پایه‌ی مش آزاد MakeHuman ساخته شده‌اند و تناسب‌های چهره با چشم و در مقایسه با عکس‌ها تنظیم شده است. همسر و همکار باغچه‌بان، صفیه میربابایی، در عکس کودکستان تبریز دیده می‌شود ولی در خط داستانی این درس نقشی ندارد و مدلی برایش ساخته نشده است.
            <span className="mt-1 block" dir="ltr">Dossier source: {source}</span>
          </p>
        </aside>
      </div>
    </div>
  );
}
