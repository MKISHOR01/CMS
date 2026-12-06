/** True when DATABASE_URL points at PostgreSQL (see docs/DEPLOYMENT.md). SQLite is the local default. */
export const isPostgres = () => /^postgres(ql)?:/i.test(process.env.DATABASE_URL ?? '');

/**
 * Case-insensitive "contains". SQLite's LIKE already ignores case; PostgreSQL needs `mode: 'insensitive'`,
 * which SQLite rejects, so it is added only where it is supported.
 */
export const contains = (text: string) => (isPostgres() ? { contains: text, mode: 'insensitive' as const } : { contains: text });
