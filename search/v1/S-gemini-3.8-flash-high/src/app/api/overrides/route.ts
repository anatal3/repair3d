import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction } from '@/lib/engine';
import { db } from '@/db';
import { intranetUserOverrides } from '@/db/schema';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const overrideType = body.overrideType; // 'delete' | 'wrong_tag' | 'mark_working'
    const domain = (body.domain || '').trim();
    const url = (body.url || '').trim();
    const value = (body.value || '').trim();

    if (!overrideType || !domain) {
      return NextResponse.json({ error: 'نوع تغییر یا دامنه مشخص نشده است' }, { status: 400 });
    }

    const result = await runEngineCli<{ status: string; override_type: string; domain: string }>(['override', overrideType, domain, url, value]);

    try {
      await db.insert(intranetUserOverrides).values({
        overrideType,
        targetDomain: domain,
        targetUrl: url || null,
        value: value || null,
      });
    } catch {
      // Ignore conflict
    }

    await logAuditAction('override', domain, `ثبت اولویت کاربر: ${overrideType} برای ${domain}${value ? ` (${value})` : ''}`, { overrideType, domain, url, value });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Override error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
