import type { Config } from 'tailwindcss'
import tailwindcssAnimate from 'tailwindcss-animate'
import tailwindcssReactAriaComponents from 'tailwindcss-react-aria-components'

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // Untitled UI design tokens
      colors: {
        // Brand — override once Untitled UI tokens are imported
        brand: {
          25: '#F5FEFF',
          50: '#F0FDFF',
          100: '#CCFBFF',
          200: '#99F6FF',
          300: '#66EFFE',
          400: '#22DFFE',
          500: '#06C1DE',
          600: '#089BB8',
          700: '#0C7A94',
          800: '#116478',
          900: '#134E5F',
          950: '#062E3F',
        },
        // Neutrals
        gray: {
          25: '#FCFCFD',
          50: '#F9FAFB',
          100: '#F2F4F7',
          200: '#E4E7EC',
          300: '#D0D5DD',
          400: '#98A2B3',
          500: '#667085',
          600: '#475467',
          700: '#344054',
          800: '#1D2939',
          900: '#101828',
          950: '#0C111D',
        },
        // Semantic
        success: {
          50: '#ECFDF3',
          500: '#12B76A',
          700: '#027A48',
        },
        warning: {
          50: '#FFFAEB',
          500: '#F79009',
          700: '#B54708',
        },
        error: {
          50: '#FEF3F2',
          500: '#F04438',
          700: '#B42318',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xs: '4px',
        sm: '6px',
        md: '8px',
        lg: '10px',
        xl: '12px',
        '2xl': '16px',
        '3xl': '20px',
        '4xl': '24px',
      },
      boxShadow: {
        xs: '0px 1px 2px 0px rgba(16, 24, 40, 0.05)',
        sm: '0px 1px 3px 0px rgba(16, 24, 40, 0.10), 0px 1px 2px 0px rgba(16, 24, 40, 0.06)',
        md: '0px 4px 8px -2px rgba(16, 24, 40, 0.10), 0px 2px 4px -2px rgba(16, 24, 40, 0.06)',
        lg: '0px 12px 16px -4px rgba(16, 24, 40, 0.08), 0px 4px 6px -2px rgba(16, 24, 40, 0.03)',
        xl: '0px 20px 24px -4px rgba(16, 24, 40, 0.08), 0px 8px 8px -4px rgba(16, 24, 40, 0.03)',
        '2xl': '0px 24px 48px -12px rgba(16, 24, 40, 0.18)',
        '3xl': '0px 32px 64px -12px rgba(16, 24, 40, 0.14)',
      },
    },
  },
  plugins: [tailwindcssAnimate, tailwindcssReactAriaComponents],
}

export default config
