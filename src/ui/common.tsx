import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Container from '@mui/material/Container';
import Paper, { type PaperProps } from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { Country } from '../game/types';

export const COUNTRY_NAMES: Record<Country, string> = { german: 'Germany', italian: 'Italy' };

const STRIPES: Record<Country, string> = {
  german: 'linear-gradient(#1a1a1a 33.3%, #d00 33.3% 66.6%, #ffce00 66.6%)',
  italian: 'linear-gradient(90deg, #008c45 33.3%, #f4f5f0 33.3% 66.6%, #cd212a 66.6%)',
};

export function CountryLabel({ country }: { country: Country }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Box
        aria-hidden
        sx={{
          width: 24,
          height: 16,
          flexShrink: 0,
          borderRadius: '3px',
          background: STRIPES[country],
          boxShadow: 'inset 0 0 0 1px rgb(0 0 0 / 0.15)',
        }}
      />
      <Typography component="span" sx={{ fontWeight: 700 }}>
        {COUNTRY_NAMES[country]}
      </Typography>
    </Stack>
  );
}

interface PageProps {
  children: ReactNode;
  /** Shown on the right of the top bar. */
  status?: ReactNode;
  wide?: boolean;
}

export function Page({ children, status, wide }: PageProps) {
  return (
    <Box sx={{ minHeight: '100dvh', pb: 6 }}>
      <Box component="header" sx={{ bgcolor: 'primary.main', color: 'primary.contrastText' }}>
        <Container maxWidth={wide ? 'lg' : 'sm'}>
          <Stack
            direction="row"
            spacing={2}
            sx={{ minHeight: 56, alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Typography component="span" noWrap sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              Germany vs. Italy
            </Typography>
            {status}
          </Stack>
        </Container>
      </Box>
      <Container component="main" maxWidth={wide ? 'lg' : 'sm'} sx={{ pt: { xs: 3, md: 4 } }}>
        <Stack spacing={3}>{children}</Stack>
      </Container>
    </Box>
  );
}

export const Panel = ({ sx, ...props }: PaperProps) => (
  <Paper {...props} sx={[{ p: { xs: 2, sm: 3 } }, ...(Array.isArray(sx) ? sx : [sx])]} />
);

export const RoundChip = ({ round, total }: { round: number; total: number }) => (
  <Chip
    label={`Round ${round + 1} of ${total}`}
    color="secondary"
    sx={{ alignSelf: 'flex-start', fontWeight: 650 }}
  />
);

/** Leaves four-digit numbers such as years without a separator. */
export const formatNumber = (value: number) =>
  new Intl.NumberFormat('en', { useGrouping: 'min2', maximumFractionDigits: 6 }).format(value);

export const formatPoints = (points: number) => `${points} ${points === 1 ? 'point' : 'points'}`;
