import { NextRequest, NextResponse } from 'next/server';
import { runEngineCli, logAuditAction } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await runEngineCli<Record<string, unknown>>(['connectivity']);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Connectivity error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const forceMode = body.forceShutdownMode ? 'true' : 'false';
    const result = await runEngineCli<Record<string, unknown>>(['connectivity', forceMode]);
    await logAuditAction('connectivity_config', 'sentinel', `تغییر حالت اجبار قطعی بین‌الملل: ${forceMode}`);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Connectivity config error:', error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
