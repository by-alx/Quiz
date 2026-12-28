import type { Peer, DataConnection } from 'peerjs';
import type { Answers, BoardView, PlayerView } from '../game/types';
import { createPeer, roomPeerId } from './peer';
import type { HostMessage, PlayerMessage } from './protocol';
import { Store, randomId, readStorage, writeStorage } from './store';

const STORAGE_KEY = 'quiz.player';
const PING_MS = 4000;
const SILENCE_LIMIT_MS = 12_000;
const CONNECT_LIMIT_MS = 15_000;
const RETRY_MS = 2000;

interface Saved {
  code: string;
  token: string;
}

interface PlayerSnapshot {
  /** idle: join form. joining: first contact. playing: in the game, maybe reconnecting. */
  status: 'idle' | 'joining' | 'playing' | 'replaced';
  connected: boolean;
  error: string | null;
  view: PlayerView | null;
  /** Set instead of `view` once the player is a spectator. */
  spectating: { board: BoardView; name: string; code: string } | null;
}

/** Connects a player's browser to the moderator and reconnects when the link drops. */
export class PlayerSession extends Store<PlayerSnapshot> {
  private credentials: Saved | null = null;
  /** Set until the moderator has accepted the player. */
  private name: string | undefined;
  private peer: Peer | null = null;
  private connection: DataConnection | null = null;
  private lastSeen = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(linkCode: string) {
    super({ status: 'idle', connected: false, error: null, view: null, spectating: null });
    const saved = readStorage<Saved>(STORAGE_KEY);
    if (saved && (!linkCode || linkCode === saved.code)) {
      this.credentials = saved;
      this.set({ status: 'playing' });
      this.connect();
    }
    document.addEventListener('visibilitychange', () => {
      // A phone may have dropped the connection silently while it was locked.
      if (document.visibilityState === 'visible' && this.snapshot.connected) {
        this.send({ type: 'ping' });
        const asked = Date.now();
        setTimeout(() => {
          if (this.snapshot.connected && this.lastSeen < asked) this.reconnectSoon(0);
        }, 2500);
      }
    });
  }

  join = (code: string, name: string) => {
    this.credentials = { code, token: randomId() };
    this.name = name;
    this.set({ status: 'joining', error: null, view: null, spectating: null });
    this.connect();
  };

  leave = () => this.stop(null);

  /** Takes the game back into this tab. */
  resume = () => {
    this.credentials = readStorage<Saved>(STORAGE_KEY);
    if (!this.credentials) return this.leave();
    this.set({ status: 'playing' });
    this.connect();
  };

  sendAnswers = (round: number, answers: Answers, submitted: boolean) =>
    this.send({ type: 'answers', round, answers, submitted });

  /** The moderator's browser decides; the view changes once it has answered. */
  spectate = () => this.send({ type: 'spectate' });

  private send(message: PlayerMessage) {
    if (this.connection?.open) void this.connection.send(JSON.stringify(message));
  }

  private connect() {
    const { credentials } = this;
    if (!credentials) return;
    this.disconnect();
    const peer = createPeer();
    this.peer = peer;
    // Events of an earlier attempt must not disturb the current one.
    const current = () => this.peer === peer;

    this.timers.push(
      setTimeout(() => {
        if (current() && !this.snapshot.connected) {
          this.failed(
            'Could not connect to the moderator. Please try again, or switch to another network.',
          );
        }
      }, CONNECT_LIMIT_MS),
    );
    peer.on('error', (error) => {
      if (!current() || this.snapshot.connected) return;
      this.failed(
        error.type === 'peer-unavailable'
          ? `No game found with the code ${credentials.code}.`
          : 'Could not connect. Please check your internet connection.',
      );
    });
    peer.on('open', () => {
      if (!current() || this.connection) return;
      const connection = peer.connect(roomPeerId(credentials.code), { reliable: true });
      this.connection = connection;
      connection.on('open', () => {
        if (!current()) return;
        this.lastSeen = Date.now();
        this.send({ type: 'hello', token: credentials.token, name: this.name });
        this.timers.push(
          setInterval(() => {
            if (Date.now() - this.lastSeen > SILENCE_LIMIT_MS) this.reconnectSoon(0);
            else this.send({ type: 'ping' });
          }, PING_MS),
        );
      });
      connection.on('data', (data) => {
        if (!current()) return;
        this.lastSeen = Date.now();
        this.receive(JSON.parse(data as string) as HostMessage);
      });
      connection.on('close', () => {
        if (current()) this.failed('The connection to the moderator was lost.');
      });
    });
  }

  private receive(message: HostMessage) {
    switch (message.type) {
      case 'state':
        this.accepted({ view: message.view, spectating: null });
        break;
      case 'board': {
        const { board, name } = message;
        const code = this.credentials?.code ?? '';
        this.accepted({ view: null, spectating: { board, name, code } });
        break;
      }
      case 'rejected':
        this.stop(message.reason);
        break;
      case 'removed':
        this.stop('You have left the game, or the moderator has closed it.');
        break;
      case 'replaced':
        this.disconnect();
        this.set({ status: 'replaced' });
        break;
    }
  }

  private accepted(content: Pick<PlayerSnapshot, 'view' | 'spectating'>) {
    this.name = undefined;
    writeStorage(STORAGE_KEY, this.credentials);
    this.set({ status: 'playing', connected: true, error: null, ...content });
  }

  /** A first attempt reports the problem; someone already in the game keeps retrying. */
  private failed(reason: string) {
    if (this.snapshot.status === 'playing') this.reconnectSoon(RETRY_MS);
    else this.stop(reason);
  }

  private reconnectSoon(delay: number) {
    this.disconnect();
    this.timers.push(setTimeout(() => this.connect(), delay));
  }

  private stop(error: string | null) {
    this.disconnect();
    // A failed first attempt keeps the login of an earlier game.
    if (this.snapshot.status === 'playing') writeStorage(STORAGE_KEY, null);
    this.credentials = null;
    this.set({ status: 'idle', error, view: null, spectating: null });
  }

  private disconnect() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const { peer } = this;
    this.peer = null;
    this.connection = null;
    peer?.destroy();
    if (this.snapshot.connected) this.set({ connected: false });
  }
}
