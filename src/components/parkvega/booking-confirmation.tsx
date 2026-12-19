"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Ban,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  DoorOpen,
  Loader2,
  MapPin,
  Navigation,
  Printer,
  Shirt,
  Umbrella,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { WhatsAppButton } from "@/components/parkvega/whatsapp-button";
import { Button } from "@/components/ui/button";
import { clientFetch } from "@/lib/api.client";
import { track, trackPurchaseOnce, type AnalyticsEvent } from "@/lib/analytics/events";
import { CANCEL_CUTOFF_HOURS, slotLabel } from "@/lib/food-preorder";
import { MAPS_URL, OPEN_DAYS_LONG, OPEN_HOURS } from "@/lib/site";
import { formatNaira } from "@/lib/utils";
import { WHAT_TO_WEAR } from "@/lib/visit-content";
import type { Booking, Ticket } from "@/types/api";

/**
 * Post-purchase confirmation (client brief §6b): booking reference, ticket
 * details and QR codes, validity, entry instructions, what to wear and a
 * Google Maps link. It is public so guests who bought without an account can
 * open it straight from the Flutterwave redirect or their WhatsApp / email
 * confirmation; the booking code in the URL is the access key.
 */

/** How often the page checks a pending payment, and for how long. */
const PAYMENT_POLL_MS = 4_000;
const PAYMENT_POLL_LIMIT_MS = 2 * 60_000;

/** Message the BFF proxy returns on a 401 after a failed refresh. */
const SESSION_EXPIRED_MESSAGE = "Session expired. Please log in again.";

const CATEGORY_LABELS: Record<Ticket["visitor_category"], string> = {
  STANDARD: "Standard",
  JUNIOR: "Junior",
  TODDLER: "Toddler",
};

/** e.g. "2 Standard, 1 Junior"; categories with no tickets are left out. */
function guestSummary(booking: Booking): string {
  const parts = [
    [booking.standard, "Standard"],
    [booking.junior, "Junior"],
    [booking.toddler, "Toddler"],
  ] as const;
  return (
    parts
      .filter(([count]) => (count ?? 0) > 0)
      .map(([count, label]) => `${count} ${label}`)
      .join(", ") || "–"
  );
}

const ENTRY_STEPS = [
  "Show the QR code for each guest at the gate – on this page, or from your WhatsApp or email confirmation.",
  "Each QR code admits one guest, once, on your visit date.",
  "Children under 150cm must be with an adult throughout the visit.",
  "Pick up life jackets for non-swimmers from staff before you swim.",
];

function formatVisitDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-NG", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function TicketQr({ ticket }: { ticket: Ticket }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    QRCode.toCanvas(canvas, ticket.ticket_code, { width: 200, margin: 1 }).catch(() => {
      /* rendering failed — leave canvas blank */
    });
  }, [ticket.ticket_code]);

  return (
    <div className="flex flex-col items-center rounded-3xl border border-border bg-card p-4 text-center">
      <canvas
        ref={canvasRef}
        className="size-48 rounded-xl"
        role="img"
        aria-label={`QR code for ticket ${ticket.ticket_code}`}
      />
      <p className="mt-3 font-mono text-sm font-bold">{ticket.ticket_code}</p>
      <p className="text-xs text-muted-foreground">{CATEGORY_LABELS[ticket.visitor_category]}</p>
    </div>
  );
}

function CopyReference({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        }).catch(() => undefined);
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-hero-foreground/30 px-3 py-1 text-xs font-semibold hover:bg-hero-foreground/10 print:hidden"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function PayAgain({ booking, onPay, paying, payError, onCheckAgain }: {
  booking: Booking;
  onPay: () => void;
  paying: boolean;
  payError: string | null;
  onCheckAgain?: () => void;
}) {
  return (
    <>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button variant="ticket" size="lg" onClick={onPay} disabled={paying}>
          {paying && <Loader2 className="size-5 animate-spin" />}
          {paying ? "Redirecting…" : `Pay ${formatNaira(booking.total)}`}
        </Button>
        {onCheckAgain && (
          <Button size="lg" variant="outline" className="bg-transparent text-hero-foreground" onClick={onCheckAgain}>
            Check again
          </Button>
        )}
        <Button size="lg" variant="outline" className="bg-transparent text-hero-foreground" asChild>
          <Link href="/tickets">Back to tickets</Link>
        </Button>
      </div>
      {payError && <p className="mt-3 text-sm font-semibold text-accent" role="alert">{payError}</p>}
    </>
  );
}

function StatusBanner({ booking, onPay, paying, payError, paymentFailed, timedOut, onCheckAgain }: {
  booking: Booking;
  onPay: () => void;
  paying: boolean;
  payError: string | null;
  /** The last payment was cancelled or failed; the booking can be paid again. */
  paymentFailed: boolean;
  /** Still pending after PAYMENT_POLL_LIMIT_MS: polling has stopped. */
  timedOut: boolean;
  onCheckAgain: () => void;
}) {
  const firstName = booking.full_name.split(" ")[0];
  if (booking.status === "pending_payment" && paymentFailed) {
    return (
      <div className="flex items-start gap-3" role="alert">
        <XCircle className="size-9 shrink-0 text-accent" />
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Payment not completed</h1>
          <p className="mt-1 text-hero-foreground/75">
            Your payment was cancelled or didn&apos;t go through, so no tickets were issued. You can try again.
          </p>
          <PayAgain booking={booking} onPay={onPay} paying={paying} payError={payError} />
        </div>
      </div>
    );
  }
  if (booking.status === "pending_payment" && timedOut) {
    return (
      <div className="flex items-start gap-3" role="status" aria-live="polite">
        <Clock className="size-9 shrink-0 text-secondary" />
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Still waiting for your payment</h1>
          <p className="mt-1 text-hero-foreground/75">
            We haven&apos;t had a confirmation yet. If you paid, check again in a moment – your tickets will
            also arrive by WhatsApp and email. If you closed the payment page, you can pay now.
          </p>
          <PayAgain booking={booking} onPay={onPay} paying={paying} payError={payError} onCheckAgain={onCheckAgain} />
        </div>
      </div>
    );
  }
  switch (booking.status) {
    case "paid":
    case "checked_in":
      return (
        <div className="flex items-start gap-3">
          <CheckCircle2 className="size-9 shrink-0 text-secondary" />
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">You&apos;re all set, {firstName}!</h1>
            <p className="mt-1 text-hero-foreground/75">
              {booking.status === "checked_in" ? "Checked in – enjoy your day!" : "Payment received. Your tickets are below."}
            </p>
          </div>
        </div>
      );
    case "pending_payment":
      return (
        <div className="flex items-start gap-3" role="status" aria-live="polite">
          <Loader2 className="size-9 shrink-0 animate-spin text-secondary" />
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">Confirming your payment…</h1>
            <p className="mt-1 text-hero-foreground/75">This page updates automatically – it usually takes under a minute.</p>
          </div>
        </div>
      );
    case "reserved":
      return (
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Almost there, {firstName}</h1>
          <p className="mt-1 text-hero-foreground/75">Complete your payment to receive your tickets.</p>
          <Button variant="ticket" size="lg" className="mt-5" onClick={onPay} disabled={paying}>
            {paying && <Loader2 className="size-5 animate-spin" />}
            {paying ? "Redirecting…" : `Pay ${formatNaira(booking.total)}`}
          </Button>
          {payError && <p className="mt-3 text-sm font-semibold text-accent" role="alert">{payError}</p>}
        </div>
      );
    case "cancelled":
      return (
        <div className="flex items-start gap-3">
          <Ban className="size-9 shrink-0 text-accent" />
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">Booking cancelled</h1>
            <p className="mt-1 text-hero-foreground/75">No tickets are valid for entry on this booking.</p>
          </div>
        </div>
      );
  }
}

/** Query parameters the payment gateways add on the way back to this page. */
const GATEWAY_RETURN_PARAMS = ["tx_ref", "reference", "trxref", "transaction_id", "status", "payment"];

function cameFromGateway(params: URLSearchParams): boolean {
  return params.has("tx_ref") || params.has("reference") || params.has("trxref");
}

/** The booking as a GA4 `purchase` (tickets per category, food and cabanas). */
function purchaseEvent(booking: Booking): Extract<AnalyticsEvent, { name: "purchase" }> {
  const ticketName = booking.ticket_name ?? "Day ticket";
  const items: Extract<AnalyticsEvent, { name: "purchase" }>["items"] = (
    [
      ["standard", booking.standard],
      ["junior", booking.junior],
      ["toddler", booking.toddler],
    ] as const
  )
    .filter(([, quantity]) => (quantity ?? 0) > 0)
    .map(([variant, quantity]) => ({
      item_id: booking.ticket_product_id,
      item_name: ticketName,
      item_category: "Ticket" as const,
      item_variant: variant,
      quantity,
    }));
  for (const food of booking.food_order?.items ?? []) {
    items.push({ item_id: food.name, item_name: food.name, item_category: "Food", price: food.unit_price, quantity: food.quantity });
  }
  if ((booking.cabanas ?? 0) > 0) {
    items.push({ item_id: "cabana", item_name: "Private cabana", item_category: "Ticket", quantity: booking.cabanas ?? 0 });
  }
  return {
    name: "purchase",
    transaction_id: booking.id,
    value: booking.total,
    visit_date: booking.visit_date.slice(0, 10),
    items,
  };
}

/** Payment started and not yet settled or failed: keep checking. */
function isAwaitingPayment(booking: Booking | undefined): boolean {
  return booking?.status === "pending_payment" && booking.state !== "PAYMENT_FAILED";
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      {children}
    </div>
  );
}

export function BookingConfirmation({ code }: { code: string }) {
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // Stop polling after PAYMENT_POLL_LIMIT_MS and offer to check again or pay.
  const [timedOut, setTimedOut] = useState(false);
  const [pollRound, setPollRound] = useState(0);

  const bookingQuery = useQuery<Booking>({
    queryKey: ["bookings", code],
    queryFn: () => clientFetch<Booking>(`/api/bookings/${code}`),
    // Poll while payment is being confirmed (Requirements 8.3, 15.4). Each poll
    // also has the API ask the provider directly, in case the webhook is late.
    // A failed or cancelled payment (state PAYMENT_FAILED) is final: stop.
    refetchInterval: (query) =>
      isAwaitingPayment(query.state.data) && !timedOut ? PAYMENT_POLL_MS : false,
    // Keep checking while the tab is hidden (e.g. the Flutterwave tab is in
    // front), so the page is already up to date when the visitor comes back.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const booking = bookingQuery.data;
  const paid = booking?.status === "paid" || booking?.status === "checked_in";
  const paymentFailed = booking?.status === "pending_payment" && booking.state === "PAYMENT_FAILED";
  const awaiting = isAwaitingPayment(booking);

  useEffect(() => {
    if (!awaiting) return;
    const timer = window.setTimeout(() => setTimedOut(true), PAYMENT_POLL_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [awaiting, pollRound]);

  function checkAgain() {
    setTimedOut(false);
    setPollRound((round) => round + 1);
    void bookingQuery.refetch();
  }

  // Back from the checkout without paying: Paystack's "Cancel payment" adds
  // payment=cancelled, Flutterwave adds status=cancelled / failed. Ask the API
  // to check with the provider and end the wait now, rather than polling a
  // checkout nobody will complete.
  const cancelReported = useRef(false);
  const { refetch } = bookingQuery;
  useEffect(() => {
    if (!booking || !awaiting || cancelReported.current) return;
    const params = new URLSearchParams(window.location.search);
    const gatewayStatus = (params.get("status") ?? "").toLowerCase();
    if (params.get("payment") !== "cancelled" && !["cancelled", "failed"].includes(gatewayStatus)) return;
    cancelReported.current = true;
    clientFetch(`/api/bookings/${booking.id}/payment/cancel`, { method: "POST" })
      .catch(() => undefined)
      .finally(() => void refetch());
  }, [booking, awaiting, refetch]);

  const ticketsQuery = useQuery<Ticket[]>({
    queryKey: ["tickets", booking?.id],
    queryFn: () => clientFetch<Ticket[]>(`/api/bookings/${booking?.id}/tickets`),
    enabled: Boolean(booking?.id) && paid,
    // Tickets are issued just after the payment settles, so the first fetch
    // can come back empty: keep checking until the QR codes are there.
    refetchInterval: (query) => (query.state.data && query.state.data.length === 0 ? 3_000 : false),
    refetchIntervalInBackground: true,
    retry: false,
  });

  // Analytics: the visitor is back from the payment page (the gateway adds
  // tx_ref / reference to the URL). Not a purchase: that is sent below once
  // the booking is paid.
  const returnTracked = useRef(false);
  useEffect(() => {
    if (!booking || returnTracked.current) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("tx_ref") && !params.has("reference") && !params.has("trxref")) return;
    returnTracked.current = true;
    const gatewayStatus = (params.get("status") ?? "").toLowerCase();
    track({
      name: "payment_return_view",
      payment_status: paid
        ? "paid"
        : ["cancelled", "failed"].includes(gatewayStatus) || params.get("payment") === "cancelled"
          ? "failed"
          : booking.status === "pending_payment"
            ? "pending"
            : "other",
    });
  }, [booking, paid]);

  // Analytics: `purchase`, once, when the payment is confirmed (status paid),
  // never on the Pay button. Only on the return from the gateway, so opening
  // the confirmation link later from WhatsApp or email doesn't count it, and
  // trackPurchaseOnce remembers the booking so a refresh can't send it again.
  // The gateway parameters are then removed from the address as a second guard.
  const purchaseTracked = useRef(false);
  useEffect(() => {
    if (!booking || booking.status !== "paid" || purchaseTracked.current) return;
    const params = new URLSearchParams(window.location.search);
    if (!cameFromGateway(params)) return;
    purchaseTracked.current = true;
    trackPurchaseOnce(purchaseEvent(booking));
    for (const name of GATEWAY_RETURN_PARAMS) params.delete(name);
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, [booking]);

  async function payNow() {
    if (!booking) return;
    setPaying(true);
    setPayError(null);
    try {
      const { authorization_url } = await clientFetch<{ authorization_url: string }>("/api/payments/initiate", {
        method: "POST",
        body: JSON.stringify({ bookingId: booking.id }),
      });
      window.location.href = authorization_url;
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setPaying(false);
    }
  }

  if (bookingQuery.isPending) {
    return (
      <Centered>
        <Loader2 className="size-8 animate-spin text-primary-ink" aria-hidden="true" />
        <p className="text-sm text-muted-foreground" role="status">Loading your booking…</p>
      </Centered>
    );
  }

  if (bookingQuery.error || !booking) {
    const message = bookingQuery.error?.message ?? "";
    const notFound = /not found|404/i.test(message);
    const authRequired = message === SESSION_EXPIRED_MESSAGE || /unauth/i.test(message);
    return (
      <Centered>
        <AlertCircle className="size-10 text-destructive" aria-hidden="true" />
        <h1 className="text-xl font-semibold">
          {notFound ? "We couldn't find that booking" : "We couldn't load your booking"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {notFound
            ? `Check the reference ${code}, or open the link in your WhatsApp or email confirmation.`
            : authRequired
              ? "Your tickets are in your WhatsApp and email confirmation. Sign in to see them here."
              : "Something went wrong while fetching your booking. Please try again."}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {authRequired ? (
            <Button asChild>
              <Link href={`/login?next=${encodeURIComponent(`/booking/${code}`)}`}>Sign in</Link>
            </Button>
          ) : (
            !notFound && <Button onClick={() => bookingQuery.refetch()}>Try again</Button>
          )}
          <WhatsAppButton variant="outline" message={`Hi Park Vega! I need help with booking ${code}.`}>
            Get help
          </WhatsAppButton>
        </div>
      </Centered>
    );
  }

  const tickets = ticketsQuery.data ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-3xl bg-deep p-6 text-hero-foreground sm:p-8">
        <StatusBanner
          booking={booking}
          onPay={payNow}
          paying={paying}
          payError={payError}
          paymentFailed={paymentFailed}
          timedOut={timedOut}
          onCheckAgain={checkAgain}
        />
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-hero-foreground/15 pt-5">
          <span className="text-xs font-bold uppercase text-hero-foreground/60">Booking reference</span>
          <span className="font-mono text-2xl font-bold tracking-wider">{booking.code}</span>
          <CopyReference code={booking.code} />
        </div>
        {booking.customer_id && (
          <p className="mt-2 text-sm text-hero-foreground/75">
            Customer ID <span className="font-mono font-semibold text-hero-foreground">{booking.customer_id}</span>
          </p>
        )}
      </div>

      <section aria-labelledby="details-title" className="mt-6 rounded-3xl border border-border bg-card p-6">
        <h2 id="details-title" className="text-lg font-semibold">Ticket details</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-muted-foreground">Visit date</dt>
            <dd className="font-semibold">{formatVisitDate(booking.visit_date)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Ticket</dt>
            <dd className="font-semibold">{booking.ticket_name ?? "Day ticket"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Guests</dt>
            <dd className="font-semibold">
              {guestSummary(booking)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Name</dt>
            <dd className="font-semibold">{booking.full_name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Total</dt>
            <dd className="font-semibold">{formatNaira(booking.total)}</dd>
          </div>
        </dl>
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-ocean-soft p-4 text-sm">
          <CalendarCheck className="mt-0.5 size-5 shrink-0 text-primary-ink" />
          <p>
            <span className="font-semibold">Ticket validity: </span>
            valid for one entry per guest on {formatVisitDate(booking.visit_date)}. Park Vega opens {OPEN_DAYS_LONG}, {OPEN_HOURS}.
          </p>
        </div>
      </section>

      {(booking.cabanas ?? 0) > 0 && (
        <section aria-labelledby="cabana-title" className="mt-6 rounded-3xl border border-border bg-card p-6">
          <h2 id="cabana-title" className="flex items-center gap-2 text-lg font-semibold">
            <Umbrella className="size-5 text-primary-ink" aria-hidden="true" /> Private cabana
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {booking.cabanas === 1 ? "1 cabana" : `${booking.cabanas} cabanas`} reserved for {formatVisitDate(booking.visit_date)}.
            {paid ? " Show your booking reference at guest services to be taken to your cabana." : ""}
          </p>
          {booking.cabana_total ? (
            <p className="mt-3 flex justify-between rounded-2xl border border-border p-3 text-sm font-bold">
              <span>Cabana total</span>
              <span>{formatNaira(booking.cabana_total)}</span>
            </p>
          ) : null}
        </section>
      )}

      {booking.food_order && booking.food_order.items.length > 0 && (
        <section aria-labelledby="food-title" className="mt-6 rounded-3xl border border-border bg-card p-6">
          <h2 id="food-title" className="flex items-center gap-2 text-lg font-semibold">
            <UtensilsCrossed className="size-5 text-primary-ink" aria-hidden="true" /> Food pre-order
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Order <span className="font-mono font-semibold text-foreground">{booking.food_order.code}</span> · pickup at
            the restaurant counter, {booking.food_order.pickup_time === "asap" ? "when you arrive" : slotLabel(booking.food_order.pickup_time)} on{" "}
            {formatVisitDate(booking.visit_date)}
          </p>
          <ul className="mt-4 divide-y divide-border rounded-2xl border border-border text-sm">
            {booking.food_order.items.map((item) => (
              <li key={item.name} className="flex justify-between gap-3 p-3">
                <span>{item.quantity} × {item.name}</span>
                <span className="font-semibold">{formatNaira(item.unit_price * item.quantity)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-3 p-3 font-bold">
              <span>Food total</span>
              <span>{formatNaira(booking.food_order.food_total)}</span>
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            {paid ? "Paid with your tickets. Show this order reference at the counter. " : ""}
            Cancellations are accepted up to {CANCEL_CUTOFF_HOURS} hours before pickup; all payments are valid for 3 months.
          </p>
        </section>
      )}

      {paid && (
        <section aria-labelledby="qr-title" className="mt-6">
          <h2 id="qr-title" className="text-lg font-semibold">Your tickets{tickets.length > 0 && ` (${tickets.length})`}</h2>
          {ticketsQuery.isPending ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading QR codes…
            </p>
          ) : tickets.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {tickets.map((ticket) => (
                <TicketQr key={ticket.id} ticket={ticket} />
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Your QR codes are on the way – they&apos;re also in your WhatsApp confirmation.
            </p>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <section className="rounded-3xl border border-border bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <DoorOpen className="size-5 text-primary-ink" /> Entry instructions
          </h2>
          <ol className="mt-4 grid gap-3 text-sm">
            {ENTRY_STEPS.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-3xl border border-border bg-card p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Shirt className="size-5 text-primary-ink" /> What to wear
          </h2>
          <ul className="mt-4 grid gap-2.5 text-sm">
            {WHAT_TO_WEAR.wear.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary-ink" /> {item}
              </li>
            ))}
            {WHAT_TO_WEAR.avoid.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <X className="mt-0.5 size-4 shrink-0 text-destructive" /> {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-6 rounded-3xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <MapPin className="size-5 text-primary-ink" /> Getting there
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          ParkVega Street, Ewuru Road, off the Benin–Asaba Expressway, Agbor, Delta State.
        </p>
        <div className="mt-5 flex flex-wrap gap-3 print:hidden">
          <Button asChild>
            <a href={MAPS_URL} target="_blank" rel="noopener noreferrer">
              <Navigation className="size-4" /> Navigate with Google Maps
            </a>
          </Button>
          <Button asChild variant="outline">
            <Link href="/directions-from-benin-asaba-warri-onitsha">Directions by city</Link>
          </Button>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="size-4" /> Print tickets
        </Button>
        <WhatsAppButton variant="outline" message={`Hi Park Vega! I have a question about booking ${booking.code}.`}>
          Questions? WhatsApp us
        </WhatsAppButton>
        <Button asChild variant="ghost">
          <Link href="/restaurants">Pre-order food for pickup</Link>
        </Button>
      </div>
    </div>
  );
}
