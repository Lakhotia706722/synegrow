/**
 * Demo-only tools (data reset, the simulated SMS inbox) appear in development,
 * or in a build made with NEXT_PUBLIC_DEMO_MODE=true. Never in a normal
 * production build. Inlined at build time.
 */
export const DEMO_MODE = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DEMO_MODE === "true";
