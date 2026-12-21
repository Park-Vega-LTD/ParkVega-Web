"use client";

import * as React from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

import { persistAdClickIds, persistAttribution, recordLanding } from "@/lib/analytics/attribution";
import { gtag, pushDataLayer } from "@/lib/analytics/gtag";
import { isPrivatePath, redactPath, redactReferrer, redactUrl } from "@/lib/analytics/privacy";
import { ContactClickTracker } from "./contact-click-tracker";
import { useConsent } from "./consent-provider";

const GTM_ID = /^GTM-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GTM_ID ?? "")
  ? process.env.NEXT_PUBLIC_GTM_ID
  : undefined;
const CLARITY_ID = /^[a-z0-9]+$/i.test(process.env.NEXT_PUBLIC_CLARITY_ID ?? "")
  ? process.env.NEXT_PUBLIC_CLARITY_ID
  : undefined;
const TIKTOK_PIXEL_ID = /^[A-Z0-9]{10,32}$/.test(process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID ?? "")
  ? process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID
  : undefined;
const META_PIXEL_ID = /^\d{10,20}$/.test(process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "")
  ? process.env.NEXT_PUBLIC_META_PIXEL_ID
  : undefined;

/**
 * Third-party measurement, loaded only after the visitor allows it:
 *  - Google Tag Manager (which carries GA4 and the Google Ads tag) once
 *    analytics or advertising is allowed. Tags inside GTM still obey the
 *    Consent Mode signals per category.
 *  - Microsoft Clarity once analytics is allowed, never on private pages.
 *  - The TikTok Pixel and the Meta (Facebook) Pixel once advertising is
 *    allowed, never on private pages.
 *
 * Page views are pushed to the dataLayer on every route change as
 * `pv_page_view` with a redacted URL; GA4 in GTM must use those values
 * (see docs/analytics-setup.md) rather than its automatic page views.
 */
export function AnalyticsScripts() {
  const { consent } = useConsent();
  const allowGtm = Boolean(GTM_ID && (consent?.analytics || consent?.marketing));
  const allowClarity = Boolean(CLARITY_ID && consent?.analytics);
  const allowTikTok = Boolean(TIKTOK_PIXEL_ID && consent?.marketing);
  const allowMeta = Boolean(META_PIXEL_ID && consent?.marketing);

  // Campaign / referrer of this visit: held in memory, stored once analytics is allowed.
  React.useEffect(() => {
    recordLanding();
  }, []);
  React.useEffect(() => {
    if (consent?.analytics) persistAttribution();
  }, [consent?.analytics]);
  React.useEffect(() => {
    if (consent?.marketing) persistAdClickIds();
  }, [consent?.marketing]);

  return (
    <>
      <PageViewTracker />
      <ContactClickTracker />
      {allowGtm ? (
        <Script id="pv-gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(GTM_ID)});`}
        </Script>
      ) : null}
      {allowClarity ? <ClarityLoader projectId={CLARITY_ID!} /> : null}
      {allowTikTok ? <TikTokLoader pixelId={TIKTOK_PIXEL_ID!} /> : null}
      {allowMeta ? <MetaPixelLoader pixelId={META_PIXEL_ID!} /> : null}
    </>
  );
}

/** Pushes one redacted `pv_page_view` per route, including the first. */
function PageViewTracker() {
  const pathname = usePathname();
  const previous = React.useRef<string | null>(null);

  React.useEffect(() => {
    // The new route's <title> can arrive after the URL changes (streamed
    // metadata), so wait briefly for it. `previous` is only updated once the
    // push happens, so a cancelled run (strict mode) simply retries.
    let timer = 0;
    let tries = 0;
    const send = () => {
      if (!document.title && tries++ < 20) {
        timer = window.setTimeout(send, 50);
        return;
      }
      const location = redactUrl(window.location.href);
      if (location === previous.current) return; // same page, e.g. a hash change
      const referrer =
        previous.current ?? redactReferrer(document.referrer, window.location.origin);
      previous.current = location;
      const page = {
        page_location: location,
        page_path: redactPath(window.location.pathname),
        page_referrer: referrer,
        page_title: document.title,
      };
      gtag("set", page);
      pushDataLayer({ event: "pv_page_view", ...page });
    };
    timer = window.setTimeout(send, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}

let clarityLoaded = false;

/**
 * Loads Clarity on a public page. Clarity has no "stop" call, so if a visitor
 * then moves into a private area (account, bookings, tickets) in the same
 * tab, the page is reloaded without Clarity before anything there renders
 * for long.
 */
function ClarityLoader({ projectId }: { projectId: string }) {
  const pathname = usePathname();

  React.useEffect(() => {
    if (isPrivatePath(pathname)) {
      if (clarityLoaded) window.location.reload();
      return;
    }
    if (clarityLoaded) return;
    clarityLoaded = true;

    // Clarity's own queue shim: it replays the queued `arguments` objects.
    window.clarity =
      window.clarity ||
      (function clarityQueue() {
        const fn = window.clarity!;
        // eslint-disable-next-line prefer-rest-params
        (fn.q = fn.q || []).push(arguments);
      } as NonNullable<Window["clarity"]>);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
    document.head.appendChild(script);
    window.clarity("consent");
  }, [pathname, projectId]);

  return null;
}

let tiktokLoaded = false;
let tiktokLastPage: string | null = null;

/**
 * Loads the TikTok Pixel on a public page and sends a page view per route.
 * The pixel reads the raw page URL, so like Clarity it never runs on private
 * pages (booking and ticket codes, account): moving into one in the same tab
 * reloads the page without it.
 */
function TikTokLoader({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();

  React.useEffect(() => {
    if (isPrivatePath(pathname)) {
      if (tiktokLoaded) window.location.reload();
      return;
    }
    if (!tiktokLoaded) {
      tiktokLoaded = true;
      // TikTok's own base code (queue shim + loader), minus its first page().
      const script = document.createElement("script");
      script.id = "pv-tiktok";
      script.text = `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=d.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=d.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load(${JSON.stringify(pixelId)});}(window,document,"ttq");`;
      document.head.appendChild(script);
    }
    if (pathname === tiktokLastPage) return; // strict-mode re-run of the same route
    tiktokLastPage = pathname;
    window.ttq?.page();
  }, [pathname, pixelId]);

  return null;
}

let metaLoaded = false;
let metaLastPage: string | null = null;

/**
 * Loads the Meta (Facebook) Pixel on a public page and sends a PageView per
 * route. Same rules as TikTok: it reads the raw URL, so it never runs on
 * private pages. Its own history tracking and automatic button/form scanning
 * are turned off, so it sends exactly one PageView per page and nothing typed.
 */
function MetaPixelLoader({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();

  React.useEffect(() => {
    if (isPrivatePath(pathname)) {
      if (metaLoaded) window.location.reload();
      return;
    }
    if (!metaLoaded) {
      metaLoaded = true;
      // Meta's own base code (queue shim + loader), minus its first PageView.
      const id = JSON.stringify(pixelId);
      const script = document.createElement("script");
      script.id = "pv-meta-pixel";
      script.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq.disablePushState=true;fbq('set','autoConfig',false,${id});fbq('init',${id});`;
      document.head.appendChild(script);
    }
    if (pathname === metaLastPage) return; // strict-mode re-run of the same route
    metaLastPage = pathname;
    window.fbq?.("track", "PageView");
  }, [pathname, pixelId]);

  return null;
}
