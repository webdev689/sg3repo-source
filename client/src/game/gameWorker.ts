import { unhandled, type ToGame } from '../platform/messages.ts';

addEventListener('message', (event: MessageEvent<ToGame>) => {
  const message = event.data;
  switch (message.kind) {
    case 'start':
      break;
    default:
      unhandled(message.kind);
  }
});
