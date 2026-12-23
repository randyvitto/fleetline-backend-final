/** Postgres SQLSTATE helpers (errors come from the `pg` driver via TypeORM). */

interface PgError {
  code?: string;
  constraint?: string;
  driverError?: { code?: string; constraint?: string };
}

function pg(err: unknown): { code?: string; constraint?: string } {
  const e = err as PgError | undefined;
  return { code: e?.driverError?.code ?? e?.code, constraint: e?.driverError?.constraint ?? e?.constraint };
}

/** 23505 unique_violation (optionally a specific constraint or unique index). */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const { code, constraint: name } = pg(err);
  return code === '23505' && (constraint === undefined || name === constraint);
}

/** 23P01 exclusion_violation; returns the constraint name or null. */
export function exclusionViolation(err: unknown): string | null {
  const { code, constraint } = pg(err);
  return code === '23P01' ? (constraint ?? 'unknown') : null;
}
