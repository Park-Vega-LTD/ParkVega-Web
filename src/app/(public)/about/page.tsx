import type { Metadata } from "next";
import Link from "next/link";

import { PageHero, SectionHeading } from "@/components/parkvega/page-hero";
import { getFromPrice, getSiteSettings, getSpotPhoto } from "@/lib/public-data";
import { ADDRESS, DEFAULT_OG_IMAGE, MEMBERSHIPS, formatNaira } from "@/lib/site";
import { DEFAULT_HERO_PHOTOS } from "@/lib/site-photos";

// ISR: regenerate at most once every 60 seconds (Requirement 4.1).
export const revalidate = 60;

const TITLE = "About Park Vega Waterpark | Family Waterpark in Agbor";
const DESCRIPTION =
  "Park Vega is a family waterpark in Agbor, Delta State, with 15 attractions, kids' zones, cabanas and food. Member of the World Waterpark Association and IAAPA.";

const getHero = async () => (await getSpotPhoto("about", "hero")) ?? DEFAULT_HERO_PHOTOS["plan-your-visit"];

export async function generateMetadata(): Promise<Metadata> {
  const hero = await getHero();
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/about" },
    openGraph: { title: TITLE, description: DESCRIPTION, url: "/about", type: "website", images: [hero?.src ?? DEFAULT_OG_IMAGE] },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  };
}

export default async function AboutPage() {
  const [hero, settings, fromPrice] = await Promise.all([getHero(), getSiteSettings(), getFromPrice()]);

  const facts = [
    {
      title: "15 attractions, one ticket",
      text: `A wave pool, thrill slides and splash zones, with unlimited rides all day. Tickets start from ${formatNaira(fromPrice)}.`,
      link: { href: "/attractions", label: "See the attractions" },
    },
    {
      title: "Built for families",
      text: "Zero-depth kids' pools, anti-slip floors and the 50-feature Aqua Tower, with life jackets for non-swimmers.",
      link: { href: "/plan-your-visit", label: "Plan your visit" },
    },
    {
      title: "Food and cabanas",
      text: "Restaurants and a swim-up bar, plus private cabanas for up to 12 with TV, phone charging and a fan.",
      link: { href: "/restaurants", label: "See the menus" },
    },
    {
      title: "Groups and celebrations",
      text: "Birthday parties, school excursions, church outings and company days for groups of 20 and above.",
      link: { href: "/services", label: "Group services" },
    },
  ];

  return (
    <>
      <PageHero
        eyebrow="About us"
        title="About Park Vega Waterpark."
        description={`A family waterpark in Agbor, Delta State, open ${settings.opening_days}, ${settings.opening_hours}. Delivering your kind of fun.`}
        image={hero?.src}
        imageAlt={hero?.alt}
      />

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <SectionHeading
          eyebrow="Who we are"
          title="A full day of fun in the heart of Delta State."
          description={`Park Vega sits off the Benin–Asaba Expressway at ${ADDRESS}, an easy drive from Benin City, Asaba, Warri and Onitsha.`}
        />
        <div className="mt-9 grid gap-5 sm:grid-cols-2">
          {facts.map(({ title, text, link }) => (
            <article key={title} className="rounded-2xl border bg-card p-6">
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
              <Link href={link.href} className="mt-4 inline-block font-semibold text-primary-ink underline-offset-2 hover:underline">
                {link.label}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-ocean-soft/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="Memberships"
            title="Part of the global waterpark community."
            description="Park Vega is a member of the industry bodies that set safety and operating standards for waterparks and attractions."
          />
          <ul className="mt-6 grid gap-3">
            {MEMBERSHIPS.map((member) => (
              <li key={member.name}>
                <a href={member.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline-offset-2 hover:underline">
                  {member.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-muted-foreground">
            Questions? <Link href="/contact" className="font-semibold text-primary-ink underline-offset-2 hover:underline">Contact us</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
