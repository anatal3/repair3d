import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction } from '@/lib/engine';
import { db } from '@/db';
import { intranetSources } from '@/db/schema';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'all';
    const search = searchParams.get('search') || '';

    const result = await runEngineCli<{ sites: unknown[] }>(['sites', status, search]);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Sites error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = (body.url || '').trim();

    if (!url) {
      return NextResponse.json({ error: 'آدرس منبع مشخص نشده است' }, { status: 400 });
    }

    interface AddSourceResult {
      status: string;
      domain: string;
      verification: {
        status: string;
        title?: string;
      };
      extracted_links_count: number;
    }

    const result = await runEngineCli<AddSourceResult>(['add_source', url]);

    // Save to PostgreSQL intranetSources as well
    try {
      await db.insert(intranetSources).values({
        url,
        domain: result.domain,
        title: result.verification?.title || result.domain,
        sourceType: 'user_added',
        extractedLinksCount: result.extracted_links_count,
        lastVerifiedAt: new Date(),
      }).onConflictDoNothing();
    } catch {
      // Ignored if duplicate
    }

    await logAuditAction('add_source', url, `افزودن منبع/فهرست جدید: استخراج ${result.extracted_links_count} پیوند`, result as unknown as Record<string, unknown>);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Add source error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
