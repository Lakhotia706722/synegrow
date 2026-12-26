import { orderHandlers } from "./orders";
import { merchantHandlers } from "./merchants";
import { riderHandlers } from "./riders";
import { serviceabilityHandlers } from "./serviceability";
import { notificationHandlers } from "./notifications";
import { analyticsHandlers } from "./analytics";
import { authHandlers } from "./auth";
import { auditHandlers } from "./audit";
import { trackingHandlers } from "./tracking";
import { adminHandlers } from "./admin";

export const handlers = [
  ...authHandlers,
  ...orderHandlers,
  ...merchantHandlers,
  ...riderHandlers,
  ...serviceabilityHandlers,
  ...notificationHandlers,
  ...analyticsHandlers,
  ...auditHandlers,
  ...adminHandlers,
  ...trackingHandlers,
];
