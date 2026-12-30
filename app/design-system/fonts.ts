import localFont from 'next/font/local';

const serif = localFont({
  src: [
    { path: './fonts/instrumentserif/InstrumentSerif-Regular.ttf', weight: '400', style: 'normal' },
    { path: './fonts/instrumentserif/InstrumentSerif-Italic.ttf', weight: '400', style: 'italic' },
  ],
  variable: '--ds-serif',
  adjustFontFallback: 'Times New Roman',
  display: 'swap',
});

const sans = localFont({
  src: './fonts/inter/Inter[opsz,wght].ttf',
  weight: '100 900',
  style: 'normal',
  variable: '--ds-sans',
  display: 'swap',
});

const mono = localFont({
  src: './fonts/jetbrainsmono/JetBrainsMono[wght].ttf',
  weight: '100 800',
  style: 'normal',
  variable: '--ds-mono',
  display: 'swap',
  preload: false,
});

export const designFonts = `${serif.variable} ${sans.variable} ${mono.variable}`;
