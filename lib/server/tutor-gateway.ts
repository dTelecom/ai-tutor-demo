import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import {
  DtelecomGateway, GatewayError, InsufficientCreditsError,
  type CreateAgentSessionRequest,
} from "@dtelecom/x402-client";

let db: Database.Database | undefined;
function journal() {
  if (db) return db;
  const directory = resolve("data");
  mkdirSync(directory, { recursive: true });
  const connection = new Database(resolve(directory, "tutor-starts.db"));
  connection.exec(`
    CREATE TABLE IF NOT EXISTS starts (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pending_purchases (wallet TEXT PRIMARY KEY, started INTEGER NOT NULL);
  `);
  db = connection;
  return db;
}

// No credentials are persisted. A process restart must not repeat an uncertain paid reservation.
export function claimStart(id: string, expires: number) {
  const db = journal();
  db.prepare("DELETE FROM starts WHERE expires <= ?").run(Date.now());
  return db.prepare("INSERT OR IGNORE INTO starts VALUES (?, ?)").run(id, expires).changes === 1;
}

export function createGateway() {
  const key = process.env.WALLET_PRIVATE_KEY;
  if (!key || !process.env.OPENROUTER_API_KEY) {
    throw new Error("Missing tutor server credentials");
  }
  const account = privateKeyToAccount(key as `0x${string}`);
  const gatewayUrl = process.env.GATEWAY_URL || "https://x402.dtelecom.org";
  const gateway = new DtelecomGateway({ account, gatewayUrl });
  return { gateway, wallet: `${gatewayUrl}:${account.address.toLowerCase()}` };
}

let reservationQueue = Promise.resolve();

export function reserveLesson(
  connection: ReturnType<typeof createGateway>,
  options: CreateAgentSessionRequest,
) {
  // The demo has a single wallet. Serialize its shortfall check, payment and retry.
  const reserve = async () => {
    const { gateway, wallet } = connection;
    try {
      return await gateway.createAgentSession(options);
    } catch (error) {
      const newAccount = error instanceof GatewayError && error.status === 401
        && error.message === "Account not found for wallet";
      if (process.env.TUTOR_AUTO_TOP_UP === "false"
        || !(newAccount || error instanceof InsufficientCreditsError)) {
        throw error;
      }
    }
    const db = journal();
    const claimed = db.prepare("INSERT OR IGNORE INTO pending_purchases VALUES (?, ?)").run(wallet, Date.now());
    if (!claimed.changes) throw new Error("A prior wallet purchase needs reconciliation");
    // A lost acknowledgement can still mean settlement succeeded. Only clear the
    // marker after the gateway confirms credit; subsequent starts first try the balance.
    await gateway.buyCredits({ amountUsd: 1 });
    db.prepare("DELETE FROM pending_purchases WHERE wallet = ?").run(wallet);
    return gateway.createAgentSession(options);
  };
  const result = reservationQueue.then(reserve);
  reservationQueue = result.then(() => {}, () => {});
  return result;
}
