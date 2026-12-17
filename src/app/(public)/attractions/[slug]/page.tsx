import Image from "next/image";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CalendarClock, Gauge, Ruler, ShieldCheck, Users } from "lucide-react";

import { ContentUnavailable } from "@/components/parkvega/content-unavailable";
import { SectionHeading } from "@/components/parkvega/page-hero";
import { ApiError, isBuildPhase, publicFetch } from "@/lib/api.server";
import { JsonLd } from "@/components/parkvega/json-ld";
import { ATTRACTION_ID_PATTERN, attractionPath, attractionSlug, safetyList } from "@/lib/attractions";
import { getAttractionFallbackImage } from "@/lib/public-data";
import { attractionSchema, breadcrumbSchema } from "@/lib/schema";
import { DEFAULT_OG_IMAGE } from "@/lib/site";
import type { Attraction } from "@/types/api";

// ISR: regenerate each attraction detail page at most once every 60 seconds
// (Requirement 4.4).
export const revalidate = 60;

const fetchOpts = { next: { revalidate: 60 } } as const;

// SEO fallbacks used when the REST API is unavailable (Requirement 5.2).
const FALLBACK_TITLE = "Attraction | Park Vega Waterpark";
const FALLBACK_DESCRIPTION =
  "Explore attractions, schedules and thrills at Park Vega Waterpark in Agbor, Delta State.";

/**
 * A search-result description: whole sentences that fit in `max` characters,
 * or, when those would be too short to be useful (under 70), the text cut at a word.
 */
function describe(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    const next = (out + sentence).trim();
    if (next.length > max) break;
    out = next;
  }
  if (out.length >= 70) return out;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

/** "Black Hole Slide at Park Vega Waterpark, Agbor", shortened if over 60 characters. */
function titleFor(name: string): string {
  const full = `${name} at Park Vega Waterpark, Agbor`;
  return full.length <= 60 ? full : `${name} | Park Vega Waterpark`;
}

type PageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * The attraction a URL names: by slug, or by database id for links made
 * before slugs (`legacy` is then true and the page redirects). Null when none.
 */
async function findAttraction(segment: string): Promise<{ attraction: Attraction; legacy: boolean } | null> {
  try {
    if (ATTRACTION_ID_PATTERN.test(segment)) {
      return { attraction: await publicFetch<Attraction>(`/attractions/${segment}`, fetchOpts), legacy: true };
    }
    // The list carries every field the page needs (schedules too), and its
    // cached response is shared with the sitemap and the other attraction pages.
    const all = await publicFetch<Attraction[]>("/attractions", fetchOpts);
    const match = all.find((attraction) => attractionSlug(attraction.name) === segment);
    return match ? { attraction: match, legacy: false } : null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/**
 * Pre-render a static page for every attraction at build time. If the REST API
 * is unreachable, return an empty list so the build completes with zero
 * pre-rendered pages and falls back to request-time rendering (Requirement 4.5).
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
  try {
    const attractions = await publicFetch<Attraction[]>("/attractions", fetchOpts);
    return attractions.map((attraction) => ({ slug: attractionSlug(attraction.name) })).filter((p) => p.slug);
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const found = await findAttraction(slug);
    if (!found) throw new Error("not found");
    const { attraction } = found;

    const path = attractionPath(attraction);
    const title = titleFor(attraction.name);
    const description = describe(
      attraction.description ??
        `Discover ${attraction.name} at Park Vega Waterpark in Agbor, Delta State.`,
    );
    const image = attraction.image_url || DEFAULT_OG_IMAGE;

    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: {
        title,
        description,
        url: path,
        type: "article",
        images: [image],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
    };
  } catch {
    // Any failure (including 404) degrades to a static fallback (Requirement 5.2).
    return {
      title: FALLBACK_TITLE,
      description: FALLBACK_DESCRIPTION,
      openGraph: {
        title: FALLBACK_TITLE,
        description: FALLBACK_DESCRIPTION,
        type: "article",
      },
      twitter: {
        card: "summary_large_image",
        title: FALLBACK_TITLE,
        description: FALLBACK_DESCRIPTION,
      },
    };
  }
}

export default async function AttractionDetailPage({ params }: PageProps) {
  const { slug } = await params;

  let found: Awaited<ReturnType<typeof findAttraction>>;
  try {
    found = await findAttraction(slug);
  } catch (err) {
    // Don't let one failed fetch abort `next build`; ISR replaces this page
    // on a later request. At request time, throw so ISR keeps the last good page.
    if (isBuildPhase()) {
      return (
        <ContentUnavailable
          title="This attraction is temporarily unavailable."
          backHref="/attractions"
          backLabel="See all attractions"
        />
      );
    }
    throw err;
  }
  // No such attraction: the Next.js not-found page (Requirement 4.4).
  if (!found) notFound();
  const { attraction } = found;
  // Links made before slugs used the database id: send them to the slug for good.
  if (found.legacy) permanentRedirect(attractionPath(attraction));

  const heroImage = attraction.image_url || (await getAttractionFallbackImage());
  const schedules = attraction.schedules ?? [];
  const safety = safetyList(attraction);

  return (
    <>
      <JsonLd data={attractionSchema(attraction, heroImage)} />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Attractions", path: "/attractions" },
          { name: attraction.name, path: attractionPath(attraction) },
        ])}
      />
      <section className="px-3 py-3 sm:px-6 sm:py-5">
        <div className="relative mx-auto min-h-[460px] max-w-7xl overflow-hidden rounded-3xl bg-foreground">
          {heroImage && (
            <>
              <Image
                src={heroImage}
                alt={attraction.name}
                fill
                sizes="100vw"
                preload
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-foreground/95 via-foreground/60 to-transparent" />
            </>
          )}
          <div className="relative flex min-h-[460px] max-w-2xl flex-col justify-end p-6 pb-12 sm:p-12">
            <span className="text-xs font-extrabold uppercase text-secondary">
              {attraction.category}
            </span>
            <h1 className="mt-3 text-balance text-[2.25rem] font-bold leading-tight text-hero-foreground sm:text-5xl">
              {attraction.name}
            </h1>
            {attraction.description && (
              <p className="mt-5 max-w-xl text-base leading-relaxed text-hero-foreground/80 sm:text-lg">
                {attraction.description}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-3xl border border-border bg-card p-6 shadow-lg">
            <Users className="mb-3 size-6 text-primary-ink" />
            <span className="block text-[11px] font-bold uppercase text-muted-foreground">
              Who it suits
            </span>
            <span className="mt-1 block text-lg font-semibold">
              {attraction.who_it_suits ?? "Ask our team which rides suit your group"}
            </span>
          </div>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-lg">
            <Gauge className="mb-3 size-6 text-primary-ink" />
            <span className="block text-[11px] font-bold uppercase text-muted-foreground">
              Thrill level
            </span>
            <span className="mt-1 block text-lg font-semibold">
              {attraction.thrill_level ?? "Ask our team"}
            </span>
          </div>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-lg">
            <Ruler className="mb-3 size-6 text-primary-ink" />
            <span className="block text-[11px] font-bold uppercase text-muted-foreground">
              Height requirement
            </span>
            <span className="mt-1 block text-lg font-semibold">
              {attraction.height_requirement ?? "Height guidance at entrance"}
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl bg-deep p-6 text-hero-foreground sm:p-8">
          <h2 className="flex items-center gap-2 text-2xl font-semibold">
            <ShieldCheck className="size-6 text-secondary" /> Safety precautions
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {(safety.length > 0
              ? safety
              : [
                  "Listen to staff advice on how to ride safely",
                  "No jewellery on rides",
                  "Non-swimmers must wear a life jacket",
                  "Children under 150cm must be with an adult",
                ]
            ).map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-hero-foreground/85">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-secondary" /> {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <SectionHeading
          eyebrow="When to visit"
          title="Opening schedule."
          description="Plan your splash around the hours below."
        />
        {schedules.length > 0 ? (
          <ul className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {schedules.map((schedule) => (
              <li
                key={schedule.id}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
              >
                <CalendarClock className="size-5 text-primary-ink" />
                <div>
                  <span className="block text-sm font-semibold">
                    {schedule.day_of_week}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {schedule.open_time} – {schedule.close_time}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-9 rounded-3xl border border-border bg-card p-10 text-center shadow-lg">
            <CalendarClock className="mx-auto size-10 text-primary-ink" />
            <h3 className="mt-5 text-2xl font-semibold">
              Schedule coming soon.
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
              Opening hours for this attraction haven&apos;t been published yet.
              Check back shortly.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
