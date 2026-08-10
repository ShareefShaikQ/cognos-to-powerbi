/**
 * Design tokens for the Cognos → Power BI Migration Platform.
 *
 * Palette rationale:
 *  - "Migration Navy" is the anchor: steady, enterprise, trustworthy — the color of
 *    the pipeline itself.
 *  - "Flow Amber" is the signature accent: it represents data in motion (the spark
 *    that moves a report from Cognos to Power BI). Used sparingly for active states,
 *    progress, and the pipeline motif — never as a background.
 *  - Status colors borrow the register of the Microsoft 365 suite (Excel green,
 *    Outlook/Teams red) since this tool lives next to those apps in an analyst's day.
 */

export const palette = {
  navy: {
    900: '#0B1E3D',
    800: '#122A52',
    700: '#1B3A6B',
    600: '#274B85',
    500: '#3A62A3',
    100: '#E7ECF5',
  },
  amber: {
    600: '#C98A00',
    500: '#F2B705',
    400: '#F7CB3E',
    100: '#FCF0CC',
  },
  slate: {
    950: '#0D1117',
    900: '#161B22',
    800: '#1F2733',
    700: '#2B3542',
    500: '#5B6675',
    300: '#AEB7C2',
    200: '#D6DCE3',
    100: '#EDF0F3',
    50: '#F7F9FA',
  },
  success: '#107C41',
  warning: '#F7B500',
  error: '#C4314B',
  info: '#2B6CE0',
} as const;

export const typography = {
  display: "'Space Grotesk', 'Segoe UI', sans-serif",
  body: "'Inter', 'Segoe UI', sans-serif",
  mono: "'IBM Plex Mono', 'Cascadia Code', monospace",
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
};

export const layoutMetrics = {
  sidebarWidth: 264,
  sidebarCollapsedWidth: 76,
  topNavHeight: 64,
};
