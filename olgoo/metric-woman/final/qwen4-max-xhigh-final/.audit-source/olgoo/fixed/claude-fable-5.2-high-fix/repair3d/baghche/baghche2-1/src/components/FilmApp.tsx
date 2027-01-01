'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';

// The film core touches WebGL, canvas and audio, so it is only ever loaded in the browser.
const FilmPlayer = dynamic(() => import('./FilmPlayer'), { ssr: false, loading: () => <div className="player" /> });

export default function FilmApp() {
  return (
    <div id="root">
      <FilmPlayer />
      <Link href="/characters" className="cast-link" dir="rtl" lang="fa">چهره‌ها و منابع</Link>
    </div>
  );
}
