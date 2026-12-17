import Link from "next/link";
import { CalendarDays, MapPin, Ticket } from "lucide-react";

import { HeroCarousel, type HeroSlide } from "@/components/parkvega/home/hero-carousel";
import { Logo } from "@/components/parkvega/logo";
import { WhatsAppIcon } from "@/components/parkvega/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { MAPS_URL, TOWN, formatNaira, shortDays, whatsappUrl } from "@/lib/site";
import type { PageImage, SiteSettings } from "@/types/api";

/** Used when staff save a hero photo without alt text, so it is never blank. */
const HERO_ALT = "Guests enjoying the pools and slides at Park Vega Waterpark in Agbor, Delta State";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Phone-width version of the opening days: "Thursdays, Fridays, Saturdays,
 * Sundays and Public Holidays" becomes "Thu – Sun & Holidays", so the tile
 * fits in two lines, level with the location tile beside it.
 */
function compactDays(days: string) {
  return shortDays(days)
    .replace(/\b(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:, | and )){2,}(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, (run) => {
      const list = run.split(/, | and /);
      const consecutive = list.every((day, i) => i === 0 || WEEK.indexOf(day) === WEEK.indexOf(list[i - 1]) + 1);
      return consecutive ? `${list[0]} – ${list[list.length - 1]}` : run;
    })
    .replace(/ and /g, " & ")
    .replace(/\bpublic holidays\b/i, "Holidays");
}

/**
 * Above-the-fold homepage billboard: a photo carousel (with the autoplay
 * video behind the first slide) under the starting ticket price, opening
 * days, the location pin, a WhatsApp button and the Buy Ticket button, which
 * stay put while the slides change. No menus.
 */
export function Billboard({
  fromPrice,
  settings,
  heroImages = [],
}: {
  fromPrice: number;
  settings: Pick<SiteSettings, "opening_days" | "opening_hours" | "hero_video_url" | "hero_image_url">;
  /** Photos staff chose for the `home/hero` slot, in order, one per slide. */
  heroImages?: Pick<PageImage, "url" | "alt_text">[];
}) {
  // Slide copy is built in; photos are not. Slide 1 uses the first `home/hero` photo,
  // else the settings hero image (or just the video / dark panel). Later slides
  // appear only when staff have chosen a photo for them.
  const copy: Omit<HeroSlide, "image" | "alt">[] = [
    { eyebrow: "Park Vega Waterpark · Agbor", headline: "Your kind of fun" },
    { eyebrow: "Thrill slides", headline: "Twist, drop and splash" },
    { eyebrow: "Wave pool", headline: "Ride the waves together" },
    { eyebrow: "Relax & float", headline: "Float the afternoon away" },
    { eyebrow: "Kids' splash zone", headline: "Little ones, big splashes" },
    { eyebrow: "Food & drinks", headline: "Refuel without leaving the park" },
  ];
  const slides: HeroSlide[] = copy.flatMap((slide, index) => {
    const chosen = heroImages[index];
    const image = chosen?.url || (index === 0 ? settings.hero_image_url : null) || undefined;
    if (!image && index > 0) return [];
    return [{ ...slide, image, alt: chosen?.alt_text?.trim() || HERO_ALT }];
  });
  return (
    <HeroCarousel
      slides={slides}
      videoUrl={settings.hero_video_url}
      logo={
        <Link href="/" className="w-fit" aria-label="Park Vega Waterpark home">
          <Logo tone="onDark" size="lg" />
        </Link>
      }
    >
          <div className="mt-5 grid gap-2 sm:mt-8 sm:gap-3 lg:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,1fr)_auto] lg:items-stretch">
            {/* 2. Ticket price */}
            {/* Mobile: centred, price and "per person" on one line. sm+: stacked, left-aligned. */}
            <div className="flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-hero-foreground sm:gap-1 px-3 py-1.5 text-center text-foreground shadow-xl sm:items-start sm:px-5 sm:py-3 sm:text-left lg:px-6">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
                Entrance fee
              </span>
              <span className="flex items-baseline gap-1.5 sm:flex-col sm:items-start sm:gap-1">
                <span className="block font-display text-4xl font-extrabold leading-none">
                  {formatNaira(fromPrice)}
                </span>
                <span className="block text-xs font-bold text-muted-foreground">per person</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:contents">
              {/* 3. Opening days */}
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-hero-foreground/20 bg-deep/55 px-2 py-1.5 text-center backdrop-blur-md sm:justify-start sm:px-4 sm:py-3 sm:text-left">
                <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-secondary/15 sm:flex">
                  <CalendarDays className="size-[18px] text-secondary" />
                </span>
                <p className="text-[13px] leading-snug sm:text-sm">
                  <span className="block font-bold sm:hidden">{compactDays(settings.opening_days)}</span>
                  <span className="hidden font-bold sm:block">Open {settings.opening_days}</span>
                  <span className="text-hero-foreground/75">
                    <span className="sm:hidden">Open </span>
                    {settings.opening_hours}
                  </span>
                </p>
              </div>

              {/* 4. Location pin */}
              <a
                href={MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-center gap-3 rounded-2xl border border-hero-foreground/20 bg-deep/55 px-2 py-1.5 text-center backdrop-blur-md transition-colors hover:bg-deep/75 sm:justify-start sm:px-4 sm:py-3 sm:text-left"
              >
                <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-secondary/15 sm:flex">
                  <MapPin className="size-[18px] text-secondary" />
                </span>
                <span className="text-[13px] leading-snug sm:text-sm">
                  <span className="block font-bold">{TOWN}</span>
                  <span className="text-hero-foreground/75 underline-offset-2 group-hover:underline">
                    Open in Google Maps
                  </span>
                </span>
              </a>
            </div>

            {/* 5 & 6. WhatsApp + Buy Ticket */}
            <div className="grid grid-cols-[1fr_auto] gap-2 sm:gap-3">
              <Button asChild variant="ticket" size="lg" className="h-12 text-lg sm:h-14 lg:h-auto lg:px-7">
                <Link href="/tickets">
                  <Ticket className="size-6" /> Buy Tickets
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="h-12 bg-whatsapp px-4 text-white sm:px-5 hover:bg-whatsapp/90 sm:h-14 lg:h-auto"
              >
                <a
                  href={whatsappUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat with Park Vega on WhatsApp"
                >
                  <WhatsAppIcon className="size-6" />
                  <span className="hidden sm:inline lg:hidden xl:inline">WhatsApp</span>
                </a>
              </Button>
            </div>
          </div>
    </HeroCarousel>
  );
}
