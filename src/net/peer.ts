import { Peer, type PeerOptions } from 'peerjs';

/**
 * Browsers find each other through a PeerJS server, then talk directly.
 * By default that is the free public PeerJS server. Set VITE_PEER_HOST to use your own.
 */
const { VITE_PEER_HOST: host, VITE_PEER_PORT: port } = import.meta.env;
const options: PeerOptions = host
  ? { host, port: Number(port ?? 443), secure: host !== 'localhost' }
  : {};

const PREFIX = 'de-it-quiz-room-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;

export const createPeer = (code?: string) =>
  code ? new Peer(roomPeerId(code), options) : new Peer(options);

export const roomPeerId = (code: string) => PREFIX + code.toLowerCase();

export const newRoomCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint32Array(CODE_LENGTH)),
    (value) => ALPHABET[value % ALPHABET.length],
  ).join('');

export const cleanCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);

export const joinUrl = (code: string) =>
  `${location.origin}${location.pathname}#/join/${code}`;
