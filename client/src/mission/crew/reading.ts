// What the player and the camera share about a single caption. Only the game can assign a
// cast member. A terminal entry, a visor notice or an arbitrary alias is never a voice command.
import type { Performed } from '../dialogue.ts';
import type { MissionState } from '../../rules/mission.ts';
import { introDelivery, introInterference, stageOf } from '../../platform/introStage.ts';
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import type { BlurbLine, VoiceMood } from '../../platform/messages.ts';

type Scene = Pick<MissionState, 'step' | 'profile' | 'expedition' | 'rescue'> &
  Partial<Pick<MissionState, 'age' | 't'>>;
const team = ['Iles', 'Okafor', 'Reyes'];
const recruits = ['Kovac', 'Adair', 'Moss'];

function source(run: Scene, caption: Performed): Pick<BlurbLine, 'speaker' | 'channel'> | null {
  const { who, voice } = caption;
  if (voice) return { speaker: voice.speaker, channel: voice.channel };
  if (run.expedition) return caption.channel ? { speaker: who, channel: caption.channel } : null;
  const stage = stageOf(run.step);
  if ((who === 'Venn' && stage.inPerson) || who === 'You' || recruits.includes(who))
    return { speaker: who, channel: 'near' };
  if (who === 'Venn' || (stage.squadRadio && team.includes(who))) return { speaker: who, channel: 'radio' };
  const [speaker, label] = who.split('/');
  return speaker && team.includes(speaker.trim()) && label?.endsWith('recorder')
    ? { speaker: speaker.trim(), channel: 'recording' }
    : null;
}

// Direct the authored scene by its beat. On a seek the speaker must not change their
// delivery because a loud event has happened since they started.
function delivery(
  { step, rescue, expedition }: Scene,
  caption: Performed,
  speaker: string,
  channel: BlurbLine['channel'],
): VoiceMood {
  if (caption.voice) return caption.voice.mood;
  if (channel === 'recording') {
    if (speaker === 'Reyes') return 'panicked';
    return !expedition && speaker === 'Okafor' ? 'nervous' : 'whispering';
  }
  if (expedition) return expedition.exit.phase === 'arriving' ? 'aggressive' : 'relaxed';
  // A shout, or a single word that breaks off.
  return introDelivery(step, speaker, /!|^\S+\.\.$/.test(caption.text), rescue?.phase);
}

function space(run: Scene, speaker: string, channel: BlurbLine['channel']): NonNullable<BlurbLine['room']> {
  const stage = stageOf(run.step);
  if (stage.inPerson || stage.mounted) return 'cabin';
  const site = run.expedition?.acoustics;
  if (site) return site === 'tunnel' || site === 'stone' || site === 'chamber' ? 'cavern' : 'cabin';
  if (speaker === 'You' && channel === 'near') return 'helmet';
  if (channel === 'radio') return 'open';
  return stage.outside ? 'open' : 'cabin';
}

// Resolve the delivery once, on a local copy. The network snapshot stays untouched,
// and the same performance drives both the face and the page after a seek.
const spoken = Symbol('spoken');
export type Presented = Performed & { readonly [spoken]: BlurbLine | null };

export function present(run: Scene, caption: Performed): Presented {
  return { ...caption, [spoken]: perform(run, caption) };
}

export function reading(run: Scene, caption: Performed): BlurbLine | null {
  return spoken in caption ? (caption as Presented)[spoken] : perform(run, caption);
}

function perform(run: Scene, caption: Performed): BlurbLine | null {
  const { command, who } = caption;
  if (command)
    return {
      speaker: who,
      identity: who,
      channel: 'radio',
      room: 'open',
      mood: command.distress ? 'panicked' : 'aggressive',
      take: command.serial,
      text: caption.text,
      duration: caption.end - caption.born,
    };
  const part = source(run, caption);
  if (!part) return null;
  const { speaker, channel } = part;
  const { text, script, born, end, voice } = caption;
  const actor = speaker === 'You' || script ? fieldIdentity(run.profile) : null;
  const identity = voice?.identity ?? (speaker === 'You' && actor?.soldier ? 'soldier/' + actor.soldier.seed : speaker);
  const onset = (run.age ?? born) - ((run.t ?? born) - born);
  const interference =
    introInterference(run.step, speaker, onset) ?? 0.55 * (run.expedition?.returnLine?.strength ?? 0);
  return {
    ...part,
    identity,
    text,
    duration: end - born,
    room: voice?.channel === 'near' ? 'helmet' : space(run, speaker, channel),
    mood: delivery(run, caption, speaker, channel),
    take: voice?.take ?? (channel === 'recording' ? 0 : Math.round(born * 1000)),
    ...(channel === 'radio' && interference > 0 && { interference }),
    ...(script && { script, alias: caption.alias || actor?.call || 'Four' }),
  };
}
