import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction, CrawlStatus } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action || 'start'; // start, step, pause, resume, stop
    const query = (body.query || 'عمومی').trim();
    const depth = String(Math.min(Math.max(Number(body.maxDepth) || 4, 1), 8));
    const pages = String(Math.min(Math.max(Number(body.maxPages) || 100, 5), 500));

    const result = await runEngineCli<CrawlStatus>(['crawl', action, query, depth, pages]);
    await logAuditAction('crawl', query, `عملیات خزش: ${action}`, { ...result, maxDepth: depth, maxPages: pages });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Crawl error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
