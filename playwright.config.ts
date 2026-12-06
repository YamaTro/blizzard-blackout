import { defineConfig } from '@playwright/test'

const previewURL = 'http://127.0.0.1:4173/blizzard-blackout/'
const publicURL = process.env.PLAYWRIGHT_BASE_URL

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: publicURL ?? previewURL,
    browserName: 'chromium',
    viewport: { width: 1440, height: 1080 },
  },
  webServer: publicURL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: previewURL,
  },
})
