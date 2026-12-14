import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import nodemailer, { type Transporter } from 'nodemailer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** Signed requests older or newer than this are refused (replay guard). */
const MAX_CLOCK_SKEW_S = 300
/** Under Vercel's 4.5 MB request limit; a confirmation with QR codes is ~50 KB. */
const MAX_BODY_BYTES = 3_000_000
const MAX_RECIPIENTS = 10
const MAX_ATTACHMENTS = 20
const EMAIL_PATTERN = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/

interface RelayAttachment {
  filename: string
  /** Base64. */
  content: string
  contentType?: string
  /** Content-ID for inline images referenced as `cid:…` in the HTML. */
  cid?: string
}

interface RelayMessage {
  to: string[]
  subject: string
  text?: string
  html?: string
  attachments?: RelayAttachment[]
}

/**
 * POST /api/internal/send-email
 *
 * Email relay for the ParkVega API. The API's host (DigitalOcean) blocks the
 * SMTP ports, so the API posts each email here over HTTPS and this route
 * sends it through the Hostinger mailbox over SMTP (Vercel allows 587/465).
 *
 * Only the API may call it: each request is signed with the shared
 * EMAIL_RELAY_SECRET (HMAC-SHA256 of "<timestamp>.<raw body>", in
 * `x-relay-signature`, with the Unix timestamp in `x-relay-timestamp`).
 * The From address is always SMTP_FROM, whatever the caller sends, so the
 * route can't be used to send as anyone else.
 *
 * Body: the message (to, subject, text, html, attachments with base64
 * content), or `{ "verify": true }` to check the SMTP login without sending.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.EMAIL_RELAY_SECRET ?? ''
  const smtp = smtpSettings()
  if (!secret || !smtp) {
    return NextResponse.json(
      { message: 'Email relay is not configured (EMAIL_RELAY_SECRET and SMTP_* settings).' },
      { status: 503 },
    )
  }

  const raw = await request.text()
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
    return NextResponse.json({ message: 'Message too large.' }, { status: 413 })
  }
  if (
    !validSignature(
      secret,
      request.headers.get('x-relay-timestamp'),
      request.headers.get('x-relay-signature'),
      raw,
    )
  ) {
    return NextResponse.json({ message: 'Forbidden.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ message: 'Body is not valid JSON.' }, { status: 400 })
  }

  const transporter = getTransporter(smtp)

  if (isVerify(body)) {
    try {
      await transporter.verify()
      return NextResponse.json({ ok: true, from: smtp.from })
    } catch (error) {
      return smtpFailure(error)
    }
  }

  const message = parseMessage(body)
  if (typeof message === 'string') {
    return NextResponse.json({ message }, { status: 400 })
  }

  try {
    const info = await transporter.sendMail({
      from: smtp.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments?.map((attachment) => ({
        filename: attachment.filename,
        content: Buffer.from(attachment.content, 'base64'),
        contentType: attachment.contentType,
        cid: attachment.cid,
      })),
    })
    return NextResponse.json({ sent: true, messageId: info.messageId })
  } catch (error) {
    return smtpFailure(error)
  }
}

interface SmtpSettings {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

function smtpSettings(): SmtpSettings | null {
  const host = (process.env.SMTP_HOST ?? '').trim()
  const user = (process.env.SMTP_USER ?? '').trim()
  const pass = process.env.SMTP_PASS ?? ''
  if (!host || !user || !pass) return null
  const port = Number.parseInt(process.env.SMTP_PORT ?? '587', 10) || 587
  const from = (process.env.SMTP_FROM ?? '').trim() || `Park Vega <${user}>`
  return { host, port, user, pass, from }
}

/** Reused across requests while the function instance stays warm. */
let cached: { key: string; transporter: Transporter } | null = null

function getTransporter(smtp: SmtpSettings): Transporter {
  const key = `${smtp.host}:${smtp.port}:${smtp.user}:${smtp.pass}`
  if (cached?.key === key) return cached.transporter
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  cached = { key, transporter }
  return transporter
}

/** Checks the HMAC and that the timestamp is recent. Constant-time compare. */
function validSignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false
  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_CLOCK_SKEW_S) return false
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function isVerify(body: unknown): boolean {
  return typeof body === 'object' && body !== null && (body as { verify?: unknown }).verify === true
}

/** The message, or a reason it was refused. */
function parseMessage(body: unknown): RelayMessage | string {
  if (typeof body !== 'object' || body === null) return 'Body must be an object.'
  const { to, subject, text, html, attachments } = body as Record<string, unknown>

  if (!Array.isArray(to) || to.length === 0 || to.length > MAX_RECIPIENTS) {
    return `"to" must list 1 to ${MAX_RECIPIENTS} addresses.`
  }
  if (!to.every((address) => typeof address === 'string' && EMAIL_PATTERN.test(address))) {
    return '"to" has an invalid address.'
  }
  if (typeof subject !== 'string' || !subject.trim()) return '"subject" is required.'
  if (text !== undefined && typeof text !== 'string') return '"text" must be a string.'
  if (html !== undefined && typeof html !== 'string') return '"html" must be a string.'
  if (!text && !html) return 'Either "text" or "html" is required.'

  let parsedAttachments: RelayAttachment[] | undefined
  if (attachments !== undefined) {
    if (!Array.isArray(attachments) || attachments.length > MAX_ATTACHMENTS) {
      return `"attachments" must be a list of at most ${MAX_ATTACHMENTS}.`
    }
    const valid = attachments.every(
      (a: unknown) =>
        typeof a === 'object' &&
        a !== null &&
        typeof (a as RelayAttachment).filename === 'string' &&
        typeof (a as RelayAttachment).content === 'string' &&
        ['string', 'undefined'].includes(typeof (a as RelayAttachment).contentType) &&
        ['string', 'undefined'].includes(typeof (a as RelayAttachment).cid),
    )
    if (!valid) return 'Each attachment needs a filename and base64 content.'
    parsedAttachments = attachments as RelayAttachment[]
  }

  return {
    to: to as string[],
    subject,
    text: text as string | undefined,
    html: html as string | undefined,
    attachments: parsedAttachments,
  }
}

/** 502 with nodemailer's code, so the API can log why and retry. */
function smtpFailure(error: unknown): NextResponse {
  const { code, responseCode, message } = (error ?? {}) as {
    code?: string
    responseCode?: number
    message?: string
  }
  console.error(`send-email relay: SMTP failed (${code ?? responseCode ?? 'unknown'}): ${message}`)
  return NextResponse.json(
    { message: `SMTP failed: ${message ?? 'unknown error'}`, code: code ?? null, responseCode: responseCode ?? null },
    { status: 502 },
  )
}
