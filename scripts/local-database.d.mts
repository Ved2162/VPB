import type { PGlite } from '@electric-sql/pglite';
import type { PgTable } from 'drizzle-orm/pg-core';

export const schema: Record<string, PgTable>;
export function createLocalDatabase(dataDir?: string): Promise<PGlite>;
