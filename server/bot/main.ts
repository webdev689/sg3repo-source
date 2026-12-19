// The bot's Worker as Cloudflare runs it: the routes and the clock of `worker.ts`, and the Gateway. An entry of its
// own, since the platform takes every export of a Worker's entry as a handler, and `worker.ts` exports more for the
// tests.
export { BotGateway } from './worker.ts';
export { default } from './worker.ts';
