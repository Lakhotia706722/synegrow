import { initDb } from "./db";

let startPromise: Promise<void> | null = null;

/**
 * Seeds IndexedDB and starts the MSW service worker. Idempotent: every caller
 * shares one start-up, so it is safe to await before each API request.
 */
export function startMockApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  startPromise ??= (async () => {
    await initDb();
    const { worker } = await import("./browser");
    await worker.start({
      onUnhandledFrame: "bypass",
      quiet: true,
    });
    const { startOfferSweeper } = await import("./offer-sweeper");
    startOfferSweeper();
  })().catch((error: unknown) => {
    startPromise = null; // allow a retry on the next request
    throw error;
  });
  return startPromise;
}
