import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        compact: { max: '1100px' },
        narrow: { max: '950px' },
        mobile: { max: '680px' },
        tiny: { max: '370px' },
      },
      colors: {
        primary: 'var(--primary)',
        'medical-cyan': 'var(--medical-cyan)',
        surface: 'var(--surface)',
        canvas: 'var(--canvas)',
        line: 'var(--line)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        danger: 'var(--danger)',
        warning: 'var(--warning)',
        success: 'var(--success)',
        'blue-soft': 'var(--blue-soft)',
        'amber-soft': 'var(--amber-soft)',
        'green-soft': 'var(--green-soft)',
        'red-soft': 'var(--red-soft)',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans Variable', 'sans-serif'],
        mono: ['JetBrains Mono Variable', 'monospace'],
      },
    },
  },
} satisfies Config;
