import { CalendarClock } from "lucide-react";

import { preorderRules } from "@/lib/food-preorder";
import { cn } from "@/lib/utils";

/** The food pre-order rules: 12-hour lead time, pickup slots, cancellations, payment validity. */
export function PreorderNotice({ className }: { className?: string }) {
  return (
    <div role="note" className={cn("rounded-2xl border border-secondary/40 bg-secondary/10 p-4 text-sm text-foreground", className)}>
      <p className="flex items-center gap-2 font-bold">
        <CalendarClock className="size-4 shrink-0 text-primary-ink" aria-hidden="true" />
        Food is available for pre-order only
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        {preorderRules().map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </div>
  );
}
