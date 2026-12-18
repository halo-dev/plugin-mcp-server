import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss'
import formkitVariants from '@formkit/themes/unocss'
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss'

const haloDesignTokens = presetHaloDesignTokens({ preset: 'wind4' })
const haloColors = {
  name: '@halo-dev/design-tokens/colors',
  theme: {
    colors: haloDesignTokens.theme.colors,
  },
}

const wind4 = presetWind4({
  dark: {
    dark: '[data-theme="dark"]',
  },
  variablePrefix: 'mcp-server-',
  preflights: {
    reset: false,
    theme: false,
  },
})

const text = {
  xs: ['var(--text-xs, 0.75rem)', 'var(--text-xs--line-height, 1rem)'],
  sm: ['var(--text-sm, 0.875rem)', 'var(--text-sm--line-height, 1.25rem)'],
  xl: ['var(--text-xl, 1.25rem)', 'var(--text-xl--line-height, 1.75rem)'],
}

const fontWeight = {
  normal: 'var(--font-weight-normal, 400)',
  medium: 'var(--font-weight-medium, 500)',
  semibold: 'var(--font-weight-semibold, 600)',
}

export default defineConfig({
  presets: [wind4, haloColors, formkitVariants()],
  rules: [
    [
      /^text-(xs|sm|xl)$/,
      ([, key]) => ({
        'font-size': text[key][0],
        'line-height': text[key][1],
      }),
    ],
    [
      /^font-(normal|medium|semibold)$/,
      ([, key]) => ({
        'font-weight': fontWeight[key],
      }),
    ],
    [
      /^rounded-(md|lg)$/,
      ([, key]) => ({
        'border-radius': haloDesignTokens.theme.radius[key],
      }),
    ],
    [
      'transition-colors',
      {
        'transition-property':
          'color, background-color, border-color, text-decoration-color, fill, stroke',
        'transition-timing-function':
          'var(--default-transition-timing-function, cubic-bezier(0.4, 0, 0.2, 1))',
        'transition-duration': 'var(--default-transition-duration, 0.15s)',
      },
    ],
  ],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      `halo-plugins.mcp-server.${layer === 'default' ? 'utilities' : layer}`,
  },
  transformers: [transformerCompileClass()],
})
