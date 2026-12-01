import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The logo is a full-bleed square, so no extra padding is needed:
// iOS and Android apply their own rounded mask.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0 },
    apple: { ...minimal2023Preset.apple, padding: 0 },
  },
  images: ['public/logo.svg'],
})
