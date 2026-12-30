import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 15,
});

/**
 * Executes a callback inside a PostgreSQL transaction scoped to a single tenant
 * via `app.current_business_id`, enforcing Row-Level Security (RLS) automatically.
 */
export async function withTenant<T>(
  businessId: string,
  fn: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [
      businessId,
    ]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
