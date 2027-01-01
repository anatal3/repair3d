import { execFile } from 'child_process';
import path from 'path';
import { db } from '@/db';
import { intranetAuditLogs } from '@/db/schema';

const CLI_PATH = path.join(process.cwd(), 'src/engine/cli.py');

export interface SearchResult {
  page_id: number;
  url: string;
  domain: string;
  title: string;
  depth: number;
  load_time_sec: number;
  updated_at: string;
  site_status: 'working' | 'unknown' | 'unreachable' | 'filtered' | 'unverified';
  health_flags: string[];
  dns_resolver: string;
  last_check_time: string;
  snippet: string;
  rank: number;
  tags: string[];
}

export interface VerificationResult {
  domain: string;
  url: string;
  status: 'working' | 'unknown' | 'unreachable' | 'filtered';
  status_reason: string;
  load_time_sec: number;
  dns_resolver: string;
  ip_address: string;
  health_flags: string[];
  title: string;
  site_id?: number;
}

export interface CrawlStatus {
  query: string;
  status: 'idle' | 'running' | 'paused' | 'stopped' | 'completed';
  pages_scanned: number;
  pages_found: number;
  queue_length: number;
  current_url: string;
  exact_hits: Array<{ url: string; title: string; depth: number; tags: string[] }>;
  recent_logs: string[];
}

export async function runEngineCli<T = unknown>(args: string[]): Promise<T> {
  return new Promise((resolve, reject) => {
    execFile('python3', [CLI_PATH, ...args], { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        console.error('Engine CLI error:', stderr || error.message);
        return reject(new Error(stderr || error.message));
      }
      try {
        const trimmed = stdout.trim();
        const json = JSON.parse(trimmed);
        resolve(json);
      } catch (err) {
        console.error('Failed to parse CLI JSON:', stdout);
        reject(new Error(`Failed to parse engine output: ${(err as Error).message}`));
      }
    });
  });
}

export async function logAuditAction(action: string, target?: string, details?: string, metadata?: Record<string, unknown>) {
  try {
    await db.insert(intranetAuditLogs).values({
      action,
      target: target ?? null,
      details: details ?? null,
      metadata: metadata ? (metadata as unknown as Record<string, unknown>) : null,
    });
  } catch (e) {
    console.error('Failed to record audit log:', e);
  }
}
