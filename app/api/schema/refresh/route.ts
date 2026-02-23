import { NextResponse } from 'next/server';
import { bootstrapOrgSchema } from '@/lib/schema';
import { invalidateSchemaCache } from '@/lib/schema-cache';
import { getConnection } from '@/lib/salesforce';

interface RefreshSuccessResponse {
  success: true;
  objectCount: number;
  elapsedMs: number;
  message: string;
}

interface RefreshErrorResponse {
  error: string;
}

export async function POST(): Promise<NextResponse<RefreshSuccessResponse | RefreshErrorResponse>> {
  try {
    invalidateSchemaCache();
    const sfConn = await getConnection();
    const start = Date.now();
    const { schemaMap } = await bootstrapOrgSchema(sfConn);
    const elapsed = Date.now() - start;
    const count = Object.keys(schemaMap).length;

    return NextResponse.json({
      success: true,
      objectCount: count,
      elapsedMs: elapsed,
      message: `Re-indexed ${count} objects in ${(elapsed / 1000).toFixed(1)}s`,
    });
  } catch (err) {
    console.error('Schema refresh error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Schema refresh failed' },
      { status: 500 }
    );
  }
}
