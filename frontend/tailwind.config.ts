import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: 'var(--primary)',
        'medical-cyan': 'var(--medical-cyan)',
        surface: 'var(--surface)',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans Variable', 'sans-serif'],
        mono: ['JetBrains Mono Variable', 'monospace'],
      },
    },
  },
} satisfies Config;
