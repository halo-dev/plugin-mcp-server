import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss'
import formkitVariants from '@formkit/themes/unocss'
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss'

const haloDesignTokens = {
  ...presetHaloDesignTokens({ preset: 'wind4' }),
  preflights: [],
}

const wind4 = presetWind4({
  dark: {
    dark: '[data-theme="dark"]',
  },
  preflights: {
    reset: false,
  },
})

// Vue scoped mode rewrites `:root, :host` inside the theme preflight so it
// never matches. Scope the generated theme variables to the component subtree.
for (const preflight of wind4.preflights ?? []) {
  if (preflight.layer !== 'theme' || !preflight.getCSS) {
    continue
  }

  const getCSS = preflight.getCSS
  preflight.getCSS = (context) => getCSS(context)?.replaceAll(':root, :host', '*')
}

export default defineConfig({
  presets: [wind4, haloDesignTokens, formkitVariants()],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'default' ? 'mcp-server.utilities' : `mcp-server.${layer}`,
  },
  transformers: [transformerCompileClass()],
})
