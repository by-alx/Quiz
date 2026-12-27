import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type ChangeEvent, type ReactNode } from 'react';
import * as engine from '../game/engine';
import { parseQuestionsFile } from '../game/questions';
import { emptyAnswers, gameHistory, roundRows, standings } from '../game/scoring';
import type { Player } from '../game/types';
import { HostSession } from '../net/host';
import { joinUrl } from '../net/peer';
import { useStore } from '../net/store';
import { Page, Panel, RoundChip, formatPoints } from './common';
import { Overview } from './Overview';
import { CorrectAnswers, PlayerAnswers, Standings, Winner } from './Results';

export function ModeratorApp() {
  // Reopens the running game after a reload.
  const [session, setSession] = useState(() => (HostSession.hasSaved() ? new HostSession() : null));

  if (session) {
    return (
      <Moderator
        session={session}
        onClose={() => {
          session.close();
          setSession(null);
        }}
      />
    );
  }
  return (
    <Page>
      <Typography variant="h1">Host a quiz</Typography>
      <Typography>
        The game runs in this browser tab. Keep it open until the quiz is over, and keep this device
        awake.
      </Typography>
      <Button variant="contained" size="large" onClick={() => setSession(new HostSession())}>
        Create game
      </Button>
      <Typography color="textSecondary">
        Want to play instead? <Link href="#/">Join a game</Link>
      </Typography>
    </Page>
  );
}

interface Confirmation {
  title: string;
  text: string;
  action: string;
  run: () => void;
}

function Moderator({ session, onClose }: { session: HostSession; onClose: () => void }) {
  const { code, state, status } = useStore(session);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const askRemove = (player: Player) =>
    setConfirmation({
      title: `Remove ${player.name}?`,
      text: 'Their answers and points will be lost. They can join again as a new player.',
      action: 'Remove player',
      run: () => session.kick(player.id),
    });

  const askClose = () =>
    setConfirmation({
      title: 'Close this game?',
      text: 'All players will be disconnected and the points will be lost.',
      action: 'Close game',
      run: onClose,
    });

  const endRound = () => {
    const missing = state.players.filter(
      (p) => !state.submissions[state.round]?.[p.id]?.submitted,
    );
    const run = () => session.update(engine.endRound);
    if (missing.length === 0) return run();
    setConfirmation({
      title: 'End the round now?',
      text: `Not submitted yet: ${missing.map((p) => p.name).join(', ')}. What they have typed so far will count.`,
      action: 'End round',
      run,
    });
  };

  return (
    <Page
      wide
      status={
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Typography component="span" sx={{ fontWeight: 700 }}>
            Code {code}
          </Typography>
          <Button color="inherit" size="small" onClick={askClose}>
            Close game
          </Button>
        </Stack>
      }
    >
      {status === 'offline' && (
        <Alert severity="warning">
          Reconnecting to the server that lets players join. Players who are already connected can
          keep playing.
        </Alert>
      )}
      {status === 'code-in-use' && (
        <Alert severity="warning">
          This game still seems to be open in another tab. Close that tab, and this one will take
          over within a minute or so.
        </Alert>
      )}

      {state.phase === 'lobby' && <Lobby session={session} onRemove={askRemove} />}

      {state.phase === 'question' && (
        <RoundScreen
          session={session}
          onRemove={askRemove}
          button={
            <Button variant="contained" size="large" onClick={endRound}>
              End round
            </Button>
          }
        />
      )}

      {state.phase === 'results' && (
        <RoundScreen
          session={session}
          onRemove={askRemove}
          button={
            <Button variant="contained" size="large" onClick={() => session.update(engine.nextRound)}>
              {engine.isLastRound(state) ? 'Show winner' : 'Next question'}
            </Button>
          }
        />
      )}

      {state.phase === 'finished' && (
        <>
          <Winner standings={standings(state)} />
          <Standings standings={standings(state)} title="Final ranking" />
          <Button
            variant="contained"
            size="large"
            onClick={() => session.update(engine.restart)}
            sx={{ alignSelf: 'center' }}
          >
            Play again with the same players
          </Button>
          <Overview history={gameHistory(state)} />
        </>
      )}

      <Dialog open={confirmation !== null} onClose={() => setConfirmation(null)}>
        <DialogTitle>{confirmation?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirmation?.text}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmation(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              confirmation?.run();
              setConfirmation(null);
            }}
          >
            {confirmation?.action}
          </Button>
        </DialogActions>
      </Dialog>
    </Page>
  );
}

interface ScreenProps {
  session: HostSession;
  onRemove: (player: Player) => void;
}

function Lobby({ session, onRemove }: ScreenProps) {
  const { code, state, online, status } = useStore(session);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const url = joinUrl(code);

  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const questions = parseQuestionsFile(await file.text());
      session.update((current) => engine.setQuestions(current, questions, file.name));
      setFileError(null);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'The file could not be read.');
    }
    // Allows choosing the same file again after fixing it.
    input.value = '';
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The link is visible on the page and can be copied by hand.
    }
  };

  return (
    <Box
      sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, alignItems: 'start' }}
    >
      <Panel>
        <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
          <Typography>Scan to join, or enter this code</Typography>
          <Typography variant="h1" component="p" sx={{ letterSpacing: '0.12em' }}>
            {code}
          </Typography>
          <Box sx={{ width: '100%', maxWidth: 260 }}>
            <QRCodeSVG
              value={url}
              title="QR code with the link to join"
              marginSize={2}
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </Box>
          <Typography variant="body2" color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>
            {url}
          </Typography>
          <Button startIcon={<ContentCopyIcon />} variant="outlined" onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          {status === 'connecting' && (
            <Typography color="textSecondary">Opening the room…</Typography>
          )}
        </Stack>
      </Panel>

      <Stack spacing={3}>
        <Panel>
          <Typography variant="h3" component="h2">
            Players ({state.players.length})
          </Typography>
          {state.players.length === 0 && (
            <Typography color="textSecondary" sx={{ mt: 1 }}>
              Nobody has joined yet.
            </Typography>
          )}
          {state.players.map((player) => (
            <Stack
              key={player.id}
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', borderTop: 1, borderColor: 'divider', py: 0.5, mt: 0.5 }}
            >
              <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {player.name}
              </Typography>
              {!online.has(player.id) && <Chip size="small" label="Offline" />}
              <IconButton aria-label={`Remove ${player.name}`} onClick={() => onRemove(player)}>
                <CloseIcon />
              </IconButton>
            </Stack>
          ))}
        </Panel>
        <Panel>
          <Typography variant="h3" component="h2">
            Questions ({state.questions.length})
          </Typography>
          <Typography color="textSecondary" sx={{ mt: 1, mb: 2, overflowWrap: 'anywhere' }}>
            {state.questionsName}
          </Typography>
          {fileError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {fileError}
            </Alert>
          )}
          <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
            Load questions file
            <input type="file" accept=".json,application/json" hidden onChange={loadFile} />
          </Button>
        </Panel>
        <Button
          variant="contained"
          size="large"
          disabled={state.players.length === 0}
          onClick={() => session.update(engine.startGame)}
        >
          Start quiz
        </Button>
      </Stack>
    </Box>
  );
}

/** The open question with live answers, and the results once the round has ended. */
function RoundScreen({ session, onRemove, button }: ScreenProps & { button: ReactNode }) {
  const { state, online } = useStore(session);
  const question = state.questions[state.round];
  if (!question) return null;
  const ended = state.phase === 'results';
  const submissions = state.submissions[state.round] ?? {};
  const rows = roundRows(state, state.round);
  const submittedCount = state.players.filter((p) => submissions[p.id]?.submitted).length;

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: { sm: 'flex-end' }, justifyContent: 'space-between' }}
      >
        <Stack spacing={1.5}>
          <RoundChip round={state.round} total={state.questions.length} />
          <Typography variant="h2" component="h1">
            {question.question}
          </Typography>
        </Stack>
        <Box sx={{ flexShrink: 0 }}>{button}</Box>
      </Stack>
      {!ended && (
        <Typography color="textSecondary">
          Only you can see the correct answers and what players type, so don't share this screen until
          you end the round.
        </Typography>
      )}
      <CorrectAnswers question={question} />
      {ended && <Standings standings={standings(state)} title="Points" showGained />}
      <Typography variant="h3" component="h2">
        {ended ? 'Answers' : `Answers (${submittedCount} of ${state.players.length} submitted)`}
      </Typography>
      {state.players.map((player) => {
        const row = rows.find((r) => r.playerId === player.id);
        const submission = submissions[player.id];
        return (
          <Panel key={player.id}>
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}
            >
              <Typography variant="h3" component="h3" sx={{ overflowWrap: 'anywhere' }}>
                {player.name}
                {ended && row && `: ${formatPoints(row.points)}`}
              </Typography>
              {!ended && (
                <Chip
                  size="small"
                  color={submission?.submitted ? 'success' : 'default'}
                  label={submission?.submitted ? 'Submitted' : 'Answering'}
                />
              )}
              {!online.has(player.id) && <Chip size="small" variant="outlined" label="Offline" />}
              <Button size="small" sx={{ ml: 'auto' }} onClick={() => onRemove(player)}>
                Remove
              </Button>
            </Stack>
            <PlayerAnswers
              question={question}
              row={ended && row ? row : { answers: submission?.answers ?? emptyAnswers() }}
              onOverride={
                ended
                  ? (country, correct) =>
                      session.update((s) => engine.overrideText(s, player.id, country, correct))
                  : undefined
              }
            />
          </Panel>
        );
      })}
    </>
  );
}
