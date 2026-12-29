import pg from "pg";

// One connection pool per process. Each query borrows a connection and returns it.
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}
