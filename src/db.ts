import pg from "pg";

// One connection pool per process. Each query borrows a connection and returns it.
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}

export async function withTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();      // borrow one connection
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");         // undo everything since BEGIN
    throw err;
  } finally {
    client.release();                       // ALWAYS give the connection back
  }
}