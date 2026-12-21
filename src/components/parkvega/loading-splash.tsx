import { Logo } from "@/components/parkvega/logo";

/** One seamless sine crest every 720 units, drawn twice as wide as the view so it can loop. */
const WAVE =
  "M0 160 Q180 100 360 160 T720 160 T1080 160 T1440 160 T1800 160 T2160 160 T2520 160 T2880 160 V320 H0Z";

/**
 * Full-screen branded splash for slow route loads (used by the `loading.tsx`
 * files). It stays invisible for the first ~400ms (see `.splash-delayed` in
 * globals.css), so fast navigations never flash it; only a genuinely delayed
 * load fades it in. Pure CSS: it renders from the server with no JS.
 */
export function LoadingSplash() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="splash-delayed fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-deep text-hero-foreground"
    >
      {/* Soft water glow, as on the auth panel. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 size-[28rem] rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute -right-24 top-1/3 size-80 rounded-full bg-secondary/15 blur-3xl" />
      </div>

      <div className="relative flex flex-col items-center gap-8 px-6 text-center">
        <div className="splash-bob">
          <Logo tone="onDark" size="lg" />
        </div>

        <div aria-hidden="true" className="flex items-end gap-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="splash-drop block size-3 rounded-full bg-primary"
              style={{ animationDelay: `${i * 160}ms` }}
            />
          ))}
        </div>

        <p className="font-display text-lg font-medium text-hero-foreground/85">
          Getting your splash day ready…
        </p>
      </div>

      {/* Two wave layers flowing in opposite directions along the bottom. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 overflow-hidden">
        <svg
          viewBox="0 0 2880 320"
          preserveAspectRatio="none"
          className="wave-flow-left absolute bottom-0 left-0 h-full w-[200%] text-primary/20"
        >
          <path fill="currentColor" d={WAVE} />
        </svg>
        <svg
          viewBox="0 0 2880 320"
          preserveAspectRatio="none"
          className="wave-flow-right absolute -bottom-6 left-0 h-full w-[200%] text-primary/30"
        >
          <path fill="currentColor" d={WAVE} />
        </svg>
      </div>
    </div>
  );
}
