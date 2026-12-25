import { appContent } from '@/lib/app-content'

/** The phone app's content (src/lib/app-content.js), built once per deployment. */
export const dynamic = 'force-static'

export const GET = () => Response.json(appContent())
