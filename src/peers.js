// Joins src/direct.js to the real things: PeerJS, and a worker for the world.

import { Peer } from 'peerjs';
import { Hosting, Visiting } from './direct.js';
import HostWorker from './host-worker.js?worker&inline';   // in this file, as an update may have removed any other by the time it is needed

/** No servers to find a way through the internet, so devices connect only within their own network. */
const makePeer = (id) => new Peer(id, { config: { iceServers: [] } });
const makeWorker = () => new HostWorker();

/** The way to a new world, or to the one with this number. */
export const direct = ({ code }) => (code === undefined ? new Hosting({ makePeer, makeWorker }) : new Visiting(code, { makePeer }));
