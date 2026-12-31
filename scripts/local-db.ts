// Development and tests only: a real PostgreSQL run from node_modules, with its
// data under .dev/. No Docker and no installed server. Never used in production.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";

const USER = "rhythm";
/** Loopback only, so a fixed password protects nothing and needs no secrecy. */
const PASSWORD = "rhythm-local";

export const LOCAL_DEV = { dir: ".dev/pg", port: 54329, database: "rhythm" };
export const LOCAL_TEST = { dir: ".dev/pg-test", port: 54330, database: "rhythm_test" };

type Local = typeof LOCAL_DEV;

export const localDbUrl = ({ port, database }: Local) =>
  `postgresql://${USER}:${PASSWORD}@127.0.0.1:${port}/${database}`;

async function connect(local: Local) {
  const client = new Client({ connectionString: localDbUrl({ ...local, database: "postgres" }) });
  await client.connect();
  return client;
}

/** The binaries `embedded-postgres` installs for this computer. */
async function binaries(): Promise<{ initdb: string; pg_ctl: string }> {
  const platform = process.platform === "win32" ? "windows" : process.platform;
  // A computed name: the package differs per computer and is absent in production.
  return import(`@embedded-postgres/${platform}-${process.arch}`);
}

/** Start the server (or reuse one left running), create the database and return how to stop it. */
export async function startLocalDb(local: Local): Promise<() => Promise<void>> {
  const { initdb, pg_ctl } = await binaries();
  const dir = resolve(local.dir);
  // No pipes: the server would inherit them and keep this process waiting.
  const run = (file: string, args: string[]) => execFileSync(file, args, { stdio: "ignore" });
  // A server left behind by a closed terminal is reused, and stopped this time.
  const stop = async () => {
    try {
      run(pg_ctl, ["stop", "-D", dir, "-m", "fast"]);
    } catch {
      // Ctrl+C may have reached the server first.
    }
  };
  let client = await connect(local).catch(() => null);
  if (!client) {
    const log = `${dir}.log`;
    try {
      if (!existsSync(`${dir}/PG_VERSION`)) {
        mkdirSync(dir, { recursive: true });
        const passwordFile = `${dir}.password`;
        writeFileSync(passwordFile, PASSWORD);
        // UTF8 explicitly: Windows would otherwise pick a code page that cannot store emoji icons.
        run(initdb, ["-D", dir, "-U", USER, `--pwfile=${passwordFile}`, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C"]);
      }
      // TCP only, so Linux and macOS need no socket directory.
      const options = `-p ${local.port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=`;
      run(pg_ctl, ["start", "-w", "-D", dir, "-l", log, "-o", options]);
    } catch (error) {
      if (existsSync(log)) console.error(readFileSync(log, "utf8").split("\n").slice(-10).join("\n"));
      throw new Error(`Could not start the local database on port ${local.port}. Delete ${local.dir} to reset it.`, {
        cause: error,
      });
    }
    client = await connect(local);
  }
  const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [local.database]);
  if (!found.rowCount) await client.query(`CREATE DATABASE "${local.database}"`);
  await client.end();
  return stop;
}
