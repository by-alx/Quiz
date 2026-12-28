import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState, type ChangeEvent } from 'react';
import * as engine from '../game/engine';
import { parseQuestionsFile } from '../game/questions';
import type { BoardPlayer } from '../game/types';
import { HostSession } from '../net/host';
import { joinUrl } from '../net/peer';
import { useStore } from '../net/store';
import { Board } from './Board';
import { ConfirmDialog } from './ConfirmDialog';
import { Page } from './common';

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
  const { code, state, online, status } = useStore(session);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const board = engine.boardFor(state, online);

  const askRemove = (player: BoardPlayer) =>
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
    const missing = board.players.filter((p) => p.inRound && !p.submitted);
    const run = () => session.update(engine.endRound);
    if (missing.length === 0) return run();
    setConfirmation({
      title: 'End the round now?',
      text: `Not submitted yet: ${missing.map((p) => p.name).join(', ')}. What they have typed so far will count.`,
      action: 'End round',
      run,
    });
  };

  const main = {
    lobby: {
      label: 'Start quiz',
      disabled: engine.activePlayers(state).length === 0,
      run: () => session.update(engine.startGame),
    },
    question: { label: 'End round', run: endRound },
    results: {
      label: engine.isLastRound(state) ? 'Show winner' : 'Next question',
      run: () => session.update(engine.nextRound),
    },
    finished: {
      label: 'Play again with the same players',
      run: () => session.update(engine.restart),
    },
  }[state.phase] as { label: string; disabled?: boolean; run: () => void };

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
      {status === 'connecting' && (
        <Typography color="textSecondary">Opening the room…</Typography>
      )}

      <Board
        board={board}
        code={code}
        controls={{
          mainButton: (
            <Button variant="contained" size="large" disabled={main.disabled} onClick={main.run}>
              {main.label}
            </Button>
          ),
          copyLink: <CopyLink url={joinUrl(code)} />,
          questionsFile: <QuestionsFile session={session} />,
          onRemove: askRemove,
          onOverride: (playerId, country, correct) =>
            session.update((s) => engine.overrideText(s, playerId, country, correct)),
        }}
      />

      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          action={confirmation.action}
          onConfirm={confirmation.run}
          onClose={() => setConfirmation(null)}
        >
          {confirmation.text}
        </ConfirmDialog>
      )}
    </Page>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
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
    <Button startIcon={<ContentCopyIcon />} variant="outlined" onClick={copy}>
      {copied ? 'Copied' : 'Copy link'}
    </Button>
  );
}

function QuestionsFile({ session }: { session: HostSession }) {
  const { state } = useStore(session);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const questions = parseQuestionsFile(await file.text());
      session.update((current) => engine.setQuestions(current, questions, file.name));
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The file could not be read.');
    }
    // Allows choosing the same file again after fixing it.
    input.value = '';
  };

  return (
    <>
      <Typography color="textSecondary" sx={{ mt: 1, mb: 2, overflowWrap: 'anywhere' }}>
        {state.questionsName}
      </Typography>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
        Load questions file
        <input type="file" accept=".json,application/json" hidden onChange={loadFile} />
      </Button>
    </>
  );
}
