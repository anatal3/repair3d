'use client';
import dynamic from 'next/dynamic';
import type { DossierEntry } from '@/lib/dossier';

const CharacterStudio = dynamic(() => import('./CharacterStudio'), { ssr: false });

export default function CharacterStudioLoader(props: { entries: DossierEntry[]; source: string }) {
  return <CharacterStudio {...props} />;
}
