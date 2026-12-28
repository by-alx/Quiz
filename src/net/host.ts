import type { DataConnection, Peer } from 'peerjs';
import {
  addPlayer,
  becomeSpectator,
  boardFor,
  isSpectator,
  newGame,
  removePlayer,
  saveAnswers,
  viewFor,
} from '../game/engine';
import { parseQuestions } from '../game/questions';
import type { GameState } from '../game/types';
import bundled from '../questions.json';
import { createPeer, newRoomCode } from './peer';
import { readPlayerMessage, type HostMessage } from './protocol';
import { Store, randomId, readStorage, writeStorage } from './store';

const STORAGE_KEY = 'quiz.host';
const SILENCE_LIMIT_MS = 15_000;
const RETRY_MS = 2000;

interface Saved {
  code: string;
  state: GameState;
}

interface HostSnapshot {
  code: string;
  state: GameState;
  /** Players with a live connection. */
  online: ReadonlySet<string>;
  /** Whether new players can currently reach the room. */
  status: 'connecting' | 'open' | 'code-in-use' | 'offline';
}

/** Runs the game in the moderator's browser and keeps every player up to date. */
export class HostSession extends Store<HostSnapshot> {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private lastSeen = new Map<DataConnection, number>();
  private timers: ReturnType<typeof setInterval>[] = [];
  private stopped = false;
  /** A fresh room may switch to another code if the first one is taken. */
  private fresh: boolean;

  static hasSaved = () => readStorage<Saved>(STORAGE_KEY) !== null;

  constructor() {
    const saved = readStorage<Saved>(STORAGE_KEY);
    super({
      code: saved?.code ?? newRoomCode(),
      state: saved?.state ?? newGame(parseQuestions(bundled), 'Sample questions'),
      online: new Set(),
      status: 'connecting',
    });
    this.fresh = !saved;
    this.save();
    this.openRoom();
    this.timers.push(setInterval(() => this.dropSilent(), 3000));
  }

  /** Applies a game action and sends the result to everyone. */
  update = (action: (state: GameState) => GameState) => {
    const state = action(this.snapshot.state);
    if (state === this.snapshot.state) return;
    this.set({ state });
    this.save();
    this.broadcast();
  };

  kick = (playerId: string) => {
    const connection = this.connections.get(playerId);
    this.connections.delete(playerId);
    this.updateOnline();
    this.update((state) => removePlayer(state, playerId));
    if (connection) this.dismiss(connection, { type: 'removed' });
  };

  /** Ends the game for good and forgets it. */
  close = () => {
    this.stopped = true;
    this.timers.forEach(clearInterval);
    writeStorage(STORAGE_KEY, null);
    this.connections.forEach((connection) => this.send(connection, { type: 'removed' }));
    const { peer } = this;
    setTimeout(() => peer?.destroy(), 500);
  };

  private save() {
    const { code, state } = this.snapshot;
    writeStorage(STORAGE_KEY, { code, state } satisfies Saved);
  }

  private openRoom() {
    if (this.stopped) return;
    const peer = createPeer(this.snapshot.code);
    this.peer = peer;
    let retryPlanned = false;
    const retry = (action: () => void) => {
      if (retryPlanned || this.stopped) return;
      retryPlanned = true;
      setTimeout(() => {
        retryPlanned = false;
        if (!this.stopped && this.peer === peer) action();
      }, RETRY_MS);
    };

    peer.on('open', () => {
      this.fresh = false;
      this.set({ status: 'open' });
    });
    peer.on('connection', (connection) => this.accept(connection));
    peer.on('error', (error) => {
      if (error.type === 'unavailable-id') {
        if (this.fresh) {
          this.set({ code: newRoomCode() });
          this.save();
        } else {
          this.set({ status: 'code-in-use' });
        }
      }
    });
    // Players stay connected while only the link to the PeerJS server is down.
    peer.on('disconnected', () => {
      if (peer.destroyed) return;
      this.set({ status: 'offline' });
      retry(() => (peer.destroyed ? this.openRoom() : peer.reconnect()));
    });
    peer.on('close', () => {
      if (this.snapshot.status === 'open') this.set({ status: 'offline' });
      retry(() => this.openRoom());
    });
  }

  private accept(connection: DataConnection) {
    let playerId: string | null = null;
    this.lastSeen.set(connection, Date.now());

    connection.on('data', (data) => {
      this.lastSeen.set(connection, Date.now());
      const message = readPlayerMessage(data);
      if (message?.type === 'ping') {
        this.send(connection, { type: 'pong' });
      } else if (message?.type === 'hello' && !playerId) {
        playerId = this.welcome(connection, message.token, message.name);
      } else if ((message?.type === 'answers' || message?.type === 'spectate') && playerId) {
        const id = playerId;
        // A replaced or removed connection no longer speaks for the player.
        if (this.connections.get(id) !== connection) return;
        this.update((state) =>
          message.type === 'spectate'
            ? becomeSpectator(state, id)
            : saveAnswers(state, id, message.round, message.answers, message.submitted),
        );
      }
    });
    const gone = () => {
      this.lastSeen.delete(connection);
      if (playerId && this.connections.get(playerId) === connection) {
        this.connections.delete(playerId);
        this.updateOnline();
      }
    };
    connection.on('close', gone);
    connection.on('error', gone);
  }

  /** Resumes the player with this token or adds a new one. Returns the player's id. */
  private welcome(connection: DataConnection, token: string, name?: string): string | null {
    let id = this.snapshot.state.players.find((p) => p.token === token)?.id;
    const isNew = !id;
    if (!id) {
      id = randomId();
      const result =
        name === undefined
          ? 'You are not part of this game any more. Please join again.'
          : addPlayer(this.snapshot.state, { id, token, name });
      if (typeof result === 'string') {
        this.send(connection, { type: 'rejected', reason: result });
        return null;
      }
      this.connections.set(id, connection);
      this.update(() => result);
    }
    const previous = this.connections.get(id);
    this.connections.set(id, connection);
    if (previous && previous !== connection) this.dismiss(previous, { type: 'replaced' });
    this.updateOnline();
    if (!isNew) this.sendView(id, connection);
    return id;
  }

  private updateOnline() {
    this.set({ online: new Set(this.connections.keys()) });
    // Only spectators see who is online.
    this.snapshot.state.players.filter(isSpectator).forEach(({ id }) => {
      const connection = this.connections.get(id);
      if (connection) this.sendView(id, connection);
    });
  }

  private broadcast() {
    this.connections.forEach((connection, id) => this.sendView(id, connection));
  }

  private sendView(id: string, connection: DataConnection) {
    const { state, online } = this.snapshot;
    const player = state.players.find((p) => p.id === id);
    if (!player) return;
    this.send(
      connection,
      isSpectator(player)
        ? { type: 'board', board: boardFor(state, online), name: player.name }
        : { type: 'state', view: viewFor(state, id) },
    );
  }

  private send(connection: DataConnection, message: HostMessage) {
    if (connection.open) void connection.send(JSON.stringify(message));
  }

  /** Sends a last message and closes once it had time to arrive. */
  private dismiss(connection: DataConnection, message: HostMessage) {
    this.send(connection, message);
    setTimeout(() => connection.close(), 500);
  }

  private dropSilent() {
    const now = Date.now();
    this.lastSeen.forEach((seen, connection) => {
      if (now - seen <= SILENCE_LIMIT_MS) return;
      this.lastSeen.delete(connection);
      connection.close();
    });
  }
}
