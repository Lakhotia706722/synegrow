import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type Order, type PublicTrackingView, type Rider } from "@/lib/types";
import { toPublicTrackingView } from "@/features/tracking/public-view";
import { makeOrder, makeRider } from "../fixtures/analytics-orders";

const TOKEN = "a".repeat(32);
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ token: TOKEN }),
  useRouter: () => ({ push, replace: vi.fn() }),
}));

class ApiClientError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}
const track = {
  get: vi.fn(),
  lookupAwb: vi.fn(),
  requestOtp: vi.fn(),
  verifyOtp: vi.fn(),
  deliveryCode: vi.fn(),
  report: vi.fn(),
};
vi.mock("@/lib/api/client", () => ({ api: { track }, ApiClientError }));

const { default: TrackingView } = await import("@/app/track/[token]/tracking-view");
const { default: TrackSearchView } = await import("@/app/track/track-search-view");

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

function viewOf(status: Order["status"], extra: Partial<Order> = {}, rider?: Rider): PublicTrackingView {
  const o: Order = {
    ...makeOrder({ status, createdAt: minutesAgo(90), riderId: "RDR-1", serviceType: "sameDay" }),
    updatedAt: minutesAgo(3),
    version: 1,
    trackingToken: TOKEN,
    awb: "SYN1000000001",
    deliveryOtp: "2222",
    customer: { name: "Asha Verma", phone: "+919876543210" },
    deliveryAttempts: [],
    deliveredAt: status === "delivered" ? minutesAgo(3) : undefined,
    ...extra,
  };
  return toPublicTrackingView(o, [], { merchantName: "Veda Naturals", rider, now: new Date() });
}

beforeEach(() => {
  push.mockReset();
  for (const fn of Object.values(track)) fn.mockReset();
});

describe("tracking page", () => {
  it("shows a skeleton while loading", () => {
    track.get.mockReturnValue(new Promise(() => {}));
    render(<TrackingView />);
    expect(screen.getByLabelText("Loading shipment")).toHaveAttribute("aria-busy", "true");
  });

  it("explains an unknown link and offers a search", async () => {
    track.get.mockRejectedValue(new ApiClientError("TRACKING_NOT_FOUND", "x", 404));
    render(<TrackingView />);
    expect(await screen.findByRole("heading", { name: "We couldn't find this shipment" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search for a shipment" })).toHaveAttribute("href", "/track");
  });

  it("explains an expired link", async () => {
    track.get.mockRejectedValue(new ApiClientError("TRACKING_EXPIRED", "x", 410));
    render(<TrackingView />);
    expect(await screen.findByRole("heading", { name: "This tracking link has expired" })).toBeInTheDocument();
  });

  it("offers a retry after a network failure", async () => {
    track.get.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(viewOf("inTransit"));
    render(<TrackingView />);
    fireEvent.click(await screen.findByRole("button", { name: /Try again/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "In transit" })).toBeInTheDocument();
  });

  it("delivered: no countdown and no delivery code", async () => {
    track.get.mockResolvedValue(viewOf("delivered"));
    render(<TrackingView />);
    expect(await screen.findByRole("heading", { level: 1, name: "Delivered" })).toBeInTheDocument();
    expect(screen.queryByText("Estimated arrival")).not.toBeInTheDocument();
    expect(screen.queryByText(/In about/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Delivery code" })).not.toBeInTheDocument();
  });

  it("cancelled: says so and shows no estimate", async () => {
    track.get.mockResolvedValue(viewOf("cancelled", { riderId: undefined }));
    render(<TrackingView />);
    expect(await screen.findByText("This order was cancelled")).toBeInTheDocument();
    expect(screen.getByText(/no arrival estimate/)).toBeInTheDocument();
  });

  it("failed attempt: shows the attempt count", async () => {
    track.get.mockResolvedValue(
      viewOf("failed", { deliveryAttempts: [{ attempt: 1, at: minutesAgo(10), reason: "customer_unavailable", riderId: "RDR-1" }] }),
    );
    render(<TrackingView />);
    expect(await screen.findByText("We couldn't deliver your package")).toBeInTheDocument();
    expect(screen.getByText(/attempt 1 of 3/)).toBeInTheDocument();
  });

  it("out for delivery without a live position: explains, and keeps the code behind verification", async () => {
    track.get.mockResolvedValue(viewOf("outForDelivery", {}, makeRider("RDR-1", { name: "Ravi Kumar" })));
    render(<TrackingView />);
    expect(await screen.findByText(/live location isn't available right now/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Ravi/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Verify to see code" })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("2222");
    expect(document.body.textContent).not.toContain("Kumar");
    expect(track.deliveryCode).not.toHaveBeenCalled();
  });

  it("lists the map's places as text", async () => {
    track.get.mockResolvedValue(viewOf("assigned", {}, makeRider("RDR-1", { name: "Ravi Kumar" })));
    render(<TrackingView />);
    expect(await screen.findByText(/You'll see the rider here once your package is out for delivery/)).toBeInTheDocument();
    const list = screen.getAllByText("Delivery area");
    expect(list.length).toBeGreaterThan(0);
  });

  it("shows the delivery code only after verification", async () => {
    track.get.mockResolvedValue(viewOf("outForDelivery", {}, makeRider("RDR-1")));
    track.requestOtp.mockResolvedValue({ challengeId: "ch-1", maskedPhone: "+91 ••••••3210", expiresAt: minutesAgo(-5), resendAfter: minutesAgo(-1) });
    track.verifyOtp.mockResolvedValue({ purpose: "delivery_code", session: { sessionToken: "s".repeat(32), expiresAt: minutesAgo(-10) } });
    track.deliveryCode.mockResolvedValue({ code: "2222", visibleUntil: minutesAgo(-10) });
    render(<TrackingView />);
    fireEvent.click(await screen.findByRole("button", { name: "Verify to see code" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Mobile number" }), { target: { value: "98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send verification code" }));
    expect(track.requestOtp).toHaveBeenCalledWith({ purpose: "delivery_code", phone: "+919876543210", token: TOKEN });
    fireEvent.change(await screen.findByLabelText(/Code sent to/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByLabelText("Delivery code 2 2 2 2")).toBeInTheDocument();
    expect(track.deliveryCode).toHaveBeenCalledWith(TOKEN, "s".repeat(32));
    fireEvent.click(screen.getByRole("button", { name: "Hide code" }));
    expect(document.body.textContent).not.toContain("2222");
  });
});

describe("report a problem", () => {
  async function openDialog() {
    track.get.mockResolvedValue(viewOf("inTransit"));
    render(<TrackingView />);
    fireEvent.click(await screen.findByRole("button", { name: "Report a problem" }));
    return screen.findByRole("dialog");
  }

  it("requires a category", async () => {
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(track.report).not.toHaveBeenCalled();
  });

  it("sends once however often it's clicked, then shows the reference", async () => {
    let resolve: (v: unknown) => void = () => {};
    track.report.mockReturnValue(new Promise((r) => (resolve = r)));
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByLabelText("Delivery delayed"));
    fireEvent.change(within(dialog).getByLabelText(/Details/), { target: { value: "<b>late</b>" } });
    const send = within(dialog).getByRole("button", { name: "Send report" });
    fireEvent.click(send);
    fireEvent.click(send);
    fireEvent.click(send);
    expect(track.report).toHaveBeenCalledTimes(1);
    const [token, input] = track.report.mock.calls[0]!;
    expect(token).toBe(TOKEN);
    expect(input).toMatchObject({ category: "delivery_delayed", description: "<b>late</b>" });
    resolve({ reference: "RPT-ABCD1234", receivedAt: new Date().toISOString(), duplicate: false });
    expect(await within(dialog).findByText("RPT-ABCD1234")).toBeInTheDocument();
    // Typed markup is shown as text, never rendered.
    expect(document.querySelector("b")).toBeNull();
  });

  it("reuses the request key on a retry, so the report is filed once", async () => {
    track.report.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ reference: "RPT-1", receivedAt: "", duplicate: true });
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByLabelText("Other issue"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/couldn't send/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
    expect(await within(dialog).findByText("Already reported")).toBeInTheDocument();
    const keys = track.report.mock.calls.map((c) => (c[1] as { requestId: string }).requestId);
    expect(keys[0]).toBe(keys[1]);
  });
});

describe("tracking search", () => {
  it("validates the AWB and last four digits before calling the API", async () => {
    render(<TrackSearchView />);
    fireEvent.click(screen.getByRole("button", { name: "Track shipment" }));
    expect(await screen.findByText(/Enter the AWB printed on your shipping label/)).toBeInTheDocument();
    expect(screen.getByText("Enter the last 4 digits of your mobile number")).toBeInTheDocument();
    expect(track.lookupAwb).not.toHaveBeenCalled();
  });

  it("opens the tracking page for a match", async () => {
    track.lookupAwb.mockResolvedValue({ token: TOKEN });
    render(<TrackSearchView />);
    fireEvent.change(screen.getByRole("textbox", { name: "AWB number" }), { target: { value: "syn1000000001" } });
    fireEvent.change(screen.getByLabelText("Last 4 digits of your mobile number"), { target: { value: "3210" } });
    fireEvent.click(screen.getByRole("button", { name: "Track shipment" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/track/${TOKEN}`));
    expect(track.lookupAwb).toHaveBeenCalledWith({ awb: "SYN1000000001", phoneLast4: "3210" });
  });

  it("shows the API's message when nothing matches", async () => {
    track.lookupAwb.mockRejectedValue(new ApiClientError("LOOKUP_FAILED", "We couldn't match that AWB and mobile number.", 404));
    render(<TrackSearchView />);
    fireEvent.change(screen.getByRole("textbox", { name: "AWB number" }), { target: { value: "SYN1000000001" } });
    fireEvent.change(screen.getByLabelText("Last 4 digits of your mobile number"), { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Track shipment" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't match that AWB and mobile number.");
    expect(push).not.toHaveBeenCalled();
  });

  async function verifyMobile(shipments: unknown[]) {
    track.requestOtp.mockResolvedValue({ challengeId: "ch-1", maskedPhone: "+91 ••••••3210", expiresAt: minutesAgo(-5), resendAfter: minutesAgo(-1) });
    track.verifyOtp.mockResolvedValue({ purpose: "lookup", shipments });
    render(<TrackSearchView />);
    fireEvent.click(screen.getByRole("tab", { name: /Mobile number/ }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Mobile number" }), { target: { value: "9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    fireEvent.change(await screen.findByLabelText(/Code sent to/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
  }

  it("lists several shipments for a verified number", async () => {
    const s = (n: number) => ({
      token: String(n).repeat(32), awb: `SYN100000000${n}`, merchantName: "Veda Naturals", status: "inTransit",
      stage: "in_transit", serviceType: "instant", orderedAt: minutesAgo(n * 60), city: "Mumbai",
    });
    await verifyMobile([s(1), s(2)]);
    expect(await screen.findByText(/2 shipments for this number/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /SYN1000000001/ })).toHaveAttribute("href", `/track/${"1".repeat(32)}`);
  });

  it("says when a verified number has no shipments", async () => {
    await verifyMobile([]);
    expect(await screen.findByText("No shipments found")).toBeInTheDocument();
  });

  it("rejects a malformed number without calling the API", async () => {
    render(<TrackSearchView />);
    fireEvent.click(screen.getByRole("tab", { name: /Mobile number/ }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Mobile number" }), { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a 10-digit Indian mobile number");
    expect(track.requestOtp).not.toHaveBeenCalled();
  });
});
