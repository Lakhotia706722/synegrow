import { describe, it, expect, vi } from "vitest";
import { broadcastChange, onDataChange } from "@/lib/mock/sync";

describe("change notices", () => {
  it("reach listeners in the same tab, not only other tabs", () => {
    const seen = vi.fn();
    const off = onDataChange("order-updated", seen);
    broadcastChange("order-updated", { id: "ORD-1" });
    off();
    broadcastChange("order-updated", { id: "ORD-2" });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({ id: "ORD-1" });
  });

  it("carry only the record ID, never the record", () => {
    const seen = vi.fn();
    const off = onDataChange("order-updated", seen);
    const order = { id: "ORD-1", deliveryOtp: "2222", customer: { phone: "+919876543210" } };
    broadcastChange("order-updated", order);
    off();
    expect(seen.mock.calls[0]?.[0]).toEqual({ id: "ORD-1" });
  });

  it("ignore other message types", () => {
    const seen = vi.fn();
    const off = onDataChange("rider-updated", seen);
    broadcastChange("order-updated", { id: "ORD-1" });
    off();
    expect(seen).not.toHaveBeenCalled();
  });

  it("can skip the sending tab (used to reload other tabs after a reset)", () => {
    const seen = vi.fn();
    const off = onDataChange("demo-reset", seen, { otherTabsOnly: true });
    broadcastChange("demo-reset", { id: "all" });
    off();
    expect(seen).not.toHaveBeenCalled();
  });
});
