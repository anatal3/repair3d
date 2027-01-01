import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction, VerificationResult } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const target = (body.target || '').trim();

    if (!target) {
      return NextResponse.json({ error: 'آدرس یا دامنه مشخص نشده است' }, { status: 400 });
    }

    const result = await runEngineCli<VerificationResult>(['verify', target]);
    await logAuditAction('verify', target, `راستی‌آزمایی: وضعیت ${result.status}`, result as unknown as Record<string, unknown>);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Verify error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
