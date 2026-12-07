import { createHmac, timingSafeEqual } from 'crypto'

/**
 * Minimal Razorpay client: create an order, check the Checkout signature and the webhook signature.
 * Test keys (rzp_test_…) take fake payments; live keys (rzp_live_…) charge for real — no code change.
 */
export function razorpayKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET
  return keyId && keySecret ? { keyId, keySecret } : null
}

export interface RazorpayOrder {
  id: string
  amount: number
  currency: string
}

/** `amount` is in whole rupees; Razorpay works in paise. */
export async function createRazorpayOrder(amount: number, receipt: string, notes: Record<string, string>): Promise<RazorpayOrder> {
  const keys = razorpayKeys()
  if (!keys) throw new Error('Razorpay keys are not set')
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amount * 100, currency: 'INR', receipt: receipt.slice(0, 40), notes }),
  })
  if (!res.ok) throw new Error(`Razorpay order failed (${res.status}): ${await res.text()}`)
  return (await res.json()) as RazorpayOrder
}

function hmacMatches(secret: string, payload: string | Buffer, signature: string) {
  const expected = Buffer.from(createHmac('sha256', secret).update(payload).digest('hex'))
  const given = Buffer.from(signature)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** The signature Checkout hands the browser after a successful payment. */
export function validCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const keys = razorpayKeys()
  return !!keys && hmacMatches(keys.keySecret, `${orderId}|${paymentId}`, signature)
}

/** X-Razorpay-Signature on webhooks, computed over the exact raw request body. */
export function validWebhookSignature(rawBody: Buffer, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  return !!secret && hmacMatches(secret, rawBody, signature)
}
