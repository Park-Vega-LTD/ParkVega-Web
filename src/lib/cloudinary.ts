import type { ImageLoaderProps } from "next/image";

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(?:image|video)\/upload\/(?:[^/]+\/)*?)(v\d+\/.+)$/;

/** Whether a URL is a Cloudinary delivery URL that Cloudinary can resize itself. */
export function isCloudinaryUrl(src: string): boolean {
  return CLOUDINARY.test(src);
}

/**
 * next/image loader for Cloudinary photos: Cloudinary resizes and converts
 * them (AVIF/WebP) at its CDN, so the browser downloads them directly instead
 * of waiting for this server to fetch and re-encode them. The size step is
 * added after any transformation already in the URL (e.g. a video frame).
 */
export function cloudinaryLoader({ src, width, quality }: ImageLoaderProps): string {
  return cloudinaryUrl(src, width, String(quality ?? "auto"));
}

function cloudinaryUrl(src: string, width: number, quality: string): string {
  const match = src.match(CLOUDINARY);
  if (!match) return src;
  return `${match[1]}f_auto,q_${quality},c_limit,w_${width}/${match[2]}`;
}

/**
 * Loader for the homepage hero photos. They sit under a dark gradient and the
 * headline, so Cloudinary's "eco" quality (about a third smaller) looks the
 * same there, and the hero photo is what the page waits on (its LCP).
 */
export function cloudinaryHeroLoader({ src, width }: ImageLoaderProps): string {
  return cloudinaryUrl(src, width, "auto:eco");
}
