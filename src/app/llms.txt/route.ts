import { getFromPrice, getSiteSettings } from "@/lib/public-data";
import { ADDRESS, EMAIL, PHONE_DISPLAY, SITE_URL, SOCIAL_LINKS, formatNaira } from "@/lib/site";

// Same refresh as the public pages, so the price and hours stay current.
export const revalidate = 3600;

const PAGES = [
  ["Tickets", "/tickets", "Buy day tickets online; one ticket covers every attraction for the day."],
  ["Plan your visit", "/plan-your-visit", "Prices, opening hours, park rules and what to bring."],
  ["Attractions", "/attractions", "Wave pool, slides and kids' splash zones."],
  ["Restaurants", "/restaurants", "Food and drinks served in the park."],
  ["Services", "/services", "Cabanas, lifeguards, dining and group hosting."],
  ["Birthday parties", "/birthday-parties", "Private cabanas and party packages."],
  ["School excursions", "/school-excursions", "Group visits for schools, churches and companies (20+)."],
  ["Directions", "/directions-from-benin-asaba-warri-onitsha", "Getting here from Benin City, Asaba, Warri and Onitsha."],
  ["Events", "/events", "Special park days and celebrations."],
  ["Blog", "/blog", "News, event recaps and visit tips."],
] as const;

/**
 * /llms.txt: a short Markdown guide to the site for AI assistants
 * (https://llmstxt.org). Built from the same data as the pages.
 */
export async function GET() {
  const [fromPrice, settings] = await Promise.all([getFromPrice(), getSiteSettings()]);
  const social = SOCIAL_LINKS.flatMap((s) => (s.url ? [`- ${s.label}: ${s.url}`] : []));

  const body = [
    "# Park Vega Waterpark",
    "",
    `> Family waterpark in Agbor, Delta State, Nigeria, with a wave pool, thrill slides and kids' splash zones. Open ${settings.opening_days}, ${settings.opening_hours}. Tickets from ${formatNaira(fromPrice)} per person.`,
    "",
    `- Address: ${ADDRESS}`,
    `- Phone and WhatsApp: ${PHONE_DISPLAY}`,
    `- Email: ${EMAIL}`,
    "",
    "## Pages",
    "",
    ...PAGES.map(([name, path, about]) => `- [${name}](${SITE_URL}${path}): ${about}`),
    "",
    "## Social",
    "",
    ...social,
    "",
  ].join("\n");

  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
