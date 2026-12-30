// The portal alone supplies this script. It hears when Stargrim gives the player control, never the player's input,
// commander, callsign or save. The game starts even if the script or the portal's handshake fails.
import type { ToPage } from '../platform/messages.ts';
import { type Scored, SoundHost } from './sound.ts';

interface RookieSDK {
  init(options: { game: string }): Promise<{ ok: boolean }>;
  game: {
    loaded(): Promise<unknown>;
    gameplayStart(): Promise<unknown>;
    gameplayStop(): Promise<unknown>;
  };
  audio: {
    muted(): boolean;
    onChange(heard: (muted: boolean) => void): void;
  };
}

/** The portal's mute and the page's own visibility each silence the host. Neither can undo the other's silence or
 *  overwrite the player's saved volume. */
class PortalSound extends SoundHost {
  private muted = false;
  private away = false;

  override hidden(hidden: boolean): void {
    this.away = hidden;
    super.hidden(hidden || this.muted);
  }

  mute(muted: boolean): void {
    this.muted = muted;
    this.hidden(this.away);
  }
}

/** The existing game thread can finish loading while the SDK is still waiting for the frame around it. Remember
 *  what is playable now, so a late reply never reports a round that has already finished. */
export function rookieGamers(
  slug: string,
  game: Pick<Worker, 'addEventListener'>,
  score: Scored,
  portal: EventTarget & { readonly rg?: RookieSDK } = window,
  page: EventTarget & { readonly hidden: boolean } = document,
): SoundHost {
  const sound = new PortalSound(undefined, score);
  const sdk = portal.rg;
  if (!sdk) return sound;

  let ready = false;
  let loading = true;
  let loaded = false;
  let controls = false;
  let menu = false;
  let briefing = false;
  let envoy = false;
  let away = false;
  let ended = false;
  let playing = false;

  const update = () => {
    if (!ready) return;
    if (!loaded && !loading && !ended) {
      loaded = true;
      // v1 queues the play events behind this call while it asks for the play id.
      void sdk.game.loaded().catch(() => undefined);
    }
    const active = loaded && !loading && controls && !menu && !briefing && !envoy && !page.hidden && !away && !ended;
    if (active === playing) return;
    playing = active;
    void (active ? sdk.game.gameplayStart() : sdk.game.gameplayStop()).catch(() => undefined);
  };

  const stop = () => {
    ended = true;
    update();
  };
  game.addEventListener('error', stop);
  game.addEventListener('message', ({ data }: MessageEvent<ToPage>) => {
    if (data.kind === 'loading') loading = data.loading !== null;
    else if (data.kind === 'playing') controls = data.where !== 'title';
    else if (data.kind === 'menu') menu = data.menu !== null;
    else if (data.kind === 'envoy') envoy = data.data !== null;
    else if (data.kind === 'briefing') {
      // Map updates and the pad's countdown share this message with the planning screen.
      if (data.said === null) briefing = false;
      else if ('open' in data.said) briefing = true;
    } else if (data.kind === 'lost' || data.kind === 'outdated' || (data.kind === 'say' && data.ends)) return stop();
    else return;
    update();
  });
  page.addEventListener('visibilitychange', update);
  portal.addEventListener('pagehide', () => {
    away = true;
    update();
  });
  portal.addEventListener('pageshow', () => {
    away = false;
    update();
  });

  const start = async () => {
    const answer = await sdk.init({ game: slug });
    if (!answer.ok || ended) return;
    ready = true;
    update();
    sound.mute(sdk.audio.muted());
    sdk.audio.onChange((muted) => sound.mute(muted));
  };
  void start().catch(() => undefined);
  return sound;
}
