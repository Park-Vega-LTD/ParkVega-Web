"use client";

import * as React from "react";
import { Check, Plus, Umbrella } from "lucide-react";

import { QuantityStepper } from "@/components/parkvega/food-order/quantity-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CABANA_PRICE, MAX_CABANAS } from "@/lib/cabana";
import { CABANA_FEATURES } from "@/lib/services-content";
import { formatNaira } from "@/lib/utils";

interface CabanaStepProps {
  /** Cabanas chosen earlier, restored when navigating back. */
  cabanas: number;
  /** Continue to checkout with this many cabanas (0 to skip). */
  onNext: (cabanas: number) => void;
  onBack: () => void;
}

/**
 * Optional step 4: reserve a private cabana for the visit day, paid together
 * with the tickets. Kept apart from food: it's a service, not a menu item.
 */
export function CabanaStep({ cabanas, onNext, onBack }: CabanaStepProps) {
  const [count, setCount] = React.useState(cabanas);
  const total = count * CABANA_PRICE;

  function setQuantity(next: number) {
    setCount(Math.max(0, Math.min(MAX_CABANAS, next)));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-2xl">
          <Umbrella className="size-6 text-primary-ink" aria-hidden="true" /> Add a cabana?{" "}
          <span className="text-base font-normal text-muted-foreground">(optional)</span>
        </CardTitle>
        <CardDescription>
          A private, shaded base for your group all day, reserved for your visit date and paid together with your
          tickets.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-2xl border border-border p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold leading-snug">Private cabana</p>
              <p className="text-sm text-muted-foreground">{formatNaira(CABANA_PRICE)} for the day</p>
            </div>
            {count > 0 ? (
              <QuantityStepper name="cabana" quantity={count} max={MAX_CABANAS} onChange={setQuantity} />
            ) : (
              <button
                type="button"
                onClick={() => setQuantity(1)}
                aria-label="Add a cabana"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-secondary px-4 text-sm font-bold text-secondary-foreground transition-colors hover:bg-secondary-hover"
              >
                <Plus className="size-4" aria-hidden="true" /> Add
              </button>
            )}
          </div>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {CABANA_FEATURES.map((feature) => (
              <li key={feature} className="flex items-center gap-2 text-muted-foreground">
                <Check className="size-4 shrink-0 text-primary-ink" aria-hidden="true" /> {feature}
              </li>
            ))}
          </ul>
        </div>

        {count > 0 && (
          <div className="flex justify-between rounded-2xl bg-muted p-4 text-base font-semibold">
            <span>
              Cabana · {count} × {formatNaira(CABANA_PRICE)}
            </span>
            <span>{formatNaira(total)}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={onBack}>
            Back
          </Button>
          <div className="flex flex-wrap gap-3">
            {count > 0 ? (
              <>
                <Button type="button" variant="outline" onClick={() => onNext(0)}>
                  Skip cabana
                </Button>
                <Button type="button" variant="ticket" size="lg" onClick={() => onNext(count)}>
                  Continue with cabana
                </Button>
              </>
            ) : (
              <Button type="button" variant="ticket" size="lg" onClick={() => onNext(0)}>
                Skip cabana
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
