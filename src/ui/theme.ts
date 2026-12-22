import { createTheme } from '@mui/material/styles';

const font = '"Bricolage Grotesque Variable", system-ui, sans-serif';

export const theme = createTheme({
  palette: {
    primary: { main: '#12372a', contrastText: '#ffffff' },
    secondary: { main: '#ffce3a', contrastText: '#12372a' },
    success: { main: '#1f7a4d' },
    error: { main: '#b3261e' },
    background: { default: '#eaf0ec', paper: '#ffffff' },
    text: { primary: '#13211b', secondary: '#4c5d55' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: font,
    h1: { fontSize: 'clamp(2.1rem, 6vw, 3.2rem)', fontWeight: 750, lineHeight: 1.08 },
    h2: { fontSize: 'clamp(1.45rem, 4vw, 2.1rem)', fontWeight: 700, lineHeight: 1.2 },
    h3: { fontSize: '1.2rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 650, fontSize: '1rem' },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { defaultProps: { elevation: 0 } },
  },
});
