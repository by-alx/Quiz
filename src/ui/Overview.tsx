import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { LineChart } from '@mui/x-charts/LineChart';
import { pointsDevelopment } from '../game/scoring';
import { COUNTRIES, type Question, type RoundResult } from '../game/types';
import { CountryLabel, Panel, formatNumber, formatPoints } from './common';
import { AnswerCell, PlayerAnswers } from './Results';

/** Neighbouring colours in this order stay distinguishable with colour blindness. */
const COLORS = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
];

interface OverviewProps {
  history: RoundResult[];
  youId?: string;
}

/** Shown after the last round: how the points developed, and everyone's answers. */
export function Overview({ history, youId }: OverviewProps) {
  if (history.length === 0) return null;
  return (
    <>
      <PointsDevelopment history={history} youId={youId} />
      <Box>
        <Typography variant="h2" sx={{ mb: 2 }}>
          All answers
        </Typography>
        {history.map((result, round) => (
          <RoundAnswers key={round} round={round} result={result} youId={youId} />
        ))}
      </Box>
    </>
  );
}

function PointsDevelopment({ history, youId }: OverviewProps) {
  const players = pointsDevelopment(history).map((player) => ({
    ...player,
    label: player.playerId === youId ? `${player.name} (you)` : player.name,
  }));
  const ranked = [...players].sort((a, b) => b.totals.at(-1)! - a.totals.at(-1)!);
  // From the ninth player on, colours repeat with dashed lines and square markers.
  const repeated = new Set(players.slice(COLORS.length).map((player) => player.playerId));

  return (
    <Panel>
      <Typography variant="h3" component="h2">
        Points after each round
      </Typography>
      <LineChart
        height={340}
        margin={{ left: 0, right: 12, top: 16, bottom: 0 }}
        grid={{ horizontal: true }}
        xAxis={[
          {
            scaleType: 'point',
            data: Array.from({ length: history.length + 1 }, (_, round) => round),
            valueFormatter: (round: number, context) =>
              round === 0
                ? 'Start'
                : context.location === 'tooltip'
                  ? `After round ${round}`
                  : String(round),
          },
        ]}
        yAxis={[{ min: 0, tickMinStep: 1, width: 32 }]}
        series={players.map((player, index) => ({
          id: player.playerId,
          label: player.label,
          data: player.totals,
          color: COLORS[index % COLORS.length],
          curve: 'linear',
          showMark: true,
          shape: repeated.has(player.playerId) ? 'square' : 'circle',
          labelMarkType: 'line+mark',
          valueFormatter: (value) => formatPoints(value ?? 0),
        }))}
        slotProps={{
          line: ({ seriesId }) => ({
            strokeDasharray: repeated.has(String(seriesId)) ? '6 4' : undefined,
          }),
          tooltip: { trigger: 'axis' },
        }}
      />
      <TableContainer sx={{ mt: 2 }}>
        <Table size="small" aria-label="Points after each round">
          <TableHead>
            <TableRow>
              <TableCell sx={stickyCell}>Round</TableCell>
              {history.map((_, round) => (
                <TableCell key={round} align="right">
                  {round + 1}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {ranked.map((player) => (
              <TableRow key={player.playerId}>
                <TableCell component="th" scope="row" sx={stickyCell}>
                  {player.label}
                </TableCell>
                {player.totals.slice(1).map((total, round) => (
                  <TableCell key={round} align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {total}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Panel>
  );
}

/** Keeps the names visible when many rounds make the table scroll sideways. */
const stickyCell = {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  bgcolor: 'background.paper',
  pl: 0,
  minWidth: 96,
  maxWidth: 160,
  overflowWrap: 'anywhere',
  fontWeight: 650,
} as const;

interface RoundAnswersProps {
  round: number;
  result: RoundResult;
  youId?: string;
}

function RoundAnswers({ round, result: { question, rows }, youId }: RoundAnswersProps) {
  return (
    <Accordion defaultExpanded elevation={0} disableGutters>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography component="span" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
          {round + 1}. {question.question}
        </Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          <Box sx={{ bgcolor: 'background.default', borderRadius: 1, p: 1.5, mx: -1.5 }}>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>Correct answers</Typography>
            <Solution question={question} />
          </Box>
          {rows.map((row) => (
            <Box key={row.playerId} sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5 }}>
              <Typography sx={{ fontWeight: 700, mb: 1, overflowWrap: 'anywhere' }}>
                {row.name}
                {row.playerId === youId && ' (you)'}: {formatPoints(row.points)}
              </Typography>
              <PlayerAnswers question={question} row={row} />
            </Box>
          ))}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}

function Solution({ question }: { question: Question }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      {COUNTRIES.map((country) => (
        <Box key={country}>
          <CountryLabel country={country} />
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr', mt: 0.75 }}>
            <AnswerCell label={question.textLabel} value={question[country].text} />
            <AnswerCell label={question.guessLabel} value={formatNumber(question[country].guess)} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}
