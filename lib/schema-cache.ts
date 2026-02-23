/**
 * Schema Cache — in-memory + file-based persistence
 * PRD Section 4.2: Bootstrap runs once on first login, refreshes every 24h
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { SchemaCache } from '@/types';

const CACHE_FILE = join(process.cwd(), '.schema-cache.json');
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

// In-memory cache (per process)
let memCache: SchemaCache | null = null;

/**
 * Save schema to file and memory
 */
export async function cacheSchema(data: SchemaCache): Promise<void> {
  memCache = data;
  try {
    writeFileSync(CACHE_FILE, JSON.stringify(data), 'utf8');
  } catch (err) {
    console.warn(
      'Schema cache write failed (using memory only):',
      err instanceof Error ? err.message : String(err)
    );
  }
}

/**
 * Load schema from memory or file.
 * Returns null if not cached or stale.
 */
export async function loadSchemaCache(): Promise<SchemaCache | null> {
  // 1. Try memory first (fastest)
  if (memCache && Date.now() - memCache.cachedAt < CACHE_TTL) {
    return memCache;
  }

  // 2. Try file
  try {
    if (existsSync(CACHE_FILE)) {
      const raw = readFileSync(CACHE_FILE, 'utf8');
      const data = JSON.parse(raw) as SchemaCache;
      if (Date.now() - data.cachedAt < CACHE_TTL) {
        memCache = data; // warm memory cache
        return data;
      }
    }
  } catch (err) {
    console.warn('Schema cache read failed:', err instanceof Error ? err.message : String(err));
  }

  return null;
}

/**
 * Force invalidate the cache (triggers re-bootstrap on next request)
 */
export function invalidateSchemaCache(): void {
  memCache = null;
  try {
    if (existsSync(CACHE_FILE)) {
      writeFileSync(CACHE_FILE, JSON.stringify({ cachedAt: 0 }), 'utf8');
    }
  } catch (err) {
    console.warn(
      'Schema cache invalidation failed:',
      err instanceof Error ? err.message : String(err)
    );
  }
}
