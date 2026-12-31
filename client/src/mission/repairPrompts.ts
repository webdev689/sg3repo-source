// The yard and the vehicle share the utility key. Translate the leading key once
// so swapping Interact and Utility cannot translate one key into the other.
import { fieldKeys, type FieldControls } from '../platform/keyBindings.ts';
import { toolPrompt as vehicle, yardGuide as yard } from './repairs.ts';

function promptKey(prompt: string, keys: ReturnType<typeof fieldKeys>) {
  return prompt.replace(/^[EF](?=   )/, (key) => (key === 'E' ? keys.interact : keys.utility));
}

export function toolPrompt(run: Parameters<typeof vehicle>[0], touch: boolean, pad: boolean, prefs?: FieldControls) {
  const tool = vehicle(run, touch, pad);
  if (!tool || touch || pad) return tool;
  const keys = fieldKeys(prefs);
  return keys.utility === 'F' ? tool : { ...tool, prompt: promptKey(tool.prompt, keys) };
}

export function yardGuide(run: Parameters<typeof yard>[0], touch: boolean, pad: boolean, prefs?: FieldControls) {
  const guide = yard(run, touch, pad);
  if (touch || pad) return guide;
  const keys = fieldKeys(prefs);
  if (keys.interact === 'E' && keys.utility === 'F') return guide;
  return {
    ...guide,
    action: guide.action.replace(/\bF\b/, () => keys.utility),
    ...(guide.prompt && { prompt: promptKey(guide.prompt, keys) }),
  };
}
