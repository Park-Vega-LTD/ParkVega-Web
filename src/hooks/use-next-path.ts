"use client";

import { useSyncExternalStore } from "react";

import { safeNextPath } from "@/lib/auth-redirect";

// The query string doesn't change while the login or sign-up form is open.
const subscribe = () => () => {};
const readQueryNext = () => new URLSearchParams(window.location.search).get("next");
const serverNext = () => null;

/**
 * The `?next=` path for the login and sign-up forms.
 *
 * `useSearchParams()` would make Next skip server-rendering the whole form
 * (it waits for the browser), so the card grew once the form appeared and the
 * page jumped. The server renders the form with the default path and the
 * browser reads the real one when it hydrates.
 */
export function useNextPath() {
  return safeNextPath(useSyncExternalStore(subscribe, readQueryNext, serverNext));
}
