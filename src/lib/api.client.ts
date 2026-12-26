"use client"

/** A failed request: the API's message, plus its HTTP status and error code when it sent one. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errorCode?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * Client-side fetch utility for calling BFF Route Handlers only.
 *
 * IMPORTANT: `clientFetch` must ONLY be called with `/api/...` BFF paths.
 * It must NEVER be used to call the REST API at (`API_URL`) directly.
 * All REST API communication from the browser must go through the BFF layer.
 */
export async function clientFetch<T>(
  bffPath: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(bffPath, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'same-origin', // sends cookies automatically
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    // No message: the error came from something in front of the API (e.g. Cloudflare), or the API is down.
    const fallback =
      res.status >= 500
        ? 'Something went wrong on our side. Please try again in a moment.'
        : `Request failed ${res.status}`
    throw new ApiError(body.message ?? fallback, res.status, body.errorCode)
  }

  // 204 responses (logout, staff deactivation) have no body at all.
  if (res.status === 204) return undefined as T

  // The data proxy passes REST responses through as `{ data, meta }`
  // envelopes; custom BFF routes (auth, payments) return plain objects.
  // Unwrap the envelope so callers always receive `T`.
  const body = await res.json()
  return (body !== null && typeof body === 'object' && 'data' in body ? body.data : body) as T
}
