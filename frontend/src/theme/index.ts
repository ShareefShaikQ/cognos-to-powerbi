import { createTheme, type ThemeOptions, type PaletteMode } from '@mui/material/styles';
import { palette, typography, radius } from './tokens';

declare module '@mui/material/styles' {
  interface Palette {
    pipeline: {
      flow: string;
      flowSoft: string;
    };
  }
  interface PaletteOptions {
    pipeline?: {
      flow: string;
      flowSoft: string;
    };
  }
}

const baseOptions: ThemeOptions = {
  typography: {
    fontFamily: typography.body,
    h1: { fontFamily: typography.display, fontWeight: 700, letterSpacing: '-0.02em' },
    h2: { fontFamily: typography.display, fontWeight: 700, letterSpacing: '-0.02em' },
    h3: { fontFamily: typography.display, fontWeight: 600, letterSpacing: '-0.01em' },
    h4: { fontFamily: typography.display, fontWeight: 600 },
    h5: { fontFamily: typography.display, fontWeight: 600 },
    h6: { fontFamily: typography.display, fontWeight: 600 },
    subtitle1: { fontFamily: typography.body, fontWeight: 500 },
    subtitle2: { fontFamily: typography.body, fontWeight: 500 },
    button: { fontFamily: typography.body, fontWeight: 600, textTransform: 'none' },
    overline: { fontFamily: typography.mono, letterSpacing: '0.08em' },
    caption: { fontFamily: typography.body },
  },
  shape: { borderRadius: radius.md },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: radius.sm, paddingInline: 16 },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: { borderRadius: radius.lg },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: radius.sm, fontWeight: 600 },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { fontFamily: typography.body, fontSize: 12 },
      },
    },
  },
};

export function buildTheme(mode: PaletteMode) {
  const isLight = mode === 'light';

  return createTheme({
    ...baseOptions,
    palette: {
      mode,
      primary: {
        main: palette.navy[700],
        dark: palette.navy[900],
        light: palette.navy[500],
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: palette.amber[500],
        dark: palette.amber[600],
        light: palette.amber[400],
        contrastText: palette.navy[900],
      },
      success: { main: palette.success },
      warning: { main: palette.warning },
      error: { main: palette.error },
      info: { main: palette.info },
      pipeline: {
        flow: palette.amber[500],
        flowSoft: palette.amber[100],
      },
      background: {
        default: isLight ? palette.slate[50] : palette.slate[950],
        paper: isLight ? '#FFFFFF' : palette.slate[900],
      },
      text: {
        primary: isLight ? palette.slate[900] : palette.slate[100],
        secondary: isLight ? palette.slate[500] : palette.slate[300],
      },
      divider: isLight ? palette.slate[200] : palette.slate[700],
    },
  });
}
