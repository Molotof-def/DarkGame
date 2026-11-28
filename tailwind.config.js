/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          base: '#080910',
          secondary: '#10121C',
          card: '#141725',
          cardHover: '#181B2C',
          elevated: '#1C2032',
        },
        accent: {
          purple: '#A855F7',
          purpleDim: '#7C3AED',
          purpleGlow: 'rgba(168, 85, 247, 0.5)',
          cyan: '#22D3EE',
          cyanDim: '#0891B2',
          cyanGlow: 'rgba(34, 211, 238, 0.5)',
        },
        rank: {
          iron: '#8B8B8B',
          silver: '#C0C0C0',
          gold: '#FFD700',
          platinum: '#7FFFD4',
          diamond: '#22D3EE',
          master: '#A855F7',
          grandmaster: '#FF3D71',
        },
        rarity: {
          common: '#9CA3AF',
          rare: '#3B82F6',
          epic: '#A855F7',
          legendary: '#FFD700',
          secret: '#FF3D71',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', 'sans-serif'],
        mono: ['DM Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        neon: '0 0 20px rgba(168, 85, 247, 0.35)',
        neonCyan: '0 0 20px rgba(34, 211, 238, 0.35)',
        card: '0 8px 32px rgba(0, 0, 0, 0.45)',
        glow: '0 0 40px rgba(168, 85, 247, 0.25)',
      },
      backgroundImage: {
        'grid-faint':
          "linear-gradient(rgba(168,85,247,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(168,85,247,0.04) 1px, transparent 1px)",
        'radial-fade':
          'radial-gradient(ellipse at top, rgba(168,85,247,0.12), transparent 60%)',
      },
      backgroundSize: {
        grid: '40px 40px',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-down': 'slideDown 0.3s ease-out',
        'pulse-glow': 'pulseGlow 2.5s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
        'spin-slow': 'spin 8s linear infinite',
        'shimmer': 'shimmer 2.5s linear infinite',
        'pop': 'pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'scan': 'scan 3s linear infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pop: {
          '0%': { transform: 'scale(0.85)', opacity: '0' },
          '60%': { transform: 'scale(1.04)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
    },
  },
  plugins: [],
};
