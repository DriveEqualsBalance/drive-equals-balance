import { auth } from '@/lib/auth/server'

/**
 * Neon Auth's handler, outside `/api/` because vercel.json sends all of `/api/*` to Go.
 * The browser client (src/lib/auth/client.js) points here; src/proxy.js leaves `/auth/*` alone.
 */
export const { GET, POST, PUT, DELETE, PATCH } = auth.handler()
