"use client";

import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import { cart, MAX_QUANTITY, useCart } from "@/components/parkvega/food-order/cart-store";
import { ApiError, clientFetch } from "@/lib/api.client";
import { pickupDates } from "@/lib/food-preorder";
import { isApiId, stockLeft } from "@/lib/menu";
import type { MenuItem } from "@/types/api";

/**
 * Menus with each dish's stock for one pickup day. The API counts a daily
 * limit per dish per day (`GET /restaurants/:id/menu?date=`), so the menu is
 * fetched again whenever the guest picks another day. Against an API without
 * daily stock the date is ignored and `remaining` is absent: no caps apply.
 */

const MENU_KEY = "restaurant-menu";

function fetchDayMenu(restaurantId: string, date: string) {
  return clientFetch<MenuItem[]>(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?date=${encodeURIComponent(date)}`,
  );
}

/**
 * Each restaurant's menu for `date`, keyed by restaurant id. Until a day's
 * menu arrives (or if it can't be fetched), `fallback` is used: the menus
 * the page was rendered with.
 */
export function useDayMenus(
  restaurantIds: string[],
  date: string | null,
  fallback?: Record<string, MenuItem[]>,
): Record<string, MenuItem[]> {
  return useQueries({
    queries: restaurantIds.map((id) => ({
      queryKey: [MENU_KEY, id, date],
      queryFn: () => fetchDayMenu(id, date as string),
      // The built-in fallback menu has no stock to fetch.
      enabled: Boolean(date) && isApiId(id),
      staleTime: 30_000,
      retry: 1,
    })),
    combine: (results) =>
      Object.fromEntries(
        restaurantIds.map((id, index) => [id, results[index]?.data ?? fallback?.[id] ?? []]),
      ),
  });
}

/** Fetch every day's menu again, e.g. after the API said a dish sold out. */
export function useRefreshMenus() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries({ queryKey: [MENU_KEY] }), [queryClient]);
}

/** The API refused an order because a dish has run out for that day. */
export function isSoldOutError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.errorCode === "MENU_ITEM_SOLD_OUT";
}

/** Highest quantity the quantity picker offers for a dish on its menu's day. */
export function maxQuantity(item: MenuItem | undefined) {
  const left = item ? stockLeft(item) : null;
  return left === null ? MAX_QUANTITY : Math.min(MAX_QUANTITY, left);
}

/** Why a cart line can't be ordered as it stands on the chosen day, or null when it can. */
export function stockProblem(item: MenuItem | undefined, quantity: number): string | null {
  if (!item) return null;
  if (!item.active) return "Sold out for this day";
  const left = stockLeft(item);
  if (left !== null && quantity > left) return `Only ${left} left for this day`;
  return null;
}

const noopSubscribe = () => () => {};

/** False during the server render and hydration, true after: for values that depend on the clock. */
export function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/**
 * The pickup day for the food cart, shared by the menu and the checkout
 * drawer so both show the same day's stock. Kept with the cart; falls back to
 * the first day still taking orders.
 */
export function usePickupDate(extraOpenDates?: string[]) {
  const hydrated = useHydrated();
  const openDates = useMemo(() => (hydrated ? pickupDates(extraOpenDates) : []), [hydrated, extraOpenDates]);
  const { pickupDate: saved } = useCart();
  const pickupDate = saved && openDates.includes(saved) ? saved : (openDates[0] ?? "");
  return { openDates, pickupDate, setPickupDate: cart.setPickupDate };
}
