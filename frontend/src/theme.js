import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  typography: {
    fontFamily: 'var(--font-primary)',
  },
  palette: {
    primary: {
      light: 'var(--color-primary-light)',
      main: 'var(--color-primary-main)',
      dark: 'var(--color-primary-dark)',
    },
    secondary: {
      light: 'var(--color-secondary-light)',
      main: 'var(--color-secondary-main)',
      dark: 'var(--color-secondary-dark)',
    },
    info: {
      light: 'var(--color-info-light)',
      main: 'var(--color-info-main)',
      dark: 'var(--color-info-dark)',
    },
    success: {
      light: 'var(--color-success-light)',
      main: 'var(--color-success-main)',
      dark: 'var(--color-success-dark)',
    },
    warning: {
      light: 'var(--color-warning-light)',
      main: 'var(--color-warning-main)',
      dark: 'var(--color-warning-dark)',
    },
    error: {
      light: 'var(--color-error-light)',
      main: 'var(--color-error-main)',
      dark: 'var(--color-error-dark)',
    },
    grey: {
      100: 'var(--color-grey-100)',
      200: 'var(--color-grey-200)',
      300: 'var(--color-grey-300)',
      400: 'var(--color-grey-400)',
      500: 'var(--color-grey-500)',
      600: 'var(--color-grey-600)',
      700: 'var(--color-grey-700)',
      800: 'var(--color-grey-800)',
      900: 'var(--color-grey-900)',
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
        },
      },
    },
  },
});

export default theme;
