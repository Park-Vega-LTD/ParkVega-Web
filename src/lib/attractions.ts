import type { Attraction } from "@/types/api";

export const THRILL_LEVELS = ["Gentle", "Moderate", "High", "Extreme"];

/** The attraction-page fields the brief requires (§10), for completeness checks. */
const REQUIRED_FIELDS: { key: keyof Attraction; label: string }[] = [
  { key: "image_url", label: "Photo" },
  { key: "who_it_suits", label: "Who it suits" },
  { key: "thrill_level", label: "Thrill level" },
  { key: "height_requirement", label: "Height requirement" },
  { key: "safety_precautions", label: "Safety precautions" },
];

export function missingFields(attraction: Attraction) {
  return REQUIRED_FIELDS.filter(({ key }) => !attraction[key]).map(({ label }) => label);
}

/** Safety precautions are stored one per line. */
export function safetyList(attraction: Attraction) {
  return (attraction.safety_precautions ?? "")
    .split("\n")
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

/** Database ids: old attraction links used these and now redirect to the slug. */
export const ATTRACTION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** URL slug from an attraction's name, e.g. "Black Hole Slide" -> "black-hole-slide". */
export function attractionSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The public path of an attraction's page. */
export function attractionPath(attraction: Pick<Attraction, "id" | "name">) {
  return `/attractions/${attractionSlug(attraction.name) || attraction.id}`;
}
