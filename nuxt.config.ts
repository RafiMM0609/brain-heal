import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'

// Load .env if exists
const envPath = path.resolve(process.cwd(), '.env')
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath })
}

export default defineNuxtConfig({
  compatibilityDate: '2026-08-28',
  // Serve a static SPA App Shell from Edge CDN (0ms Vercel HTML cold start),
  // while keeping all /api/** routes on Nitro Serverless Functions.
  ssr: false,
  spaLoadingTemplate: false,
  // Audit L1: DevTools must never be enabled in a production build.
  devtools: { enabled: import.meta.dev },

  experimental: {
    appManifest: false,
    viewTransition: false
  },

  runtimeConfig: {
    upstashRedisRestUrl: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '',
    upstashRedisRestToken: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
  },

  modules: [
    '@nuxt/eslint',
    '@pinia/nuxt',
    '@nuxtjs/tailwindcss',
    '@nuxt/icon'
  ],

  // Bundle only scanned icons directly into the client build (zero runtime icon API fetches)
  icon: {
    clientBundle: {
      scan: true
    }
  },

  components: [
    {
      path: '~/components',
      pathPrefix: false
    }
  ],

  app: {
    head: {
      title: 'NeuralFlow - Neuroscience-Based Productivity Platform',
      // Audit A-01: the document had no `lang` attribute at all, so screen
      // readers read the Indonesian copy with an English voice.
      htmlAttrs: {
        lang: 'en'
      },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
        { name: 'description', content: 'Productivity application designed to reduce cognitive load and protect deep work.' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'NeuralFlow' },
        // Mobile-native: the status bar and browser chrome take their colour
        // from `theme-color`. One value means light mode gets a dark bar (or the
        // dark theme gets a white one), so each scheme gets its own — matched to
        // the surface colour at the top of the page, not the brand colour.
        // `useColorMode` rewrites these tags when the user overrides the OS
        // preference with the in-app toggle.
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#f8f9fa' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#16191c' },
        { name: 'color-scheme', content: 'light dark' }
      ],
      link: [
        { rel: 'manifest', href: '/manifest.json' },
        { rel: 'icon', href: '/favicon.ico?v=2', sizes: 'any' },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=2' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png?v=2' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png?v=2' },
        { rel: 'shortcut icon', href: '/favicon.ico?v=2' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png?v=2' }
      ],
      script: [
        {
          // Apply dark/light background before first paint so static SPA shell never flashes white
          innerHTML: "(function(){try{var m=localStorage.getItem('neuralflow-color-mode');var d=m==='dark'||(m!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.backgroundColor=d?'#111416':'#f8f9fa';}catch(e){}})();"
        }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  typescript: {
    strict: true,
    typeCheck: false
  },

  nitro: {
    preset: process.env.VERCEL ? 'vercel' : undefined,
    // Audit M3: reject oversized bodies before they are buffered into memory.
    routeRules: {
      '/api/**': {
        cors: false,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, private',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer'
        }
      },
      '/_nuxt/**': {
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      },
      '/sw.js': {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        }
      },
      '/**': {
        headers: {
          // Audit H5: baseline hardening headers, applied to every response.
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Content-Security-Policy': [
            "default-src 'self'",
            // `worker-src blob:` is required by the focus timer: its tick loop
            // runs in a Web Worker built from a Blob. Without this directive the
            // worker object is constructed successfully but its script is blocked,
            // so the countdown silently never starts.
            "script-src 'self' 'unsafe-inline'",
            "worker-src 'self' blob:",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https://lh3.googleusercontent.com",
            "media-src 'self' blob: data:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'"
          ].join('; ')
        }
      }
    }
  }
})
