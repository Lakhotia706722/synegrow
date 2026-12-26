import {
  type Order,
  type Merchant,
  type Rider,
  type Hub,
  type DeliveryZone,
  type TrackingEvent,
  type Notification,
  type User,
  type AuditEntry,
} from "@/lib/types";
import { generateSeedData, type SeedData } from "./seed";
import { reconcileDemoUsers } from "./seed/users";
import { seedCustomerFor, UNRECORDED_CUSTOMER } from "./seed/customers";
import { buildDemoRiderDay, DEMO_ORDER_PREFIX } from "./seed/demo-rider";
import {
  needsBackfill,
  withNotificationDefaults,
  withOrderDefaults,
  SECURE_SECRETS,
} from "@/features/orders/order-defaults";

const DB_NAME = "synegrow-instant";
/**
 * v1–v2: Phase 2–6 stores. v3 (Phase 7.0): adds `audit_log`; existing orders and
 * notifications are backfilled with Phase 7 fields the first time v3 opens.
 */
export const DB_VERSION = 3;

export type StoreName =
  | "orders"
  | "merchants"
  | "riders"
  | "hubs"
  | "zones"
  | "tracking_events"
  | "notifications"
  | "users"
  | "audit_log";

export type StoreTypeMap = {
  orders: Order;
  merchants: Merchant;
  riders: Rider;
  hubs: Hub;
  zones: DeliveryZone;
  tracking_events: TrackingEvent;
  notifications: Notification;
  users: User;
  audit_log: AuditEntry;
};

const ALL_STORES: StoreName[] = [
  "orders", "merchants", "riders", "hubs",
  "zones", "tracking_events", "notifications", "users", "audit_log",
];

export interface MigrationReport {
  freshSeed: boolean;
  ordersBackfilled: number;
  notificationsBackfilled: number;
  demoRiderOrdersAdded: number;
  demoUsersRestored: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let lastReport: MigrationReport | null = null;

/** What the last database open did; null until it has opened once. */
export function getLastMigrationReport(): MigrationReport | null {
  return lastReport;
}

/**
 * Opens the database and seeds or migrates it before anyone can read it, so
 * every caller (MSW handlers and services such as the auth store) sees
 * consistent data.
 */
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = openRaw()
    .then(async (db) => {
      lastReport = await seed(db, new Date());
      return db;
    })
    .catch((error: unknown) => {
      dbPromise = null; // allow a retry on the next access
      throw error;
    });
  return dbPromise;
}

function openRaw(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ALL_STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id" });
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // Let another tab upgrade or reset the database: close, and reopen on next use.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

function readAll<S extends StoreName>(db: IDBDatabase, store: S): Promise<StoreTypeMap[S][]> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as StoreTypeMap[S][]);
    req.onerror = () => reject(req.error);
  });
}

function writeMany<S extends StoreName>(
  db: IDBDatabase,
  store: S,
  items: StoreTypeMap[S][],
): Promise<void> {
  if (items.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    const objectStore = transaction.objectStore(store);
    for (const item of items) objectStore.put(item);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

function customerLookup(data: SeedData) {
  const seedIds = new Set(data.orders.map((o) => o.id));
  // Seed orders get the same fictional customer a fresh seed would have; others are marked unrecorded.
  return (order: Order) => (seedIds.has(order.id) || order.id.startsWith(DEMO_ORDER_PREFIX) ? seedCustomerFor(order.id) : UNRECORDED_CUSTOMER);
}

/**
 * First run: write the full seed. Every run: backfill records older than
 * schema v3, restore the demo accounts, and make sure the demo rider has
 * today's sample jobs. Each step only adds missing data, so reopening is safe.
 */
async function seed(db: IDBDatabase, now: Date): Promise<MigrationReport> {
  const data = generateSeedData();
  const customerFor = customerLookup(data);
  const report: MigrationReport = {
    freshSeed: false,
    ordersBackfilled: 0,
    notificationsBackfilled: 0,
    demoRiderOrdersAdded: 0,
    demoUsersRestored: 0,
  };

  const merchants = await readAll(db, "merchants");
  if (merchants.length === 0) {
    report.freshSeed = true;
    await writeMany(db, "merchants", data.merchants);
    await writeMany(db, "riders", data.riders);
    await writeMany(db, "hubs", data.hubs);
    await writeMany(db, "zones", data.zones);
    await writeMany(
      db,
      "orders",
      data.orders.map((o) => withOrderDefaults(o, data.trackingEvents, customerFor, SECURE_SECRETS)),
    );
    await writeMany(db, "tracking_events", data.trackingEvents);
    await writeMany(db, "users", data.users);
  } else {
    // Schema v3 backfill of records written by Phases 2–6.
    const [orders, events, notifications] = await Promise.all([
      readAll(db, "orders"),
      readAll(db, "tracking_events"),
      readAll(db, "notifications"),
    ]);
    const stale = orders.filter(needsBackfill);
    await writeMany(db, "orders", stale.map((o) => withOrderDefaults(o, events, customerFor, SECURE_SECRETS)));
    report.ordersBackfilled = stale.length;

    const merchantOf = new Map(orders.map((o) => [o.id, o.merchantId]));
    const staleNotifs = notifications.filter((n) => !n.recipients);
    await writeMany(db, "notifications", staleNotifs.map((n) => withNotificationDefaults(n, (id) => merchantOf.get(id))));
    report.notificationsBackfilled = staleNotifs.length;

    const userUpdates = reconcileDemoUsers(await readAll(db, "users"), data.users);
    await writeMany(db, "users", userUpdates);
    report.demoUsersRestored = userUpdates.length;
  }

  report.demoRiderOrdersAdded = await ensureDemoRiderDay(db, data, now);
  if (report.freshSeed || report.ordersBackfilled || report.notificationsBackfilled || report.demoRiderOrdersAdded) {
    console.info("[mock-db] schema v3 ready", report);
  }
  return report;
}

/** Adds today's sample jobs for the demo rider (once per calendar day). Returns how many orders were added. */
async function ensureDemoRiderDay(db: IDBDatabase, data: SeedData, now: Date): Promise<number> {
  const riderId = data.users.find((u) => u.role === "rider")?.riderId;
  const merchantId = data.users.find((u) => u.role === "merchant")?.merchantId;
  if (!riderId || !merchantId) return 0;

  const [orders, riders, merchants] = await Promise.all([
    readAll(db, "orders"),
    readAll(db, "riders"),
    readAll(db, "merchants"),
  ]);
  const rider = riders.find((r) => r.id === riderId);
  const merchant = merchants.find((m) => m.id === merchantId);
  if (!rider || !merchant) return 0;

  const day = buildDemoRiderDay(now, merchant, rider);
  const existing = new Set(orders.map((o) => o.id));
  const missing = day.orders.filter((o) => !existing.has(o.id));
  if (missing.length === 0) return 0;

  const missingIds = new Set(missing.map((o) => o.id));
  await writeMany(
    db,
    "orders",
    missing.map((o) => withOrderDefaults(o, day.events, () => o.customer!, SECURE_SECRETS)),
  );
  await writeMany(db, "tracking_events", day.events.filter((e) => missingIds.has(e.orderId)));
  await writeMany(db, "riders", [day.rider]);
  return missing.length;
}

// ── Simple access ────────────────────────────────────────────────────────────

export async function getAll<S extends StoreName>(store: S): Promise<StoreTypeMap[S][]> {
  return readAll(await openDb(), store);
}

export async function getById<S extends StoreName>(
  store: S,
  id: string,
): Promise<StoreTypeMap[S] | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readonly").objectStore(store).get(id);
    req.onsuccess = () => resolve(req.result as StoreTypeMap[S] | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function put<S extends StoreName>(store: S, item: StoreTypeMap[S]): Promise<void> {
  return writeMany(await openDb(), store, [item]);
}

export async function putMany<S extends StoreName>(store: S, items: StoreTypeMap[S][]): Promise<void> {
  return writeMany(await openDb(), store, items);
}

export async function deleteById(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readwrite").objectStore(store).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clear(store: StoreName): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store, "readwrite").objectStore(store).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ── Atomic read-modify-write ─────────────────────────────────────────────────

export interface Tx {
  get<S extends StoreName>(store: S, id: string): Promise<StoreTypeMap[S] | undefined>;
  getAll<S extends StoreName>(store: S): Promise<StoreTypeMap[S][]>;
  put<S extends StoreName>(store: S, item: StoreTypeMap[S]): void;
}

/**
 * Runs `fn` inside one readwrite IndexedDB transaction over `stores`.
 * IndexedDB serialises overlapping readwrite transactions, including across
 * tabs, so a read, a version check and the write it guards cannot interleave
 * with another tab's. If `fn` throws, the transaction is aborted and nothing
 * is written.
 *
 * `fn` must only await `tx` calls: awaiting anything else (fetch, timers) lets
 * the transaction auto-commit, and later writes would fail.
 */
export async function runTransaction<R>(stores: StoreName[], fn: (tx: Tx) => Promise<R>): Promise<R> {
  const db = await openDb();
  const t = db.transaction(stores, "readwrite");
  const request = <T>(req: IDBRequest): Promise<T> =>
    new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });

  const tx: Tx = {
    get: (store, id) => request(t.objectStore(store).get(id)),
    getAll: (store) => request(t.objectStore(store).getAll()),
    put: (store, item) => {
      t.objectStore(store).put(item);
    },
  };

  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error("Transaction aborted"));
  });

  let result: R;
  try {
    result = await fn(tx);
  } catch (error) {
    try {
      t.abort();
    } catch {
      // already finished
    }
    done.catch(() => undefined);
    throw error;
  }
  await done;
  return result;
}

/** Opens (and, if needed, seeds or migrates) the database. Safe to call repeatedly. */
export async function initDb(): Promise<void> {
  await openDb();
}

/**
 * Deletes the whole demo database so it is reseeded on next use. Other tabs
 * close their connection when asked (see `onversionchange`); if one does not
 * within a few seconds, the reset fails and nothing is lost.
 */
export async function resetDemoDatabase(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
  lastReport = null;
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    const timer = setTimeout(() => reject(new Error("Another tab is holding the database open. Close other Synegrow tabs and try again.")), 5000);
    req.onsuccess = () => {
      clearTimeout(timer);
      resolve();
    };
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error);
    };
  });
}
