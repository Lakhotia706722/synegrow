import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { type RiderTaskView, FAILURE_REASON_LABELS, OFFER_TTL_MS } from "@/lib/types";
import { OfferCard } from "@/components/rider/offer-card";
import { OtpStep } from "@/components/rider/otp-step";
import { FailDeliveryDialog } from "@/components/rider/fail-delivery-dialog";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";

const NOW = new Date(2026, 11, 25, 12, 0).getTime();
const address = { line1: "1 Link Rd", city: "Mumbai", state: "Maharashtra", pinCode: "400069", lat: 19.1, lng: 72.8 };
const task = (over: Partial<RiderTaskView> = {}): RiderTaskView => ({
  orderId: "ORD-1", awb: "SYN1", status: "confirmed", serviceType: "instant", stage: "offer",
  pickup: { businessName: "Glow Co", address },
  dropoff: { customerName: "Asha", customerPhoneMasked: "+91 98•••••210", address },
  itemCount: 2, weightGrams: 1500, attempts: 0, version: 1, updatedAt: new Date(NOW).toISOString(),
  offerExpiresAt: new Date(NOW + OFFER_TTL_MS).toISOString(), ...over,
});

describe("OfferCard", () => {
  it("counts down and answers through the callbacks", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    const { rerender } = render(<OfferCard task={task()} now={NOW} busy={false} onAccept={onAccept} onDecline={onDecline} />);
    expect(screen.getByRole("timer")).toHaveAccessibleName("30 seconds left to accept");
    rerender(<OfferCard task={task()} now={NOW + 12_400} busy={false} onAccept={onAccept} onDecline={onDecline} />);
    expect(screen.getByRole("timer")).toHaveAccessibleName("18 seconds left to accept");
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it("can't be answered once expired or while a request runs", () => {
    const { rerender } = render(<OfferCard task={task()} now={NOW + OFFER_TTL_MS + 1} busy={false} onAccept={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.getByRole("timer")).toHaveAccessibleName("Offer expired");
    expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
    rerender(<OfferCard task={task()} now={NOW} busy onAccept={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Accept" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Decline" })).toBeDisabled();
  });

  it("shows only the area of the drop-off, never the customer's phone", () => {
    render(<OfferCard task={task()} now={NOW} busy={false} onAccept={vi.fn()} onDecline={vi.fn()} />);
    expect(screen.queryByText(/98•••••210/)).not.toBeInTheDocument();
    expect(screen.getByText(/Pickup: Glow Co/)).toBeInTheDocument();
  });
});

describe("OtpStep", () => {
  const props = { label: "Pickup code", hint: "Ask the merchant", submitLabel: "Confirm pickup", busy: false, error: null };

  it("checks the format before sending, then sends the code", () => {
    const onSubmit = vi.fn();
    render(<OtpStep {...props} onSubmit={onSubmit} />);
    const input = screen.getByLabelText("Pickup code");
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm pickup" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter the 4-digit code.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(input, { target: { value: "1111" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm pickup" }));
    expect(onSubmit).toHaveBeenCalledWith("1111");
  });

  it("shows the server's wrong-code answer and disables while checking", () => {
    const { rerender } = render(<OtpStep {...props} error="That code doesn't match." onSubmit={vi.fn()} />);
    expect(screen.getByText("That code doesn't match.")).toBeInTheDocument();
    rerender(<OtpStep {...props} busy onSubmit={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
  });
});

describe("FailDeliveryDialog", () => {
  it("requires a reason, and a note for Other", async () => {
    const onSubmit = vi.fn(async () => true);
    render(<FailDeliveryDialog attempt={2} busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Couldn't deliver" }));
    expect(await screen.findByText(/attempt 2 of 3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record failed attempt" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose why");
    fireEvent.click(screen.getByLabelText(FAILURE_REASON_LABELS.other));
    fireEvent.click(screen.getByRole("button", { name: "Record failed attempt" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Add a short note");
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "Gate locked" } });
    fireEvent.click(screen.getByRole("button", { name: "Record failed attempt" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("other", "Gate locked"));
  });

  it("sends a listed reason without a note", async () => {
    const onSubmit = vi.fn(async () => true);
    render(<FailDeliveryDialog attempt={1} busy={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Couldn't deliver" }));
    fireEvent.click(await screen.findByLabelText(FAILURE_REASON_LABELS.customer_unavailable));
    fireEvent.click(screen.getByRole("button", { name: "Record failed attempt" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("customer_unavailable", undefined));
  });
});

describe("ConfirmActionDialog", () => {
  it("enforces the note length and closes after success", async () => {
    const onConfirm = vi.fn(async () => true);
    render(
      <ConfirmActionDialog trigger="Escalate" title="Escalate this order" description="The merchant is told." confirmLabel="Escalate now" noteLabel="Note" noteMinLength={5} onConfirm={onConfirm} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Escalate" }));
    fireEvent.change(await screen.findByLabelText("Note"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Escalate now" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("at least 5 characters");
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Address unclear" } });
    fireEvent.click(screen.getByRole("button", { name: "Escalate now" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("Address unclear"));
    await waitFor(() => expect(screen.queryByText("Escalate this order")).not.toBeInTheDocument());
  });

  it("stays open when the action fails", async () => {
    render(<ConfirmActionDialog trigger="Cancel order" title="Cancel this order?" description="x" confirmLabel="Yes, cancel" onConfirm={async () => false} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Yes, cancel" })).toBeEnabled());
    expect(screen.getByText("Cancel this order?")).toBeInTheDocument();
  });
});
