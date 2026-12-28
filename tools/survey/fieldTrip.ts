import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import { terrainHabitat } from '../../client/src/mission/operations/biomes.ts';
import { washout } from '../../client/src/mission/operations/tide.ts';
import { fieldSound } from './fieldSound.ts';
import { label, options, button, find, list, press, say, show, hide } from './controls.ts';
import { district, historyOfGround } from './journal.ts';
import type { Draw, Frame } from './messages.ts';
import { journeys } from './drives.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';

// Only the page has access to persistent storage. The simulation can replay hits in a worker.
function localGround() {
  try {
    return historyOfGround(globalThis.localStorage);
  } catch {
    return historyOfGround();
  }
}

/** The crossing a world's survey opens on. */
export const crossingOf = (world: string) => Object.keys(journeys).find((key) => key.startsWith(world + '/'));

export function fieldTrip(begin: () => void, pause: () => void, choose: (world: number, at: string) => void) {
  const archive = localGround(),
    sound = fieldSound();
  const at = () => list('namedSite').value;
  const index = (key: string) => provinces.findIndex((p) => key.startsWith(p.id + '/'));
  const names = Object.keys(journeys);
  options(
    'crossingSite',
    names,
    names.map((key) => provinces[index(key)]!.name + ' / ' + label(key)),
  );
  const menu = list('crossingSite'),
    quality = list('tripQuality');
  menu.addEventListener('change', () => {
    menu.blur();
    choose(index(menu.value), menu.value);
  });
  quality.addEventListener('change', () => {
    list('resolution').value = quality.value;
    list('resolution').dispatchEvent(new Event('change'));
    quality.blur();
  });
  let running = false,
    paused = false,
    finished = false,
    storm = 0.04,
    block = -1;
  const stop = () => {
    if (!running) return;
    running = paused = finished = false;
    document.body.classList.remove('crossing', 'cleanRun');
    show('voyage', false);
    hide(false);
    pause();
    // Leave the weather at the nearest weather control on handover.
    list('weather').value = storm < 0.28 ? '.04' : storm < 0.76 ? '.58' : '.95';
  };
  const toggle = () => {
    paused = !paused;
    if (paused) sound.pause();
    say('rest', paused ? 'Resume' : 'Pause');
  };
  const start = () => {
    if (journeys[at()] === undefined) return;
    menu.value = at();
    quality.value = list('resolution').value;
    stop();
    begin();
    running = true;
    storm = 0.04;
    document.body.classList.add('crossing');
    say('tripSound', button('sound').textContent ?? 'Sound');
    show('voyage', true);
    show('rest', true);
    say('rest', 'Pause');
    say('control', 'Take control');
    say('leg', 'On foot');
    say('odometer', '0 m');
    find('travelBar').style.width = '0%';
  };
  press('playRun', start);
  press('control', stop);
  press('rest', () => (finished ? start() : toggle()));
  press('sound', () => void sound.toggle());
  press('tripSound', () => void sound.toggle().then(() => say('tripSound', button('sound').textContent ?? 'Sound')));
  press('wide', () => document.body.classList.toggle('cleanRun'));
  const resume = () => document.body.classList.remove('cleanRun');
  press('returnControls', resume);
  addEventListener(
    'keydown',
    (event) => {
      if (!running || event.repeat || event.target instanceof HTMLSelectElement) return;
      if (event.key === 'Escape') {
        resume();
        stop();
        event.stopImmediatePropagation();
      } else if (event.code === 'Space') {
        if (!finished) toggle();
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyM', 'KeyF', 'KeyV', 'ArrowLeft', 'ArrowRight'].includes(event.code)
      ) {
        resume();
        stop();
      }
    },
    true,
  );
  function closure(site: Deployment, time: number, closed: number) {
    return washout(site, site.missionSeed, time, running ? storm : Number(list('weather').value), closed);
  }
  return {
    stop,
    start,
    silence() {
      sound.pause();
    },
    blocked: () => running && (paused || finished),
    active: () => running,
    check(site: Deployment, time: number, closed: number) {
      return closure(site, time, closed) !== block;
    },
    plan(site: Deployment, time: number, closed: number) {
      block = closure(site, time, closed);
      show('flood', block !== closed);
      return block;
    },
    menu() {
      show('playRun', journeys[at()] !== undefined);
    },
    request(draw: Draw) {
      draw.closed = block;
      if (draw.survey) draw.history = archive.read(district(draw));
      if (running) draw.journey = journeys[at()]!;
      return draw;
    },
    persist(packet: Frame) {
      if (packet.edit) {
        const result = archive.save(packet.edit);
        say(
          'memory',
          result === 'Full'
            ? 'Local damage log full · Restore to clear'
            : result === 'Session'
              ? 'Damage retained this session'
              : 'Terrain changes saved locally',
        );
      }
    },
    frame(packet: Frame, site: Deployment, time: number, still: boolean, visible: boolean) {
      // A final worker reply can arrive after the map opens or the guide pauses.
      if (visible && !paused && !finished) sound.frame(packet, site, time, still);
      const { x, z } = packet.cam;
      const biome = terrainHabitat(site, x, z).name;
      const m = packet.motion;
      say(
        'habitat',
        biome +
          (m?.surface ? ' / ' + m.surface : '') +
          (m?.inundation ? ' / ' + Math.round(m.inundation * 100) + ' cm' : ''),
      );
      if (!running) return;
      const part = packet.journey;
      if (!part) {
        stop();
        return;
      }
      storm = packet.front;
      say('leg', part.phase);
      say('odometer', part.metres + ' m' + (m?.driving ? '  /  ' + Math.round(3.6 * m.speed) + ' km/h' : ''));
      find('travelBar').style.width = Math.round(part.fraction * 100) + '%';
      if (part.failed) say('leg', 'Blocked · take control');
      if (part.done) {
        finished = true;
        sound.pause();
        say('rest', 'Replay');
        say('control', 'Explore');
      }
    },
  };
}
