import { createClient } from '@blinkdotnew/sdk'

export const blink = createClient({
  projectId: import.meta.env.VITE_BLINK_PROJECT_ID || 'krikbuzz-live-fghae97p',
  publishableKey: import.meta.env.VITE_BLINK_PUBLISHABLE_KEY || 'blnk_pk_3koepEsMhQULGC0kq3_ZWlCLH5UHbOY_',
  authRequired: false,
  auth: { mode: 'managed' },
})
