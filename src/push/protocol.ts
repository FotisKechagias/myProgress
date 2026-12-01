// Shared by the app and the notification server (push-server/), so both agree on the format.

/** What a notification says and where tapping it goes. */
export interface PushContent {
  /** Lets the service worker fill in live numbers, e.g. 'finance-weekly'. */
  kind: string
  title: string
  body: string
  /** In-app route, e.g. '#/finance'. */
  url: string
  /** Seconds the push service keeps trying while the phone is offline. */
  ttl?: number
}

/**
 * When to send. Times are 'HH:MM' in the device's time zone; weekdays are 0 = Monday … 6 = Sunday.
 * The server checks every rule once a minute.
 */
export type Rule =
  | { id: string; type: 'once'; at: number; push: PushContent }
  | { id: string; type: 'daily'; time: string; weekdays?: number[]; push: PushContent }
  | { id: string; type: 'monthly'; day: number; time: string; push: PushContent }
  | { id: string; type: 'interval'; from: string; to: string; every: number; weekdays?: number[]; push: PushContent }

/** A browser PushSubscription as JSON. */
export interface SubscriptionJSON {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/** Body of POST /devices/:id */
export interface DeviceUpdate {
  secret: string
  subscription?: SubscriptionJSON
  timeZone: string
  rules: Rule[]
}

/** What every push carries. */
export interface PushMessage extends PushContent {
  /** A newer notification with the same tag replaces the older one. */
  tag: string
}
