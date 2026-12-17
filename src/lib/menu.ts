import type { MenuItem, MenuItemBadge } from "@/types/api";

/** How each printed label reads on the menu. */
export const BADGE_LABELS: Record<MenuItemBadge, string> = {
  KIDS_SPECIAL: "Kids' special",
  BIG_APPETITE: "Big appetite",
  FAMILY_FAVOURITE: "Family favourite",
};

/**
 * The menu seed writes "Includes: Shawarma, Soda." as a combo's description
 * when staff haven't written one. The menu lists the contents itself, so
 * that description would repeat them.
 */
export function menuDescription(item: Pick<MenuItem, "description" | "includes">): string | null {
  if (!item.description) return null;
  if (item.includes.length > 0 && item.description === `Includes: ${item.includes.join(", ")}.`) {
    return null;
  }
  return item.description;
}

/** Local photos under public/, or hosts next.config's images.remotePatterns allows; anything else is skipped. */
export function isMenuPhoto(url: string | null): url is string {
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const { protocol, hostname } = new URL(url);
    return (
      protocol === "https:" &&
      (hostname === "res.cloudinary.com" || hostname === "parkvegawaterpark.com" || hostname.endsWith(".parkvegawaterpark.com"))
    );
  } catch {
    return false;
  }
}

/** "Only N left" shows once a dish's daily stock is this low. */
export const LOW_STOCK_THRESHOLD = 10;

/** How many more can be ordered for the menu's day, or null when there's no limit (or the API doesn't say). */
export function stockLeft(item: Pick<MenuItem, "remaining">): number | null {
  return typeof item.remaining === "number" ? Math.max(0, item.remaining) : null;
}

/** "Only 3 left" for a dish that's nearly gone for the day; null otherwise. */
export function lowStockLabel(item: Pick<MenuItem, "active" | "remaining">): string | null {
  const left = stockLeft(item);
  return item.active && left !== null && left > 0 && left <= LOW_STOCK_THRESHOLD ? `Only ${left} left` : null;
}

/**
 * True for ids from the API's database. The built-in fallback menu
 * (src/data/menu.json) uses slugs, which the API rejects.
 */
export function isApiId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
