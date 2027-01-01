import { NextResponse } from 'next/server';
import { runEngineCli, logAuditAction } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const result = await runEngineCli<Record<string, unknown>>(['tests']);
    await logAuditAction('acceptance_tests', 'local_mock', 'اجرای کامل آزمون‌های پذیرش سامانه', result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Acceptance tests error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
