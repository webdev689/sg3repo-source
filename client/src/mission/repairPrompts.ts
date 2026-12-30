// The yard and the vehicle use the same utility action. Translate its canonical
// keyboard token only in the two fields that can contain a shortcut.
import { fieldKeys, type FieldControls } from '../platform/keyBindings.ts';
import { toolPrompt as vehicle, yardGuide as yard } from './repairs.ts';

function utilityKey(touch: boolean, pad: boolean, prefs?: FieldControls) {
  if (touch || pad) return;
  const key = fieldKeys(prefs).utility;
  return key === 'F' ? undefined : key;
}

export function toolPrompt(run: Parameters<typeof vehicle>[0], touch: boolean, pad: boolean, prefs?: FieldControls) {
  const tool = vehicle(run, touch, pad);
  const key = utilityKey(touch, pad, prefs);
  return tool && key ? { ...tool, prompt: tool.prompt.replace(/^F(?=   )/, key) } : tool;
}

export function yardGuide(run: Parameters<typeof yard>[0], touch: boolean, pad: boolean, prefs?: FieldControls) {
  const guide = yard(run, touch, pad);
  const key = utilityKey(touch, pad, prefs);
  if (!key) return guide;
  return {
    ...guide,
    action: guide.action.replace(/\bF\b/g, key),
    ...(guide.prompt && { prompt: guide.prompt.replace(/^F(?=   )/, key) }),
  };
}
