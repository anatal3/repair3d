import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction, SearchResult } from '@/lib/engine';

export const dynamic = 'force-dynamic';

interface SearchResponse {
  query: string;
  hits: SearchResult[];
  stats: {
    query: string;
    scanned_pages_count: number;
    found_count: number;
    total_pages_in_db: number;
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q')?.trim() || '';

    if (!query) {
      return NextResponse.json({ query: '', hits: [], stats: { query: '', scanned_pages_count: 0, found_count: 0, total_pages_in_db: 0 } });
    }

    const result = await runEngineCli<SearchResponse>(['search', query]);
    await logAuditAction('search', query, `جستجوی عبارت: ${query}`, { hitsCount: result.hits.length });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
