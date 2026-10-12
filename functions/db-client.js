import postgres from 'postgres';

/**
 * Creates a database client using Supabase's transaction pooler / HTTP-compatible driver (`postgres`).
 * 
 * Works smoothly with raw SQL ($1, $2) across all Workers & Pages functions,
 * and bypasses schema cache RPC functions.
 * 
 * @param {object} env - Worker environment variables
 */
export function getDbClient(env) {
  const connectionString = env.DATABASE_URL || env.SUPABASE_DB_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL (or SUPABASE_DB_URL) must be defined.');
  }

  // Initialize postgres driver configured for serverless worker environments
  const sql = postgres(connectionString, {
    prepare: false, // Prevents prepared statement issues with Supabase transaction pooler (pgbouncer)
    max: 1,        // Maintain single fast connection per invocation
    idle_timeout: 0
  });

  return {
    sql,
    /**
     * Compatible query method matching standard postgres client interface: client.query(sqlString, params)
     */
    query: async (queryText, params = []) => {
      try {
        const rows = await sql.unsafe(queryText, params);
        const rowArray = Array.from(rows);
        return { 
          rows: rowArray,
          rowCount: rows.count !== undefined ? rows.count : rowArray.length
        };
      } catch (err) {
        const dbErr = new Error(`Database query error: ${err.message}`);
        dbErr.code = err.code;
        dbErr.detail = err.detail;
        dbErr.constraint = err.constraint_name || err.constraint;
        dbErr.cause = err;
        throw dbErr;
      }
    }
  };
}
