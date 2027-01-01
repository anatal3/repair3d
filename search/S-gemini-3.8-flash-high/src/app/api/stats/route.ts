import { NextResponse } from 'next/server';
import { runEngineCli } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await runEngineCli<Record<string, unknown>>(['stats']);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
