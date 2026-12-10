/**
 * Shared types for the ticket booking funnel.
 * Mirrors the funnel state machine defined in design Section 10.
 */

/** 1 Date · 2 Tickets · 3 Food (optional) · 4 Cabana (optional) · 5 Checkout */
export type FunnelStep = 1 | 2 | 3 | 4 | 5;

/** A dish added to the booking, picked up on the visit day. */
export interface FoodSelection {
  menuItemId: string;
  restaurantId: string;
  name: string;
  price: number;
  quantity: number;
}

/** Optional food pre-order, paid together with the tickets. */
export interface FoodAddOn {
  lines: FoodSelection[];
  /** Slot start, e.g. "13:00". */
  pickupTime: string;
  notes: string;
}

/** A per-product ticket selection with resolved unit prices. */
export interface TicketSelection {
  productId: string;
  name: string;
  /** Standard ticket (above 150 cm) quantity. */
  adultQty: number;
  /** Junior ticket (90 cm – 150 cm) quantity. */
  childQty: number;
  /** Toddler ticket (under 90 cm) quantity — always free. */
  infantQty: number;
  adultPrice: number;
  childPrice: number;
  infantPrice: number;
}

/** Guest contact details captured on the checkout step. */
export interface GuestDetails {
  fullName: string;
  whatsapp: string;
  email?: string;
}

export interface FunnelState {
  step: FunnelStep;
  visitDate: string | null; // YYYY-MM-DD
  selections: TicketSelection[];
  /** Null when the guest skipped food. */
  food: FoodAddOn | null;
  /** Private cabanas added for the visit day; 0 when skipped. */
  cabanas: number;
  guestDetails: GuestDetails | null;
  bookingCode: string | null;
  isSubmitting: boolean;
  error: string | null;
}
