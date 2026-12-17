import type { Metadata } from "next";
import { Clock, Mail, MapPin, Phone } from "lucide-react";

import { PageHero, SectionHeading } from "@/components/parkvega/page-hero";
import { WhatsAppButton } from "@/components/parkvega/whatsapp-button";
import { getSiteSettings, getSpotPhoto } from "@/lib/public-data";
import { ADDRESS, DEFAULT_OG_IMAGE, EMAIL, MAPS_URL, PHONE_DISPLAY, PHONE_E164 } from "@/lib/site";
import { DEFAULT_HERO_PHOTOS } from "@/lib/site-photos";

// ISR: regenerate at most once every 60 seconds (Requirement 4.1).
export const revalidate = 60;

const TITLE = "Contact Park Vega Waterpark, Agbor | Phone, WhatsApp, Email";
const DESCRIPTION =
  "Call, WhatsApp or email Park Vega Waterpark in Agbor, Delta State. Find our address, opening hours and directions on Google Maps.";

const getHero = async () => (await getSpotPhoto("contact", "hero")) ?? DEFAULT_HERO_PHOTOS.directions;

export async function generateMetadata(): Promise<Metadata> {
  const hero = await getHero();
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/contact" },
    openGraph: { title: TITLE, description: DESCRIPTION, url: "/contact", type: "website", images: [hero?.src ?? DEFAULT_OG_IMAGE] },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  };
}

export default async function ContactPage() {
  const [hero, settings] = await Promise.all([getHero(), getSiteSettings()]);
  const ways = [
    { icon: Phone, label: "Phone", value: PHONE_DISPLAY, href: `tel:${PHONE_E164}` },
    { icon: Mail, label: "Email", value: EMAIL, href: `mailto:${EMAIL}` },
    { icon: MapPin, label: "Address", value: ADDRESS, href: MAPS_URL },
    { icon: Clock, label: "Opening hours", value: `${settings.opening_days}, ${settings.opening_hours}` },
  ];

  return (
    <>
      <PageHero
        eyebrow="Contact us"
        title="Contact Park Vega Waterpark."
        description="Questions about tickets, groups or your visit? WhatsApp is the quickest way to reach us; we also answer calls and email."
        image={hero?.src}
        imageAlt={hero?.alt}
      />

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <SectionHeading eyebrow="Get in touch" title="Talk to the Park Vega team." />
        <ul className="mt-9 grid gap-5 sm:grid-cols-2">
          {ways.map(({ icon: Icon, label, value, href }) => (
            <li key={label} className="flex gap-4 rounded-2xl border bg-card p-6">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary-ink">
                <Icon className="size-5" />
              </span>
              <div>
                <h3 className="font-bold">{label}</h3>
                {href ? (
                  <a
                    href={href}
                    className="mt-1 block text-muted-foreground underline-offset-2 hover:underline"
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  >
                    {value}
                  </a>
                ) : (
                  <p className="mt-1 text-muted-foreground">{value}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-9">
          <WhatsAppButton message="Hi Park Vega! I have a question about my visit.">Chat on WhatsApp</WhatsAppButton>
        </div>
      </section>
    </>
  );
}
