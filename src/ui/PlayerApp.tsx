import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_NAME_LENGTH } from '../game/engine';
import { parseGuess } from '../game/scoring';
import { COUNTRIES, type Answers, type Country, type PlayerView } from '../game/types';
import { CODE_LENGTH, cleanCode } from '../net/peer';
import { PlayerSession } from '../net/player';
import { useStore } from '../net/store';
import { Board } from './Board';
import { ConfirmDialog } from './ConfirmDialog';
import { CountryLabel, Page, Panel, RoundChip, formatNumber, formatPoints } from './common';
import { Overview } from './Overview';
import { CorrectAnswers, PlayerAnswers, Standings, Winner } from './Results';

const DRAFT_DELAY_MS = 250;

export function PlayerApp({ linkCode }: { linkCode: string }) {
  const [session] = useState(() => new PlayerSession(linkCode));
  const { status, connected, error, view, spectating } = useStore(session);

  if (status === 'idle' || status === 'joining') {
    return <JoinForm session={session} linkCode={linkCode} joining={status === 'joining'} error={error} />;
  }
  if (status === 'replaced') {
    return (
      <Page>
        <Typography variant="h1">The quiz is open in another tab</Typography>
        <Typography>You can only play in one tab at a time.</Typography>
        <Button variant="contained" size="large" onClick={session.resume}>
          Play in this tab
        </Button>
      </Page>
    );
  }
  if (spectating) {
    return (
      <Page
        wide
        status={
          <Typography component="span" noWrap>
            {spectating.name} (spectator)
          </Typography>
        }
      >
        {!connected && <Alert severity="warning">Connection lost. Reconnecting…</Alert>}
        <Board board={spectating.board} code={spectating.code} />
      </Page>
    );
  }
  if (!view) {
    return (
      <Page>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <CircularProgress size={28} />
          <Typography>Reconnecting to your game…</Typography>
        </Stack>
        <Button variant="outlined" onClick={session.leave}>
          Join a different game
        </Button>
      </Page>
    );
  }
  return (
    <Page
      status={
        <Typography component="span" noWrap>
          {view.you.name}
        </Typography>
      }
    >
      {!connected && (
        <Alert severity="warning">Connection lost. Reconnecting… You can keep typing.</Alert>
      )}
      <Game session={session} view={view} connected={connected} />
      {view.phase !== 'finished' && (
        <SpectatorSwitch session={session} view={view} connected={connected} />
      )}
    </Page>
  );
}

function SpectatorSwitch({ session, view, connected }: GameProps) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button disabled={!connected} onClick={() => setAsking(true)}>
        Switch to spectator mode
      </Button>
      {asking && (
        <ConfirmDialog
          title="Switch to spectator mode?"
          action="Become a spectator"
          disabled={!connected}
          onConfirm={session.spectate}
          onClose={() => setAsking(false)}
        >
          You will see the correct answers and what everyone types, but you can't answer questions
          any more.
          {view.phase === 'question' && ' Your answers in this round will not count.'}
          {view.phase !== 'lobby' && ' You keep the points from finished rounds.'}{' '}
          <strong>You can't switch back.</strong>
        </ConfirmDialog>
      )}
    </>
  );
}

interface JoinFormProps {
  session: PlayerSession;
  linkCode: string;
  joining: boolean;
  error: string | null;
}

function JoinForm({ session, linkCode, joining, error }: JoinFormProps) {
  const [code, setCode] = useState(linkCode);
  const [name, setName] = useState('');
  const ready = code.length === CODE_LENGTH && name.trim() !== '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !joining) session.join(code, name);
  };

  return (
    <Page>
      <Typography variant="h1">Join the quiz</Typography>
      <Panel>
        <Stack component="form" spacing={2.5} onSubmit={submit}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Game code"
            value={code}
            onChange={(event) => setCode(cleanCode(event.target.value))}
            disabled={joining}
            autoComplete="off"
            helperText="The moderator will tell you this code."
            slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
          />
          <TextField
            label="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={joining}
            autoComplete="off"
            slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
          />
          <Button type="submit" variant="contained" size="large" disabled={!ready || joining}>
            {joining ? 'Joining…' : 'Join'}
          </Button>
        </Stack>
      </Panel>
    </Page>
  );
}

interface GameProps {
  session: PlayerSession;
  view: PlayerView;
  connected: boolean;
}

function Game({ session, view, connected }: GameProps) {
  switch (view.phase) {
    case 'lobby':
      return (
        <>
          <Typography variant="h1">You're in, {view.you.name}!</Typography>
          <Typography>The quiz begins when the moderator starts it.</Typography>
          <Panel>
            <Typography variant="h3" component="h2" sx={{ mb: 1.5 }}>
              Players ({view.players.length})
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {view.players.map((player) => (
                <Chip key={player.id} label={player.name} />
              ))}
            </Box>
          </Panel>
          <Button onClick={session.leave}>Leave game</Button>
        </>
      );
    case 'question':
      return <QuestionForm key={view.round} session={session} view={view} connected={connected} />;
    case 'results': {
      if (!view.results) return null;
      const { question, rows } = view.results;
      const own = rows.find((row) => row.playerId === view.you.id);
      const others = rows.filter((row) => row.playerId !== view.you.id);
      return (
        <>
          <RoundChip round={view.round} total={view.totalRounds} />
          <Typography variant="h2" component="h1">
            {question.question}
          </Typography>
          <CorrectAnswers question={question} />
          {own && (
            <Panel>
              <Typography variant="h3" component="h2" sx={{ mb: 1.5 }}>
                You got {formatPoints(own.points)}
              </Typography>
              <PlayerAnswers question={question} row={own} />
            </Panel>
          )}
          <Standings standings={view.standings} title="Points" youId={view.you.id} showGained />
          {others.map((row) => (
            <Panel key={row.playerId}>
              <Typography variant="h3" component="h2" sx={{ mb: 1.5, overflowWrap: 'anywhere' }}>
                {row.name}: {formatPoints(row.points)}
              </Typography>
              <PlayerAnswers question={question} row={row} />
            </Panel>
          ))}
        </>
      );
    }
    case 'finished':
      return (
        <>
          <Winner standings={view.standings} />
          <Standings standings={view.standings} title="Final ranking" youId={view.you.id} />
          <Overview history={view.history} youId={view.you.id} />
        </>
      );
  }
}

function QuestionForm({ session, view, connected }: GameProps) {
  const [answers, setAnswers] = useState<Answers>(view.you.answers);
  const [submitted, setSubmitted] = useState(view.you.submitted);
  const { round, question } = view;

  // Drafts are sent too, so nothing typed is lost when the round ends.
  // Runs again after a reconnect to deliver what was typed offline.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!connected) return;
    const timer = setTimeout(
      () => session.sendAnswers(round, answers, submitted),
      submitted ? 0 : DRAFT_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [session, round, answers, submitted, connected]);

  if (!question) return null;

  const change = (country: Country, field: 'text' | 'guess', value: string) =>
    setAnswers((old) => ({ ...old, [country]: { ...old[country], [field]: value } }));

  const invalid = (country: Country) =>
    answers[country].guess.trim() !== '' && parseGuess(answers[country].guess) === null;
  const hasInvalid = COUNTRIES.some(invalid);

  const guessHelp = (country: Country) => {
    if (invalid(country)) return 'Please enter digits only, for example 3,700,000.';
    const value = parseGuess(answers[country].guess);
    return value === null ? 'The closest guess gets 1 point.' : `Counts as ${formatNumber(value)}`;
  };

  const waitingFor = view.players.filter((p) => !p.submitted && p.id !== view.you.id).length;

  return (
    <Stack
      component="form"
      spacing={3}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!hasInvalid) setSubmitted(true);
      }}
    >
      <RoundChip round={round} total={view.totalRounds} />
      <Typography variant="h2" component="h1">
        {question.question}
      </Typography>
      {COUNTRIES.map((country) => (
        <Panel key={country} role="group" aria-label={country === 'german' ? 'Germany' : 'Italy'}>
          <CountryLabel country={country} />
          <Stack spacing={2} sx={{ mt: 2 }}>
            <TextField
              label={question.textLabel}
              value={answers[country].text}
              onChange={(event) => change(country, 'text', event.target.value)}
              disabled={submitted}
              autoComplete="off"
              helperText="A correct answer gets 3 points."
              slotProps={{ htmlInput: { maxLength: 100, spellCheck: false } }}
            />
            <TextField
              label={question.guessLabel}
              value={answers[country].guess}
              onChange={(event) => change(country, 'guess', event.target.value)}
              disabled={submitted}
              autoComplete="off"
              error={invalid(country)}
              helperText={guessHelp(country)}
              slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 30 } }}
            />
          </Stack>
        </Panel>
      ))}
      {submitted ? (
        <>
          <Alert severity="success">
            {connected ? 'Your answers are in. ' : 'Your answers will be sent once you are back online. '}
            {waitingFor > 0
              ? `Waiting for ${waitingFor} more ${waitingFor === 1 ? 'player' : 'players'}.`
              : 'Waiting for the moderator to end the round.'}
          </Alert>
          <Button variant="outlined" size="large" onClick={() => setSubmitted(false)}>
            Change answers
          </Button>
        </>
      ) : (
        <Button type="submit" variant="contained" size="large" disabled={hasInvalid}>
          Submit answers
        </Button>
      )}
    </Stack>
  );
}
