/** The notification server (push-server/). VITE_PUSH_SERVER overrides it for local testing. */
export const PUSH_SERVER_URL: string =
  import.meta.env.VITE_PUSH_SERVER ?? 'https://myprogress-push.fotiskechagias.workers.dev'

/** Public half of the key that signs our pushes (the private half is a secret on the server). */
export const VAPID_PUBLIC_KEY = 'BHiFMwnRsCGL8SpnP8_rbS4HUAhiELNgTU4Mmg0FiCjTvRlSLuArL-8kI9i8LjajGpBYIodBQubto_OE_NDZh6A'
