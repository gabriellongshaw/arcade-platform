export const GAME = {
  id: 'dash',
  name: 'Dash',
  author: 'Gabriel Longshaw',

  title: 'Dash | Endless Runner',
  description: 'A fast, modern endless runner. Jump, slide and double jump in side view or third person, collect coins, and unlock colours, characters, hats and worlds.',
  manifestDescription: 'A fast, modern endless runner. Jump, slide and double jump in side view or third person.',
  keywords: 'Dash, endless runner, runner game, third person runner, web game, browser game, Gabriel Longshaw',
  tagline: "Run. Jump. Slide. Don't stop.",
  siteUrl: 'https://www.gabriellongshaw.co.uk/projects/Dash/',
  preview: { width: 1100, height: 620, alt: 'Dash, a fast endless runner' },
  orientation: 'landscape',

  playPath: 'mode/',
  guide: true,

  theme: { light: '#f3faf6', dark: '#0b1512', accent: '#10b981' },
  toast: {
    light: '--bg:#ffffff;--fg:#10261b;--meta:rgba(16,38,27,.7);--line:#d3eadc;--soft:#e3f4ea;--soft-hover:#cdecd9;--accent:#047857;--on-accent:#ffffff;--shadow:0 10px 30px rgba(16,185,129,.18),0 2px 8px rgba(16,38,27,.08)',
    dark: '--bg:#14231c;--fg:#e8f7ef;--meta:rgba(232,247,239,.6);--line:#234134;--soft:#183226;--soft-hover:#204131;--accent:#10b981;--on-accent:#04170e;--shadow:0 10px 30px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.3)'
  },

  firestore: true,
  apiUrl: 'https://dash-gamma-cyan.vercel.app/api/game',
  origins: [],

  csp: {
    playPages: ['play/index.html'],
    play: {
      script: "'unsafe-inline' https://*.googlesyndication.com https://*.google.com https://*.doubleclick.net https://*.adtrafficquality.google",
      connect: 'https://*.googlesyndication.com https://*.google.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.gstatic.com',
      frame: 'https://*.googlesyndication.com https://*.google.com https://*.doubleclick.net https://*.adtrafficquality.google'
    }
  },

  release: { repo: 'gabriellongshaw/Dash', tagPrefix: 'v' },

  copy: {
    players: 'runners',
    lookDesc: 'Your character, colour and hat',
    lookAria: 'Character look',
    shopDescription: 'Spend your Dash coins on new colours, characters, hats and worlds.'
  },
  messages: {
    saveError: {
      rules: 'Cloud saves are not set up yet.',
      anon: 'Guest saves are not enabled yet. Sign in to play with a saved account.',
      offline: 'Could not reach cloud saves. Check your connection.'
    }
  },

  ejected: []
};