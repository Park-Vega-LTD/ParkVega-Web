"use client";

import { useQuery } from "@tanstack/react-query";
import { Ban, CheckCircle2, Clock, Loader2, ShoppingBag, UtensilsCrossed, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import {
  cart,
  cartCount,
  cartTotal,
  OPEN_FOOD_ORDER_EVENT,
  useCart,
  type CartLine,
  type PlacedOrder,
} from "@/components/parkvega/food-order/cart-store";
import { CustomerIdBadge, SignInPrompt } from "@/components/parkvega/account-gate";
import { maxQuantity, stockProblem, useDayMenus, usePickupDate, useRefreshMenus } from "@/components/parkvega/food-order/day-menu";
import { QuantityStepper } from "@/components/parkvega/food-order/quantity-stepper";
import { WhatsAppButton } from "@/components/parkvega/whatsapp-button";
import { WhatsAppIcon } from "@/components/parkvega/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { fullName, useResetSession, useSession } from "@/hooks/use-session";
import { clientFetch } from "@/lib/api.client";
import { PreorderNotice } from "@/components/parkvega/food-order/preorder-notice";
import { availableSlots, CANCEL_CUTOFF_HOURS, canCancel, PAYMENT_VALIDITY_MONTHS, slotLabel } from "@/lib/food-preorder";
import { normalizeNgPhone, whatsappUrl } from "@/lib/site";
import { formatNaira } from "@/lib/utils";
import { track } from "@/lib/analytics/events";
import { bookingTracking } from "@/lib/analytics/tracking-context";

function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayLabel(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const today = localIsoDate(new Date());
  const label = date.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });
  return iso === today ? `Today · ${label}` : label;
}

function timeLabel(value: string) {
  // Orders placed before slots existed may still say "asap".
  return value === "asap" ? "as soon as it's ready" : slotLabel(value);
}

function orderMessage(lines: CartLine[], details: Record<string, string>) {
  const items = lines.map((line) => `${line.quantity} × ${line.name} (${formatNaira(line.price * line.quantity)})`);
  return [
    "Hi Park Vega! I'd like to pre-order food for pickup.",
    "",
    ...items,
    `Total: ${formatNaira(cartTotal(lines))}`,
    "",
    `Name: ${details.name}`,
    `Pickup: ${dayLabel(details.pickupDate)}, ${timeLabel(details.pickupTime)}`,
    details.notes ? `Notes: ${details.notes}` : "",
  ]
    .filter((line, index, all) => line !== "" || all[index - 1] !== "")
    .join("\n");
}

type CreatedOrder = { id?: string; code?: string; total?: number; authorization_url?: string; customer_id?: string };

/** GET /api/food-orders/:code — payment progress of the visitor's own order. */
type FoodOrderStatus = {
  code: string;
  status: "placed" | "preparing" | "ready" | "collected" | "cancelled";
  payment_status: "counter" | "pending" | "paid" | "failed";
  total: number;
};

/** How often, and for how long, to check an online payment after checkout. */
const PAYMENT_POLL_MS = 5_000;
const PAYMENT_POLL_LIMIT_MS = 3 * 60_000;

type PaymentState = "counter" | "checking" | "paid" | "failed" | "slow" | "unknown" | "cancelled";

/**
 * Where an online order's payment stands, from the API (the provider's webhook
 * updates it). Polls while the payment is still pending. The gateway's own
 * `?status=` on the return URL only counts when it says the payer cancelled or
 * the charge failed, since only the API can confirm money was received.
 */
function usePaymentState(order: PlacedOrder): PaymentState {
  const gatewayStatus = (useSearchParams().get("status") ?? "").toLowerCase();
  // Stop polling after PAYMENT_POLL_LIMIT_MS and say it's taking a while.
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (order.payAtPickup) return;
    const timer = setTimeout(() => setTimedOut(true), PAYMENT_POLL_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [order.payAtPickup]);
  const query = useQuery<FoodOrderStatus>({
    queryKey: ["food-order", order.code],
    queryFn: () => clientFetch<FoodOrderStatus>(`/api/food-orders/${encodeURIComponent(order.code)}`),
    enabled: !order.payAtPickup,
    refetchInterval: (q) =>
      q.state.data?.payment_status === "pending" && !timedOut ? PAYMENT_POLL_MS : false,
    retry: 1,
  });

  if (order.cancelled) return "cancelled";
  if (order.payAtPickup) return "counter";
  const data = query.data;
  if (!data) return query.isError ? "unknown" : "checking";
  if (data.payment_status === "paid") return data.status === "cancelled" ? "cancelled" : "paid";
  if (data.payment_status === "failed" || data.status === "cancelled") return "failed";
  if (["cancelled", "failed"].includes(gatewayStatus)) return "failed";
  return timedOut ? "slow" : "checking";
}

const HEADINGS: Record<PaymentState, { title: string; icon: typeof CheckCircle2 }> = {
  counter: { title: "Order placed!", icon: CheckCircle2 },
  paid: { title: "Paid – order placed!", icon: CheckCircle2 },
  checking: { title: "Confirming your payment…", icon: Loader2 },
  slow: { title: "Still confirming your payment", icon: Clock },
  unknown: { title: "Order received", icon: Clock },
  failed: { title: "Payment didn't go through", icon: XCircle },
  cancelled: { title: "Order cancelled", icon: Ban },
};

/**
 * Cancel button for a confirmed order, shown while pickup is at least
 * CANCEL_CUTOFF_HOURS away. Asks once before cancelling; the API has the
 * final say and its message is shown when it refuses.
 */
function CancelOrder({ order }: { order: PlacedOrder }) {
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string>();

  if (!canCancel(order.pickupDate, order.pickupTime)) {
    return (
      <p className="text-xs text-muted-foreground">
        Pickup is less than {CANCEL_CUTOFF_HOURS} hours away, so this order can no longer be cancelled.
      </p>
    );
  }

  async function cancel() {
    setCancelling(true);
    setError(undefined);
    try {
      await clientFetch(`/api/food-orders/${encodeURIComponent(order.code)}/cancel`, { method: "POST" });
      cart.markLastOrderCancelled();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't cancel your order. Please try again.");
      setConfirming(false);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-2">
      {confirming ? (
        <div className="space-y-3 rounded-2xl border border-destructive/40 p-4">
          <p className="text-sm font-semibold">Cancel order {order.code}?</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="dark" onClick={cancel} disabled={cancelling}>
              {cancelling && <Loader2 className="size-4 animate-spin" />} Yes, cancel it
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={cancelling}>
              Keep my order
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" className="w-full" onClick={() => setConfirming(true)}>
          Cancel order
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">You can cancel up to {CANCEL_CUTOFF_HOURS} hours before pickup.</p>
    </div>
  );
}

function OrderConfirmation({ order, onNewOrder }: { order: PlacedOrder; onNewOrder: () => void }) {
  const payment = usePaymentState(order);
  const { title, icon: Icon } = HEADINGS[payment];
  const confirmed = payment === "paid" || payment === "counter";

  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <div className="rounded-3xl bg-deep p-6 text-hero-foreground">
        <Icon
          className={`size-9 ${payment === "failed" || payment === "cancelled" ? "text-destructive" : "text-secondary"} ${payment === "checking" ? "animate-spin" : ""}`}
        />
        <h3 className="mt-3 text-2xl font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-hero-foreground/75">
          Pickup {dayLabel(order.pickupDate)}, {timeLabel(order.pickupTime)}
        </p>
        <p className="mt-4 text-xs font-bold uppercase text-hero-foreground/60">Order reference</p>
        <p className="font-mono text-2xl font-bold tracking-wider">{order.code}</p>
      </div>
      <CustomerIdBadge id={order.customerId} />
      {confirmed && (
        <p className="text-sm">
          Show this reference at the restaurant counter to collect your food.
          {payment === "counter" && " Pay at the counter when you pick up."}
        </p>
      )}
      {payment === "checking" && (
        <p className="text-sm">This usually takes a few seconds. You can keep this page open.</p>
      )}
      {(payment === "slow" || payment === "unknown") && (
        <p className="text-sm">
          We haven&apos;t had confirmation from the payment provider yet. Once it arrives, your receipt is sent to
          WhatsApp and the kitchen starts on your order. If you were charged and get no receipt, message us with your
          order reference.
        </p>
      )}
      {payment === "cancelled" && (
        <p className="text-sm">
          The kitchen won&apos;t prepare this order.
          {order.payAtPickup
            ? " You hadn't paid, so there's nothing to refund."
            : ` We'll contact you about a refund or credit. Payments are valid for ${PAYMENT_VALIDITY_MONTHS} months.`}
        </p>
      )}
      {payment === "failed" && (
        <div className="space-y-3">
          <p className="text-sm">
            This order wasn&apos;t paid, so the kitchen won&apos;t prepare it. Your items are saved – try paying again.
            If you were charged, message us with your order reference.
          </p>
          <Button variant="ticket" size="lg" className="w-full" onClick={() => cart.retryLastOrder()}>
            Try again
          </Button>
        </div>
      )}
      <ul className="divide-y divide-border rounded-2xl border border-border text-sm">
        {order.lines.map((line) => (
          <li key={line.menuItemId} className="flex justify-between gap-3 p-3">
            <span>{line.quantity} × {line.name}</span>
            <span className="font-semibold">{formatNaira(line.price * line.quantity)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-3 p-3 font-bold">
          <span>Total</span>
          <span>{formatNaira(order.total)}</span>
        </li>
      </ul>
      {confirmed && <CancelOrder order={order} />}
      <div className="flex flex-wrap gap-3">
        <WhatsAppButton variant="outline" message={`Hi Park Vega! Question about food order ${order.code}.`}>
          Questions?
        </WhatsAppButton>
        <Button variant="ghost" onClick={onNewOrder}>
          Start a new order
        </Button>
      </div>
    </div>
  );
}

export function FoodOrderSheet({ extraOpenDates }: { extraOpenDates?: string[] }) {
  const { lines, lastOrder } = useCart();
  const { user, isLoading: sessionLoading } = useSession();
  const resetSession = useResetSession();
  // Back from logging in or signing up (`?order=resume`), or from the payment
  // page (`?order=placed`): reopen the order.
  const orderParam = useSearchParams().get("order");
  const [open, setOpen] = useState(orderParam === "resume" || orderParam === "placed");
  const [sending, setSending] = useState(false);
  const [phoneError, setPhoneError] = useState<string>();
  const [emailError, setEmailError] = useState<string>();
  const [whatsappFallback, setWhatsappFallback] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string>();
  // The pickup day is shared with the menu, which shows that day's stock.
  const { openDates, pickupDate, setPickupDate } = usePickupDate(extraOpenDates);
  const restaurantIds = useMemo(() => Array.from(new Set(lines.map((line) => line.restaurantId))), [lines]);
  const dayMenus = useDayMenus(restaurantIds, pickupDate || null);
  const itemsById = useMemo(() => new Map(Object.values(dayMenus).flat().map((item) => [item.id, item])), [dayMenus]);
  const refreshMenus = useRefreshMenus();
  const slots = pickupDate ? availableSlots(pickupDate) : [];
  const [pickupTime, setPickupTime] = useState(() => slots[0]?.value ?? "");
  // Keep the chosen slot valid when the day changes (or the clock passes the cutoff).
  const chosenTime = slots.some((slot) => slot.value === pickupTime) ? pickupTime : (slots[0]?.value ?? "");

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_FOOD_ORDER_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FOOD_ORDER_EVENT, onOpen);
  }, []);

  const count = cartCount(lines);
  const total = cartTotal(lines);
  const showConfirmation = lines.length === 0 && lastOrder !== null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    // Re-check the 12-hour lead time: the drawer may have been open a while.
    if (!availableSlots(details.pickupDate).some((slot) => slot.value === details.pickupTime)) {
      setOrderError("That pickup slot is now less than 12 hours away. Please choose a later slot.");
      return;
    }
    const whatsapp = normalizeNgPhone(details.whatsapp ?? "");
    if (!whatsapp) {
      setPhoneError("Enter a valid Nigerian WhatsApp number, e.g. 0802 444 0445");
      return;
    }
    setPhoneError(undefined);
    // Email is required: it's how the park asks guests for feedback.
    const email = (details.email ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError(email ? "Enter a valid email address." : "Enter your email address.");
      return;
    }
    setEmailError(undefined);
    setOrderError(undefined);
    setSending(true);

    try {
      const res = await fetch("/api/food-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: details.name,
          phone: whatsapp,
          whatsapp,
          email,
          pickup_date: details.pickupDate,
          pickup_time: details.pickupTime,
          notes: details.notes || undefined,
          items: lines.map((line) => ({
            menu_item_id: line.menuItemId,
            restaurant_id: line.restaurantId,
            quantity: line.quantity,
          })),
          redirect_url: `${window.location.origin}/restaurants?order=placed`,
          tracking: bookingTracking(),
        }),
      });
      // Session expired since the drawer opened: show the sign-in prompt again.
      if (res.status === 401) {
        resetSession();
        return;
      }
      if (!res.ok) {
        // A problem with the order itself (sold out, closed date, time passed…):
        // show the API's reason so the visitor can fix it. Only server or
        // network failures fall back to WhatsApp.
        if (res.status < 500) {
          const problem = (await res.json().catch(() => null)) as { message?: string; errorCode?: string } | null;
          // A dish ran out for that day: show what's left now.
          if (problem?.errorCode === "MENU_ITEM_SOLD_OUT") void refreshMenus();
          if (problem?.message) {
            setOrderError(problem.message);
            return;
          }
        }
        throw new Error(`Order failed (${res.status})`);
      }
      const body = await res.json();
      const created: CreatedOrder = body?.data ?? body;
      track({
        name: "food_order_placed",
        value: Number(created.total ?? total) || 0,
        item_count: count,
        payment_mode: created.authorization_url ? "online" : "counter",
      });
      cart.placed({
        code: created.code ?? created.id ?? "—",
        total: created.total ?? total,
        pickupDate: details.pickupDate,
        pickupTime: details.pickupTime,
        lines,
        payAtPickup: !created.authorization_url,
        customerId: created.customer_id ?? user?.customer_id ?? null,
      });
      // When the backend takes payment online it returns a checkout URL.
      if (created.authorization_url) window.location.href = created.authorization_url;
    } catch {
      // Ordering isn't available yet (or failed): hand the order to WhatsApp
      // so it still reaches the restaurant.
      setWhatsappFallback(orderMessage(lines, details));
    } finally {
      setSending(false);
    }
  }

  if (count === 0 && !lastOrder) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={showConfirmation ? `View food order ${lastOrder.code}` : `View food order: ${count} item${count === 1 ? "" : "s"}, ${formatNaira(total)}`}
        className="fixed bottom-20 left-3 right-20 z-40 flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-deep px-5 text-hero-foreground shadow-2xl md:bottom-6 md:left-auto md:right-24 md:w-96 lg:hidden"
      >
        {showConfirmation ? (
          <>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2 className="size-5 text-secondary" /> Order {lastOrder.code}
            </span>
            <span className="text-sm text-hero-foreground/75">View</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-2 whitespace-nowrap font-semibold">
              <ShoppingBag className="size-5 shrink-0 text-secondary" />
              {count} · <span className="font-display">{formatNaira(total)}</span>
            </span>
            <span className="whitespace-nowrap text-sm font-bold text-secondary">View order</span>
          </>
        )}
      </button>

      <Sheet open={open} onOpenChange={(next) => { setOpen(next); if (!next) setWhatsappFallback(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="text-left">
            <SheetTitle className="flex items-center gap-2 text-2xl">
              <UtensilsCrossed className="size-6 text-primary-ink" /> Your food order
            </SheetTitle>
            <SheetDescription>Pre-order now, pick up in person at the restaurant counter.</SheetDescription>
          </SheetHeader>

          <div className="mt-6">
            {showConfirmation ? (
              <OrderConfirmation order={lastOrder} onNewOrder={() => { cart.dismissLastOrder(); setOpen(false); }} />
            ) : whatsappFallback ? (
              <div className="space-y-4 text-center" role="status">
                <WhatsAppIcon className="mx-auto size-12 text-whatsapp" />
                <h3 className="text-xl font-semibold">Send your order on WhatsApp</h3>
                <p className="text-sm text-muted-foreground">
                  Online ordering is busy right now. Tap below to send your order to the restaurant on WhatsApp – it&apos;s already written for you.
                </p>
                <Button asChild size="lg" className="w-full bg-whatsapp text-white hover:bg-whatsapp/90">
                  <a href={whatsappUrl(whatsappFallback)} target="_blank" rel="noopener noreferrer">
                    <WhatsAppIcon className="size-5" /> Send order on WhatsApp
                  </a>
                </Button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {lines.map((line) => {
                    const item = itemsById.get(line.menuItemId);
                    const problem = stockProblem(item, line.quantity);
                    return (
                      <li key={line.menuItemId} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="font-semibold">{line.name}</p>
                          <p className="text-sm text-muted-foreground">{formatNaira(line.price * line.quantity)}</p>
                          {problem && <p className="text-xs font-bold text-destructive">{problem}</p>}
                        </div>
                        <QuantityStepper
                          name={line.name}
                          quantity={line.quantity}
                          max={maxQuantity(item)}
                          onChange={(next) => cart.setQuantity(line, next)}
                        />
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-2 flex justify-between border-t border-border pt-4 text-lg font-bold">
                  <span>Total</span>
                  <span>{formatNaira(total)}</span>
                </div>

                {sessionLoading ? (
                  <p className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
                    <Loader2 className="size-4 animate-spin" /> Checking your account…
                  </p>
                ) : !user ? (
                  <div className="mt-6">
                    <SignInPrompt
                      title="Sign in to order food"
                      text="Food orders are linked to your Park Vega account so the restaurant can reach you. Your cart is saved."
                      next="/restaurants?order=resume"
                    />
                  </div>
                ) : (
                <form onSubmit={onSubmit} className="mt-6 grid gap-4">
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
                    <span>
                      Ordering as <span className="font-semibold">{fullName(user)}</span>
                    </span>
                    <CustomerIdBadge id={user.customer_id} className="bg-card" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="food-name">Your name</Label>
                    <Input id="food-name" name="name" required autoComplete="name" defaultValue={fullName(user)} className="h-12 text-base md:text-base" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="food-whatsapp">WhatsApp number</Label>
                    <Input
                      id="food-whatsapp"
                      name="whatsapp"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      placeholder="0802 444 0445"
                      defaultValue={user.phone_number ?? ""}
                      aria-invalid={phoneError ? true : undefined}
                      className="h-12 text-base md:text-base"
                    />
                    {phoneError && <p className="text-xs font-semibold text-destructive">{phoneError}</p>}
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="food-email">Email</Label>
                    <Input
                      id="food-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      defaultValue={user.email}
                      aria-invalid={emailError ? true : undefined}
                      className="h-12 text-base md:text-base"
                    />
                    {emailError && <p className="text-xs font-semibold text-destructive">{emailError}</p>}
                  </div>
                  <PreorderNotice />
                  <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                    <div className="grid gap-2">
                      <Label htmlFor="food-date">Pickup day</Label>
                      <select
                        id="food-date"
                        name="pickupDate"
                        required
                        value={pickupDate}
                        onChange={(event) => setPickupDate(event.target.value)}
                        className="h-12 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base"
                      >
                        {openDates.map((date) => (
                          <option key={date} value={date}>{dayLabel(date)}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="food-time">Pickup slot</Label>
                      <select
                        id="food-time"
                        name="pickupTime"
                        required
                        value={chosenTime}
                        onChange={(event) => setPickupTime(event.target.value)}
                        className="h-12 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base"
                      >
                        {slots.map((slot) => (
                          <option key={slot.value} value={slot.value}>{slot.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="food-notes">
                      Notes <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Textarea id="food-notes" name="notes" rows={2} placeholder="Allergies, no pepper, extra sauce…" className="text-base md:text-base" />
                  </div>
                  {orderError && (
                    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {orderError}
                    </p>
                  )}
                  <Button type="submit" variant="ticket" size="lg" disabled={sending || lines.length === 0}>
                    {sending && <Loader2 className="size-5 animate-spin" />}
                    Pay {formatNaira(total)}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    You&apos;ll pay securely online. Pickup in person only; your order reference is sent to WhatsApp.
                    Cancel up to {CANCEL_CUTOFF_HOURS} hours before pickup.
                  </p>
                </form>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
