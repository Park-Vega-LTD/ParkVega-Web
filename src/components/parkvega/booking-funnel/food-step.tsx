"use client";

import * as React from "react";
import { Plus, UtensilsCrossed } from "lucide-react";
import Image from "next/image";

import { MAX_QUANTITY } from "@/components/parkvega/food-order/cart-store";
import { maxQuantity, stockProblem, useDayMenus } from "@/components/parkvega/food-order/day-menu";
import { CategoryIcon } from "@/components/parkvega/food-order/menu-app";
import { PreorderNotice } from "@/components/parkvega/food-order/preorder-notice";
import { QuantityStepper } from "@/components/parkvega/food-order/quantity-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { availableSlots, PREORDER_LEAD_HOURS } from "@/lib/food-preorder";
import { cloudinaryLoader, isCloudinaryUrl } from "@/lib/cloudinary";
import { isMenuPhoto, lowStockLabel } from "@/lib/menu";
import { cn, formatNaira } from "@/lib/utils";
import type { MenuItem, Restaurant } from "@/types/api";
import type { FoodAddOn, FoodSelection } from "./types";

export type FunnelMenu = { restaurant: Restaurant; items: MenuItem[] };

interface FoodStepProps {
  visitDate: string;
  menus: FunnelMenu[];
  food: FoodAddOn | null;
  /** Continue to checkout with this food, or null to skip. */
  onNext: (food: FoodAddOn | null) => void;
  onBack: () => void;
}

/**
 * Optional step 3: pre-order food for pickup on the visit day, paid with the
 * tickets. Slots under PREORDER_LEAD_HOURS away aren't offered; when none is
 * left for the visit date the step only explains why and lets the guest go on.
 */
export function FoodStep({ visitDate, menus, food, onNext, onBack }: FoodStepProps) {
  const slots = React.useMemo(() => availableSlots(visitDate), [visitDate]);
  const [lines, setLines] = React.useState<FoodSelection[]>(food?.lines ?? []);
  const [pickupTime, setPickupTime] = React.useState(food?.pickupTime ?? "");
  const [notes, setNotes] = React.useState(food?.notes ?? "");
  const [restaurantId, setRestaurantId] = React.useState(menus[0]?.restaurant.id);

  const chosenTime = slots.some((slot) => slot.value === pickupTime) ? pickupTime : (slots[0]?.value ?? "");
  const current = menus.find((menu) => menu.restaurant.id === restaurantId) ?? menus[0];
  // Dish stock is counted per day, so show what's left on the visit date.
  const restaurantIds = React.useMemo(() => menus.map((menu) => menu.restaurant.id), [menus]);
  const pageMenus = React.useMemo(() => Object.fromEntries(menus.map((menu) => [menu.restaurant.id, menu.items])), [menus]);
  const dayMenus = useDayMenus(restaurantIds, visitDate, pageMenus);
  const itemsById = React.useMemo(() => new Map(Object.values(dayMenus).flat().map((item) => [item.id, item])), [dayMenus]);
  const shown = current ? (dayMenus[current.restaurant.id] ?? []) : [];
  const categories = Array.from(new Set(shown.map((item) => item.category)));
  // Lines picked for another date, or before stock ran low, may be more than is left.
  const problems = lines
    .map((line) => ({ line, problem: stockProblem(itemsById.get(line.menuItemId), line.quantity) }))
    .filter((entry): entry is { line: FoodSelection; problem: string } => entry.problem !== null);
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  function setQuantity(item: MenuItem, quantity: number) {
    if (!current) return;
    const clamped = Math.max(0, Math.min(MAX_QUANTITY, quantity));
    setLines((prev) => {
      const others = prev.filter((line) => line.menuItemId !== item.id);
      if (clamped === 0) return others;
      const existing = prev.find((line) => line.menuItemId === item.id);
      return existing
        ? prev.map((line) => (line.menuItemId === item.id ? { ...line, quantity: clamped } : line))
        : [...prev, { menuItemId: item.id, restaurantId: current.restaurant.id, name: item.name, price: item.price, quantity: clamped }];
    });
  }

  const canOrder = slots.length > 0 && menus.length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-2xl">
          <UtensilsCrossed className="size-6 text-primary-ink" aria-hidden="true" /> Add food? <span className="text-base font-normal text-muted-foreground">(optional)</span>
        </CardTitle>
        <CardDescription>
          Pre-order meals and drinks for your visit day, pay together with your tickets and collect them at the
          restaurant counter in your chosen slot.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!canOrder ? (
          <p className="rounded-2xl bg-muted p-4 text-sm">
            {menus.length === 0
              ? "Food pre-orders aren't available online right now. You can buy food at the restaurant during your visit."
              : `Food must be pre-ordered at least ${PREORDER_LEAD_HOURS} hours before pickup, so it's too late to pre-order for this visit date. You can buy food at the restaurant on the day.`}
          </p>
        ) : (
          <>
            <PreorderNotice />

            {menus.length > 1 && (
              <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Restaurants">
                {menus.map(({ restaurant }) => (
                  <button
                    key={restaurant.id}
                    type="button"
                    role="tab"
                    aria-selected={restaurant.id === current?.restaurant.id}
                    onClick={() => setRestaurantId(restaurant.id)}
                    className={cn(
                      "shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition-colors",
                      restaurant.id === current?.restaurant.id ? "bg-deep text-hero-foreground" : "bg-muted hover:bg-muted/70",
                    )}
                  >
                    {restaurant.name}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-[28rem] space-y-6 overflow-y-auto pr-1">
              {categories.map((category) => (
                <section key={category} aria-label={category}>
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{category}</h3>
                  <ul className="mt-2 divide-y divide-border rounded-2xl border border-border">
                    {shown
                      .filter((item) => item.category === category)
                      .map((item) => {
                        const quantity = lines.find((line) => line.menuItemId === item.id)?.quantity ?? 0;
                        const soldOut = !item.active;
                        const lowStock = lowStockLabel(item);
                        return (
                          <li key={item.id} className={cn("flex items-center gap-3 p-3", soldOut && "text-muted-foreground")}>
                            <div className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                              {isMenuPhoto(item.image_url) ? (
                                <Image
                                  src={item.image_url}
                                  alt=""
                                  fill
                                  sizes="56px"
                                  loader={isCloudinaryUrl(item.image_url) ? cloudinaryLoader : undefined}
                                  className={cn("object-cover", soldOut && "opacity-60 grayscale")}
                                />
                              ) : (
                                <div className="grid h-full place-items-center text-muted-foreground" aria-hidden="true">
                                  <CategoryIcon category={item.category} className="size-6" strokeWidth={1.5} />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold leading-snug">{item.name}</p>
                              <p className="text-sm text-muted-foreground">
                                <span className={cn(soldOut && "line-through")}>{formatNaira(item.price)}</span>
                                {lowStock && <span className="ml-2 font-bold text-destructive">{lowStock}</span>}
                              </p>
                            </div>
                            {soldOut && quantity > 0 ? (
                              <button
                                type="button"
                                onClick={() => setQuantity(item, 0)}
                                className="min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-primary-ink hover:bg-muted"
                              >
                                Remove
                              </button>
                            ) : soldOut ? (
                              <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-extrabold uppercase tracking-wider">Sold out</span>
                            ) : quantity > 0 ? (
                              <QuantityStepper name={item.name} quantity={quantity} max={maxQuantity(item)} onChange={(next) => setQuantity(item, next)} />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setQuantity(item, 1)}
                                aria-label={`Add ${item.name}`}
                                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-secondary px-4 text-sm font-bold text-secondary-foreground transition-colors hover:bg-secondary-hover"
                              >
                                <Plus className="size-4" aria-hidden="true" /> Add
                              </button>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                </section>
              ))}
            </div>

            {problems.length > 0 && (
              <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                <p className="font-semibold">Some dishes have run out for your visit date. Lower or remove them to continue:</p>
                <ul className="mt-1 list-disc pl-5">
                  {problems.map(({ line, problem }) => (
                    <li key={line.menuItemId}>{line.name} × {line.quantity}: {problem.toLowerCase()}</li>
                  ))}
                </ul>
              </div>
            )}

            {count > 0 && (
              <div className="grid gap-4 rounded-2xl border border-border p-4">
                <div className="flex justify-between text-base font-semibold">
                  <span>Food · {count} item{count === 1 ? "" : "s"}</span>
                  <span>{formatNaira(total)}</span>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="funnel-food-slot">Pickup slot on your visit day</Label>
                  <select
                    id="funnel-food-slot"
                    value={chosenTime}
                    onChange={(event) => setPickupTime(event.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-background px-3 text-base"
                  >
                    {slots.map((slot) => (
                      <option key={slot.value} value={slot.value}>{slot.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="funnel-food-notes">
                    Notes for the kitchen <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Textarea
                    id="funnel-food-notes"
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Allergies, no pepper, extra sauce…"
                    className="text-base"
                  />
                </div>
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onBack}>
            Back
          </Button>
          <div className="flex flex-wrap gap-3">
            {count > 0 && canOrder ? (
              <>
                <Button type="button" variant="outline" onClick={() => onNext(null)}>
                  Skip food
                </Button>
                <Button
                  type="button"
                  variant="ticket"
                  size="lg"
                  disabled={problems.length > 0}
                  onClick={() => onNext({ lines, pickupTime: chosenTime, notes: notes.trim() })}
                >
                  Continue with food
                </Button>
              </>
            ) : (
              <Button type="button" variant="ticket" size="lg" onClick={() => onNext(null)}>
                {canOrder ? "Skip food" : "Continue"}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
