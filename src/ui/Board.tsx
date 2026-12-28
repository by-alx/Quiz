import CloseIcon from '@mui/icons-material/Close';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { QRCodeSVG } from 'qrcode.react';
import type { ReactNode } from 'react';
import type { BoardPlayer, BoardView, Country } from '../game/types';
import { joinUrl } from '../net/peer';
import { Panel, RoundChip, formatPoints } from './common';
import { Overview } from './Overview';
import { CorrectAnswers, PlayerAnswers, Standings, Winner } from './Results';

interface Controls {
  /** Moves the game on. */
  mainButton: ReactNode;
  copyLink: ReactNode;
  questionsFile: ReactNode;
  onRemove: (player: BoardPlayer) => void;
  onOverride: (playerId: string, country: Country, correct: boolean) => void;
}

interface BoardProps {
  board: BoardView;
  code: string;
  /** Only the moderator has these. Spectators get the same screens without them. */
  controls?: Controls;
}

export function Board(props: BoardProps) {
  const { board, controls } = props;
  switch (board.phase) {
    case 'lobby':
      return <Lobby {...props} />;
    case 'question':
    case 'results':
      return <Round {...props} />;
    case 'finished':
      return (
        <>
          <Winner standings={board.standings} />
          <Standings standings={board.standings} title="Final ranking" />
          {controls && <Box sx={{ alignSelf: 'center' }}>{controls.mainButton}</Box>}
          <Overview history={board.history} />
        </>
      );
  }
}

function Lobby({ board, code, controls }: BoardProps) {
  const url = joinUrl(code);
  const playerCount = board.players.filter((player) => !player.spectator).length;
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
          {controls?.copyLink}
        </Stack>
      </Panel>

      <Stack spacing={3}>
        <Panel>
          <Typography variant="h3" component="h2">
            Players ({playerCount})
          </Typography>
          {board.players.length === 0 && (
            <Typography color="textSecondary" sx={{ mt: 1 }}>
              Nobody has joined yet.
            </Typography>
          )}
          {board.players.map((player) => (
            <Stack
              key={player.id}
              direction="row"
              spacing={1}
              sx={{
                alignItems: 'center',
                borderTop: 1,
                borderColor: 'divider',
                minHeight: 48,
                mt: 0.5,
              }}
            >
              <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                {player.name}
              </Typography>
              {player.spectator && <Chip size="small" variant="outlined" label="Spectator" />}
              {!player.online && <Chip size="small" label="Offline" />}
              {controls && (
                <IconButton
                  aria-label={`Remove ${player.name}`}
                  onClick={() => controls.onRemove(player)}
                >
                  <CloseIcon />
                </IconButton>
              )}
            </Stack>
          ))}
        </Panel>
        <Panel>
          <Typography variant="h3" component="h2">
            Questions ({board.totalRounds})
          </Typography>
          {controls?.questionsFile}
        </Panel>
        {controls?.mainButton}
      </Stack>
    </Box>
  );
}

/** The open question with live answers, and the results once the round has ended. */
function Round({ board, controls }: BoardProps) {
  const { question } = board;
  if (!question) return null;
  const ended = board.phase === 'results';
  const participants = board.players.filter((player) => player.inRound);
  const spectators = board.players.filter((player) => player.spectator);
  const submittedCount = participants.filter((player) => player.submitted).length;

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: { sm: 'flex-end' }, justifyContent: 'space-between' }}
      >
        <Stack spacing={1.5}>
          <RoundChip round={board.round} total={board.totalRounds} />
          <Typography variant="h2" component="h1">
            {question.question}
          </Typography>
        </Stack>
        {controls && <Box sx={{ flexShrink: 0 }}>{controls.mainButton}</Box>}
      </Stack>
      {!ended && (
        <Typography color="textSecondary">
          {controls
            ? "Only you and spectators can see the correct answers and what players type, so don't share this screen until you end the round."
            : "Players can't see the correct answers or what others type yet, so please don't give anything away."}
        </Typography>
      )}
      <CorrectAnswers question={question} />
      {ended && <Standings standings={board.standings} title="Points" showGained />}
      <Typography variant="h3" component="h2">
        {ended ? 'Answers' : `Answers (${submittedCount} of ${participants.length} submitted)`}
      </Typography>
      {participants.map((player) => {
        const row = board.rows.find((r) => r.playerId === player.id);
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
                {row && `: ${formatPoints(row.points)}`}
              </Typography>
              {!ended && (
                <Chip
                  size="small"
                  color={player.submitted ? 'success' : 'default'}
                  label={player.submitted ? 'Submitted' : 'Answering'}
                />
              )}
              {!player.online && <Chip size="small" variant="outlined" label="Offline" />}
              {controls && (
                <Button size="small" sx={{ ml: 'auto' }} onClick={() => controls.onRemove(player)}>
                  Remove
                </Button>
              )}
            </Stack>
            <PlayerAnswers
              question={question}
              row={row ?? player}
              onOverride={
                controls && ended
                  ? (country, correct) => controls.onOverride(player.id, country, correct)
                  : undefined
              }
            />
          </Panel>
        );
      })}
      {spectators.length > 0 && (
        <Typography color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>
          Spectators: {spectators.map((player) => player.name).join(', ')}
        </Typography>
      )}
    </>
  );
}
