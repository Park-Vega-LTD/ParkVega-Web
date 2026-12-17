import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

// Preferred public domain, shared with canonicals (see SITE_URL).
const BASE_URL = SITE_URL;

/**
 * Generate robots rules (Requirement 5.4). Disallow crawling of the admin,
 * staff, and API path prefixes while allowing every other route, and point
 * crawlers at the sitemap.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/staff", "/api"],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
