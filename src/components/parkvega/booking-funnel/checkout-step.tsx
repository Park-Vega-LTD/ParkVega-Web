"use client";

import * as React from "react";
import { format } from "date-fns";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { WhatsAppIcon } from "@/components/parkvega/whatsapp-icon";
import { isSoldOutError, useRefreshMenus } from "@/components/parkvega/food-order/day-menu";
import { clientFetch } from "@/lib/api.client";
import { normalizeNgPhone } from "@/lib/site";
import { formatNaira } from "@/lib/utils";
import type { Booking } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { availableSlots, CANCEL_CUTOFF_HOURS, slotLabel } from "@/lib/food-preorder";
import { CABANA_PRICE } from "@/lib/cabana";
import type { FoodAddOn, GuestDetails, TicketSelection } from "./types";
import { itemsCount, itemsValue, ticketItems, track } from "@/lib/analytics/events";
import { bookingTracking, type BookingTracking } from "@/lib/analytics/tracking-context";

/** Fallback shown when the REST API returns no usable error message (Req 6.6). */
const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

// Name, WhatsApp number and email. Email is required: it's how the park asks guests for feedback after the visit.
const guestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  whatsapp: z
    .string()
    .refine((value) => normalizeNgPhone(value) !== null, "Enter a valid Nigerian WhatsApp number, e.g. 0802 444 0445."),
  email: z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address.").max(255),
});

type GuestFormValues = z.infer<typeof guestSchema>;

/** Payload sent to POST /bookings via the BFF proxy. */
interface CreateBookingPayload {
  visit_date: string;
  full_name: string;
  /** E.164 WhatsApp number; confirmations are sent here. */
  phone: string;
  whatsapp: string;
  email: string;
  items: Array<{
    ticket_product_id: string;
    adults: number;
    children: number;
    /** Toddlers under 90 cm; free. */
    infants: number;
  }>;
  /** Optional food add-on, picked up on the visit date and paid with the tickets. */
  food_items?: Array<{ menu_item_id: string; restaurant_id: string; quantity: number }>;
  food_pickup_time?: string;
  food_notes?: string;
  /** Private cabanas for the visit day; priced by the backend. */
  cabanas?: number;
  /** Analytics context (consent, GA and TikTok ids); no personal details. */
  tracking?: BookingTracking;
}

/** Response from POST /api/payments/initiate. */
interface InitiatePaymentResponse {
  authorization_url: string;
  payment_id: string;
}

interface CheckoutStepProps {
  visitDate: string;
  selections: TicketSelection[];
  /** Food added on step 3, or null. */
  food: FoodAddOn | null;
  /** Cabanas added on step 4; 0 when skipped. */
  cabanas: number;
  /** Previously-entered guest details, restored when navigating back. */
  guestDetails: GuestDetails | null;
  /** Returns to the previous step. */
  onBack: () => void;
  /** Returns to the food step, e.g. after a dish sold out. */
  onEditFood: () => void;
}

/** Compute the subtotal for a single selection line. */
function lineTotal(sel: TicketSelection): number {
  return (
    sel.adultQty * sel.adultPrice +
    sel.childQty * sel.childPrice +
    sel.infantQty * sel.infantPrice
  );
}

export function CheckoutStep({
  visitDate,
  selections,
  food,
  cabanas,
  guestDetails,
  onBack,
  onEditFood,
}: CheckoutStepProps) {
  const [formError, setFormError] = React.useState<string | null>(null);
  const [foodSoldOut, setFoodSoldOut] = React.useState(false);
  const refreshMenus = useRefreshMenus();
  const [redirecting, setRedirecting] = React.useState(false);

  const ticketTotal = React.useMemo(
    () => selections.reduce((sum, sel) => sum + lineTotal(sel), 0),
    [selections],
  );
  const foodLines = food?.lines ?? [];
  const foodTotal = foodLines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const cabanaTotal = cabanas * CABANA_PRICE;
  const total = ticketTotal + foodTotal + cabanaTotal;

  const analyticsItems = React.useMemo(() => ticketItems(selections), [selections]);

  // Analytics: the visitor reached checkout with these tickets (once per visit to this step).
  React.useEffect(() => {
    track({
      name: "begin_checkout",
      visit_date: visitDate,
      value: itemsValue(analyticsItems),
      items: analyticsItems,
      ticket_count: itemsCount(analyticsItems),
    });
  }, [visitDate, analyticsItems]);

  const form = useForm<GuestFormValues>({
    resolver: zodResolver(guestSchema),
    defaultValues: {
      fullName: guestDetails?.fullName ?? "",
      whatsapp: guestDetails?.whatsapp ?? "",
      email: guestDetails?.email ?? "",
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: GuestFormValues) => {
      // The 12-hour pre-order cutoff may have passed while the guest was filling in the form.
      if (food && foodLines.length > 0 && !availableSlots(visitDate).some((slot) => slot.value === food.pickupTime)) {
        throw new Error("Your food pickup slot is now less than 12 hours away. Go back and choose a later slot, or remove the food.");
      }
      // 1. Create the booking via the BFF data proxy (Requirement 6.5).
      const whatsapp = normalizeNgPhone(values.whatsapp) as string;
      const payload: CreateBookingPayload = {
        visit_date: visitDate,
        full_name: values.fullName,
        phone: whatsapp,
        whatsapp,
        email: values.email,
        items: selections.map((sel) => ({
          ticket_product_id: sel.productId,
          adults: sel.adultQty,
          children: sel.childQty,
          // Sent separately: counted as children they'd be charged the Junior price.
          infants: sel.infantQty,
        })),
        ...(food && foodLines.length > 0
          ? {
              food_items: foodLines.map((line) => ({
                menu_item_id: line.menuItemId,
                restaurant_id: line.restaurantId,
                quantity: line.quantity,
              })),
              food_pickup_time: food.pickupTime,
              ...(food.notes ? { food_notes: food.notes } : {}),
            }
          : {}),
        ...(cabanas > 0 ? { cabanas } : {}),
        tracking: bookingTracking(),
      };

      let booking: Booking;
      try {
        booking = await clientFetch<Booking>("/api/bookings", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } catch (error) {
        track({ name: "checkout_error", step: "create_booking" });
        throw error;
      }

      // 2. Initiate payment via the BFF Route Handler (Requirements 7.1, 7.4).
      try {
        return await clientFetch<InitiatePaymentResponse>(
          "/api/payments/initiate",
          {
            method: "POST",
            body: JSON.stringify({ bookingId: booking.id }),
          },
        );
      } catch (error) {
        track({ name: "checkout_error", step: "start_payment" });
        throw error;
      }
    },
    onSuccess: (payment) => {
      track({
        name: "add_payment_info",
        visit_date: visitDate,
        value: itemsValue(analyticsItems),
        items: analyticsItems,
        payment_type: "online_gateway",
      });
      // Redirect the browser to the Flutterwave hosted payment page. The short
      // wait lets GTM send the event before the page unloads; the form stays
      // disabled meanwhile so it can't be sent twice.
      setRedirecting(true);
      window.setTimeout(() => {
        window.location.href = payment.authorization_url;
      }, 150);
    },
    onError: (error) => {
      // A dish ran out for the visit date: the food step shows what's left once the menu is fetched again.
      const soldOut = isSoldOutError(error);
      setFoodSoldOut(soldOut);
      if (soldOut) void refreshMenus();
      // Display the REST API error message, or a fallback (Requirement 6.6).
      const message =
        error instanceof Error && error.message
          ? error.message
          : GENERIC_ERROR_MESSAGE;
      setFormError(message);
    },
  });

  function onSubmit(values: GuestFormValues) {
    setFormError(null);
    setFoodSoldOut(false);
    mutation.mutate(values);
  }

  const isSubmitting = mutation.isPending || redirecting;

  const prettyDate = React.useMemo(() => {
    const [year, month, day] = visitDate.split("-").map(Number);
    if (!year || !month || !day) return visitDate;
    return format(new Date(year, month - 1, day), "EEEE, d MMMM yyyy");
  }, [visitDate]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-2xl">Review &amp; checkout</CardTitle>
        <CardDescription>
          No account needed – just your name, WhatsApp number and email. Your
          tickets are sent to WhatsApp and email.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        {/* Booking summary (Requirement 6.5) */}
        <section aria-labelledby="summary-heading" className="space-y-3">
          <h3 id="summary-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Your order
          </h3>
          <div className="rounded-lg border p-4 text-sm">
            <div className="flex justify-between pb-3">
              <span className="text-muted-foreground">Visit date</span>
              <span className="font-medium">{prettyDate}</span>
            </div>
            <div className="space-y-2 border-t pt-3">
              {selections.map((sel) => (
                <div key={sel.productId} className="space-y-1">
                  <p className="font-medium">{sel.name}</p>
                  {sel.adultQty > 0 ? (
                    <div className="flex justify-between text-muted-foreground">
                      <span>
                        Standard × {sel.adultQty} ({formatNaira(sel.adultPrice)} each)
                      </span>
                      <span>{formatNaira(sel.adultQty * sel.adultPrice)}</span>
                    </div>
                  ) : null}
                  {sel.childQty > 0 ? (
                    <div className="flex justify-between text-muted-foreground">
                      <span>
                        Junior × {sel.childQty} ({formatNaira(sel.childPrice)} each)
                      </span>
                      <span>{formatNaira(sel.childQty * sel.childPrice)}</span>
                    </div>
                  ) : null}
                  {sel.infantQty > 0 ? (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Toddler × {sel.infantQty} (Free)</span>
                      <span>{formatNaira(0)}</span>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            {foodLines.length > 0 && food ? (
              <div className="mt-3 space-y-1 border-t pt-3">
                <p className="font-medium">Food pre-order</p>
                <p className="text-muted-foreground">Pickup at the restaurant counter, {slotLabel(food.pickupTime)} on your visit day</p>
                {foodLines.map((line) => (
                  <div key={line.menuItemId} className="flex justify-between text-muted-foreground">
                    <span>{line.name} × {line.quantity}</span>
                    <span>{formatNaira(line.price * line.quantity)}</span>
                  </div>
                ))}
                {food.notes ? <p className="text-muted-foreground">Notes: {food.notes}</p> : null}
              </div>
            ) : null}
            {cabanas > 0 ? (
              <div className="mt-3 space-y-1 border-t pt-3">
                <p className="font-medium">Private cabana</p>
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    Cabana × {cabanas} ({formatNaira(CABANA_PRICE)} each)
                  </span>
                  <span>{formatNaira(cabanaTotal)}</span>
                </div>
              </div>
            ) : null}
            <div className="mt-3 flex justify-between border-t pt-3 text-base font-semibold">
              <span>Total</span>
              <span>{formatNaira(total)}</span>
            </div>
            <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
              Valid for entry on your visit date. Park Vega opens 11am – 6pm.
              {foodLines.length > 0
                ? ` Food can be cancelled up to ${CANCEL_CUTOFF_HOURS} hours before pickup; all payments are valid for 3 months.`
                : null}
            </p>
          </div>
        </section>

        {/* Guest details form (Requirement 6.5) */}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="name"
                      placeholder="Ada Okafor"
                      disabled={isSubmitting}
                      className="h-12 text-base"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="whatsapp"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-1.5">
                    <WhatsAppIcon className="size-4 text-whatsapp" /> WhatsApp number
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="0802 444 0445"
                      disabled={isSubmitting}
                      className="h-12 text-base"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Email
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      disabled={isSubmitting}
                      className="h-12 text-base"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {formError ? (
              <div role="alert" className="space-y-2 text-sm font-medium text-destructive">
                <p>{formError}</p>
                {foodSoldOut ? (
                  <Button type="button" variant="outline" size="sm" onClick={onEditFood}>
                    Change food
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-4 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={onBack}
                disabled={isSubmitting}
              >
                Back
              </Button>
              <Button type="submit" variant="ticket" size="lg" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Processing…
                  </>
                ) : (
                  `Pay ${formatNaira(total)}`
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
