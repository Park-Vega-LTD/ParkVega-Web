import {
  ADDRESS,
  EMAIL,
  MAPS_URL,
  PHONE_E164,
  SITE_URL,
  SOCIAL_LINKS,
  formatNaira,
} from "@/lib/site";
import type { Attraction, Event, FAQ } from "@/types/api";

/**
 * schema.org builders (brief §5). Search engines and AI assistants read these
 * JSON-LD blocks to answer questions about prices, hours, events and FAQs.
 */

/** Nigeria is on West Africa Time all year (no daylight saving). */
const WAT_OFFSET = "+01:00";

const PLACE = {
  "@type": "Place",
  name: "Park Vega Waterpark",
  address: {
    "@type": "PostalAddress",
    streetAddress: ADDRESS.split(", Agbor")[0],
    addressLocality: "Agbor",
    addressRegion: "Delta State",
    addressCountry: "NG",
  },
};

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const LOGO_URL = `${SITE_URL}/brand/park-vega-logo.png`;

/** Who runs the site: lets search engines and AI assistants tie the brand, logo and profiles together. */
export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: "Park Vega Waterpark",
    url: SITE_URL,
    logo: LOGO_URL,
    email: EMAIL,
    telephone: PHONE_E164,
    address: PLACE.address,
    sameAs: SOCIAL_LINKS.flatMap((social) => (social.url ? [social.url] : [])),
  };
}

export function waterParkSchema(fromPrice: number) {
  return {
    "@context": "https://schema.org",
    // AmusementPark is a LocalBusiness type; WaterPark on its own is not.
    "@type": ["WaterPark", "AmusementPark"],
    "@id": `${SITE_URL}/#waterpark`,
    parentOrganization: { "@id": ORGANIZATION_ID },
    image: LOGO_URL,
    name: "Park Vega Waterpark",
    slogan: "Delivering Your Kind Of Fun",
    url: SITE_URL,
    telephone: PHONE_E164,
    email: EMAIL,
    priceRange: `From ${formatNaira(fromPrice)}`,
    currenciesAccepted: "NGN",
    hasMap: MAPS_URL,
    sameAs: SOCIAL_LINKS.flatMap((social) => (social.url ? [social.url] : [])),
    address: PLACE.address,
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Thursday", "Friday", "Saturday", "Sunday"],
        opens: "11:00",
        closes: "18:00",
      },
    ],
  };
}

/** The site as a whole, tied to the organization that runs it. */
export function webSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: "Park Vega Waterpark",
    url: SITE_URL,
    inLanguage: "en-NG",
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** One ride or zone, placed inside the park. */
export function attractionSchema(
  attraction: Pick<Attraction, "name" | "description">,
  image: string | null,
) {
  return {
    "@context": "https://schema.org",
    "@type": "TouristAttraction",
    name: attraction.name,
    ...(attraction.description ? { description: attraction.description } : {}),
    ...(image?.startsWith("http") ? { image } : {}),
    containedInPlace: { "@id": `${SITE_URL}/#waterpark` },
  };
}

/** Breadcrumb trail; paths are site-relative ("/attractions"). */
export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

export function faqPageSchema(faqs: FAQ[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

/**
 * One Event per upcoming session of each published event, generated from the
 * events API so the markup stays in sync with what marketing publishes.
 */
export function eventSchemas(events: Event[], fromPrice: number, today: string) {
  return events
    .filter((event) => event.status === "PUBLISHED")
    .flatMap((event) =>
      (event.sessions ?? [])
        .filter((session) => session.session_date >= today)
        .map((session) => ({
          "@context": "https://schema.org",
          "@type": "Event",
          name: event.title,
          description: event.description ?? undefined,
          image: event.image_url ?? undefined,
          startDate: session.start_time
            ? `${session.session_date}T${session.start_time}${WAT_OFFSET}`
            : session.session_date,
          eventStatus: "https://schema.org/EventScheduled",
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: PLACE,
          organizer: { "@type": "Organization", name: "Park Vega Waterpark", url: SITE_URL },
          offers: {
            "@type": "Offer",
            url: `${SITE_URL}/tickets`,
            price: fromPrice,
            priceCurrency: "NGN",
            availability:
              session.seats_available > 0
                ? "https://schema.org/InStock"
                : "https://schema.org/SoldOut",
          },
        })),
    );
}
