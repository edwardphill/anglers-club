// Points lib/db.js at a local Postgres through postgres.js, the driver the live site uses, so what it does to a value on
// the way in and out is tested too. conn is psql's arguments: -h /tmp/pg -p 54329 -U postgres -d nac.
import postgres from "postgres";

export function usePsql(conn) {
  const at = (flag) => conn[conn.indexOf(flag) + 1];
  globalThis.__nacSqlFactory = () => postgres({ host: at("-h"), port: Number(at("-p")), username: at("-U"), database: at("-d"), ssl: false, prepare: false, max: 1, idle_timeout: 1, onnotice() {} });
}
