import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { parseGuess } from '../game/scoring';
import { COUNTRIES, type Country, type Question, type RoundRow, type Standing } from '../game/types';
import { CountryLabel, Panel, formatNumber, formatPoints } from './common';

export const displayGuess = (guess: string) => {
  const value = parseGuess(guess);
  return value === null ? guess.trim() : formatNumber(value);
};

export function CorrectAnswers({ question }: { question: Question }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      {COUNTRIES.map((country) => (
        <Panel key={country}>
          <CountryLabel country={country} />
          <Typography variant="body2" color="textSecondary" sx={{ mt: 1.5 }}>
            {question.textLabel}
          </Typography>
          <Typography variant="h2" component="p" sx={{ overflowWrap: 'anywhere' }}>
            {question[country].text}
          </Typography>
          <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
            {question.guessLabel}
          </Typography>
          <Typography variant="h2" component="p">
            {formatNumber(question[country].guess)}
          </Typography>
        </Panel>
      ))}
    </Box>
  );
}

interface CellProps {
  label: string;
  value: string;
  /** Undefined while the round is still running. */
  won?: boolean;
  points?: number;
}

export function AnswerCell({ label, value, won, points }: CellProps) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        {won === true && <CheckIcon fontSize="small" color="success" titleAccess="Correct" />}
        {won === false && <CloseIcon fontSize="small" color="disabled" titleAccess="No points" />}
        <Typography
          sx={{
            overflowWrap: 'anywhere',
            fontWeight: won ? 700 : 400,
            color: value ? (won ? 'success.main' : 'text.primary') : 'text.secondary',
          }}
        >
          {value || 'No answer'}
          {won && ` +${points}`}
        </Typography>
      </Stack>
    </Box>
  );
}

interface PlayerAnswersProps {
  question: Pick<Question, 'textLabel' | 'guessLabel'>;
  row: Pick<RoundRow, 'answers'> & Partial<Pick<RoundRow, 'score'>>;
  /** Lets the moderator change whether a text answer counts. */
  onOverride?: (country: Country, correct: boolean) => void;
}

/** One player's four answers, with points once the round is over. */
export function PlayerAnswers({ question, row, onOverride }: PlayerAnswersProps) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      {COUNTRIES.map((country) => {
        const score = row.score?.[country];
        return (
          <Box key={country}>
            <CountryLabel country={country} />
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr', mt: 0.75 }}>
              <AnswerCell
                label={question.textLabel}
                value={row.answers[country].text.trim()}
                won={score?.textCorrect}
                points={3}
              />
              <AnswerCell
                label={question.guessLabel}
                value={displayGuess(row.answers[country].guess)}
                won={score?.guessClosest}
                points={1}
              />
            </Box>
            {onOverride && score && row.answers[country].text.trim() && (
              <Button
                size="small"
                sx={{ mt: 0.5, ml: -0.6 }}
                onClick={() => onOverride(country, !score.textCorrect)}
              >
                {score.textCorrect ? 'Mark as wrong' : 'Mark as correct'}
              </Button>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

interface StandingsProps {
  standings: Standing[];
  title: string;
  youId?: string;
  showGained?: boolean;
}

export function Standings({ standings, title, youId, showGained }: StandingsProps) {
  return (
    <Panel>
      <Typography variant="h3" component="h2">
        {title}
      </Typography>
      <List disablePadding sx={{ mt: 1 }}>
        {standings.map((entry) => (
          <ListItem
            key={entry.playerId}
            disableGutters
            sx={{ gap: 1.5, borderTop: 1, borderColor: 'divider', py: 1.25 }}
          >
            <Typography sx={{ width: 28, fontWeight: 700, color: 'text.secondary' }}>
              {entry.rank}.
            </Typography>
            <Typography
              sx={{
                flex: 1,
                minWidth: 0,
                overflowWrap: 'anywhere',
                fontWeight: entry.playerId === youId ? 750 : 450,
              }}
            >
              {entry.name}
              {entry.playerId === youId && ' (you)'}
              {entry.spectator && ' (spectator)'}
            </Typography>
            {showGained && (
              <Typography
                sx={{
                  color: entry.gained ? 'success.main' : 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                +{entry.gained}
              </Typography>
            )}
            <Typography
              sx={{ minWidth: 84, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            >
              {formatPoints(entry.total)}
            </Typography>
          </ListItem>
        ))}
      </List>
    </Panel>
  );
}

export function Winner({ standings }: { standings: Standing[] }) {
  const winners = standings.filter((entry) => entry.rank === 1);
  if (winners.length === 0) return null;
  const names = new Intl.ListFormat('en').format(winners.map((entry) => entry.name));
  return (
    <Panel
      sx={{
        bgcolor: 'secondary.main',
        color: 'secondary.contrastText',
        textAlign: 'center',
        py: { xs: 5, sm: 7 },
      }}
    >
      <EmojiEventsIcon sx={{ fontSize: 72 }} />
      <Typography variant="h1" sx={{ overflowWrap: 'anywhere' }}>
        {names} {winners.length > 1 ? 'win!' : 'wins!'}
      </Typography>
      <Typography sx={{ mt: 1, fontSize: '1.2rem' }}>
        {winners.length > 1 && 'A tie with '}
        {formatPoints(winners[0]?.total ?? 0)}
        {winners.length > 1 && ' each'}
      </Typography>
    </Panel>
  );
}
