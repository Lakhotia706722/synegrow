export type SyncMessageType =
  | "order-updated"
  | "rider-updated"
  | "notification-created"
  | "merchant-updated"
  | "audit-created"
  | "demo-reset";

/**
 * Change notices carry only the record's ID. Every listener refetches through
 * the API, which applies the reader's own permissions, so another tab (possibly
 * signed in as a different role) never receives the record itself.
 */
export interface SyncRef {
  id: string;
}

interface SyncMessage {
  type: SyncMessageType;
  payload: SyncRef;
  timestamp: number;
}

const CHANNEL_NAME = "synegrow-data-sync";

let channel: BroadcastChannel | null = null;
// BroadcastChannel never delivers to the sending tab, so the sender is told through this.
const local = typeof EventTarget === "undefined" ? null : new EventTarget();

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
  return channel;
}

/** Tells this tab and every other open tab that a record changed. */
export function broadcastChange(type: SyncMessageType, record: SyncRef): void {
  const message: SyncMessage = { type, payload: { id: record.id }, timestamp: Date.now() };
  getChannel()?.postMessage(message);
  local?.dispatchEvent(new CustomEvent<SyncMessage>("sync", { detail: message }));
}

export function onDataChange(
  type: SyncMessageType,
  callback: (ref: SyncRef) => void,
  options?: { otherTabsOnly?: boolean },
): () => void {
  const ch = getChannel();
  const fromOtherTab = (event: MessageEvent<SyncMessage>) => {
    if (event.data?.type === type) callback(event.data.payload);
  };
  const fromThisTab = (event: Event) => {
    const message = (event as CustomEvent<SyncMessage>).detail;
    if (message.type === type) callback(message.payload);
  };

  ch?.addEventListener("message", fromOtherTab);
  if (!options?.otherTabsOnly) local?.addEventListener("sync", fromThisTab);
  return () => {
    ch?.removeEventListener("message", fromOtherTab);
    local?.removeEventListener("sync", fromThisTab);
  };
}
