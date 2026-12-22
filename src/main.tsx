import '@fontsource-variable/bricolage-grotesque';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { createRoot } from 'react-dom/client';
import { cleanCode } from './net/peer';
import { ModeratorApp } from './ui/ModeratorApp';
import { PlayerApp } from './ui/PlayerApp';
import { theme } from './ui/theme';

// Reloading on navigation closes the connections of the page being left.
window.addEventListener('hashchange', () => location.reload());

function App() {
  const { hash } = location;
  if (hash.startsWith('#/moderator')) return <ModeratorApp />;
  return <PlayerApp linkCode={cleanCode(hash.match(/^#\/join\/(.+)$/)?.[1] ?? '')} />;
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <App />
  </ThemeProvider>,
);
