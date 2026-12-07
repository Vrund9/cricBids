/** What the API returns from checkout when billing runs through Razorpay. */
export interface RazorpayCheckout {
  keyId: string
  orderId: string
  /** Paise */
  amount: number
  currency: string
  description: string
  prefill: { name: string; email: string }
}

export interface RazorpaySuccess {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface RazorpayInstance {
  open(): void
  on(event: 'payment.failed', cb: (r: { error: { description?: string } }) => void): void
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance
  }
}

/** Thrown when the organiser closes Checkout without paying. */
export class CheckoutCancelled extends Error {
  constructor() {
    super('Payment cancelled')
  }
}

let loading: Promise<void> | null = null

function loadScript() {
  if (window.Razorpay) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('Couldn’t load the payment window. Check your connection and try again.'))
    }
    document.body.appendChild(s)
  })
  return loading
}

/**
 * Open Razorpay Checkout for an order. Resolves with the signed result once paid; rejects with
 * CheckoutCancelled if the window is closed. A failed attempt keeps the window open so the
 * organiser can retry with another method — `onFailed` just reports it.
 */
export async function payWithRazorpay(c: RazorpayCheckout, onFailed: (message: string) => void): Promise<RazorpaySuccess> {
  await loadScript()
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: c.keyId,
      order_id: c.orderId,
      amount: c.amount,
      currency: c.currency,
      name: 'BidWicket',
      description: c.description,
      prefill: c.prefill,
      theme: { color: '#9fd400' },
      handler: (r: RazorpaySuccess) => resolve(r),
      modal: { ondismiss: () => reject(new CheckoutCancelled()) },
    })
    rzp.on('payment.failed', (r) => onFailed(r.error.description || 'Payment failed — try another method'))
    rzp.open()
  })
}
