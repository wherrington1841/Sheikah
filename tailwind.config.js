/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // BotW/Sheikah color scheme
        primary: {
          50: '#ecfeff',
          100: '#cffafe', 
          200: '#a5f3fc',
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4', // Main cyan
          600: '#0891b2',
          700: '#0e7490',
          800: '#155e75',
          900: '#164e63',
        },
        sheikah: {
          bg: '#0f172a',      // Very dark slate
          card: '#1e293b',    // Dark slate  
          border: '#334155',  // Slate
          text: '#f1f5f9',    // Light slate
          accent: '#06b6d4',  // Cyan
          glow: '#22d3ee',    // Bright cyan
        },
        botw: {
          dark: '#0c1426',    // Deep blue-black
          slate: '#1a202c',   // Dark slate-blue
          blue: '#2d3748',    // Medium slate
          cyan: '#00f5ff',    // Bright neon cyan
          amber: '#fbbf24',   // Gold/amber for accents
        }
      },
      backgroundImage: {
        'sheikah-pattern': "radial-gradient(circle at 25% 25%, #06b6d4 2px, transparent 2px), radial-gradient(circle at 75% 75%, #22d3ee 1px, transparent 1px)",
        'sheikah-grid': "linear-gradient(rgba(6, 182, 212, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(6, 182, 212, 0.1) 1px, transparent 1px)",
      },
      boxShadow: {
        'sheikah': '0 0 20px rgba(6, 182, 212, 0.3)',
        'sheikah-lg': '0 0 30px rgba(6, 182, 212, 0.4)',
        'glow': '0 0 15px rgba(34, 211, 238, 0.6)',
      },
      animation: {
        'pulse-cyan': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'sheikah-flash': 'sheikahFlash 0.8s ease-in-out infinite',
        'tower-drip': 'towerDrip 2s ease-in-out infinite',
        'energy-flow': 'energyFlow 3s ease-in-out infinite',
        'category-flash': 'categoryFlash 1.5s ease-in-out infinite',
        'modal-glow': 'modalGlow 3s ease-in-out infinite',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 5px rgba(6, 182, 212, 0.5)' },
          '100%': { boxShadow: '0 0 20px rgba(34, 211, 238, 0.8)' },
        },
        sheikahFlash: {
          '0%, 100%': { 
            boxShadow: '0 0 10px rgba(6, 182, 212, 0.3)',
            borderColor: 'rgba(6, 182, 212, 0.5)'
          },
          '50%': { 
            boxShadow: '0 0 25px rgba(34, 211, 238, 0.9), inset 0 0 10px rgba(34, 211, 238, 0.3)',
            borderColor: 'rgba(34, 211, 238, 1)'
          },
        },
        towerDrip: {
          '0%': { 
            background: 'linear-gradient(180deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%)',
            boxShadow: '0 0 15px rgba(6, 182, 212, 0.4)'
          },
          '50%': { 
            background: 'linear-gradient(180deg, rgba(34, 211, 238, 0.4) 0%, rgba(6, 182, 212, 0.1) 100%)',
            boxShadow: '0 0 30px rgba(34, 211, 238, 0.7)'
          },
          '100%': { 
            background: 'linear-gradient(180deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%)',
            boxShadow: '0 0 15px rgba(6, 182, 212, 0.4)'
          },
        },
        energyFlow: {
          '0%, 100%': { 
            transform: 'scale(1)',
            boxShadow: '0 0 15px rgba(6, 182, 212, 0.5)',
          },
          '50%': { 
            transform: 'scale(1.02)',
            boxShadow: '0 0 25px rgba(34, 211, 238, 0.8), inset 0 0 5px rgba(34, 211, 238, 0.2)',
          },
        },
        categoryFlash: {
          '0%': { 
            transform: 'scale(1)',
            backgroundColor: 'rgba(6, 182, 212, 0.15)',
            borderColor: 'rgba(34, 211, 238, 0.7)',
            boxShadow: '0 0 25px rgba(6, 182, 212, 0.5)',
          },
          '50%': { 
            transform: 'scale(1.02)',
            backgroundColor: 'rgba(6, 182, 212, 0.25)',
            borderColor: 'rgba(34, 211, 238, 1)',
            boxShadow: '0 0 35px rgba(34, 211, 238, 0.8), inset 0 0 15px rgba(34, 211, 238, 0.1)',
          },
          '100%': { 
            transform: 'scale(1)',
            backgroundColor: 'rgba(6, 182, 212, 0.15)',
            borderColor: 'rgba(34, 211, 238, 0.7)',
            boxShadow: '0 0 25px rgba(6, 182, 212, 0.5)',
          },
        },
        modalGlow: {
          '0%, 100%': { 
            boxShadow: '0 0 20px rgba(6, 182, 212, 0.4)',
          },
          '50%': { 
            boxShadow: '0 0 30px rgba(34, 211, 238, 0.6)',
          },
        }
      }
    },
  },
  plugins: [],
}
