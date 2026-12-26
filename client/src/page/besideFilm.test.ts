import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { besideFilm } from './besideFilm.ts';

/** One of the opening's decoders, `loading` while its download goes on. */
class Decoder {
  readonly NETWORK_IDLE = 1;
  src: string;
  loading = true;
  constructor(src = '/film') {
    this.src = src;
  }
  get networkState() {
    return this.src === '' ? 0 : this.loading ? 2 : 1;
  }
}

let now = 0;
beforeEach(() => {
  now = 0;
  mock.method(performance, 'now', () => now);
});

/** The opening on a page, with what was said of its film, and `play`, which lets it go on for a time. */
function opened(...decoders: Decoder[]) {
  const page = Object.assign(new EventTarget(), { querySelectorAll: () => decoders });
  const said: boolean[] = [];
  const stop = besideFilm(page as unknown as Document, (comes) => said.push(comes));
  const play = (seconds: number) => {
    for (const end = now + seconds * 1000; now < end; now += 250) page.dispatchEvent(new Event('timeupdate'));
  };
  return { said, stop, play };
}

test("the game's files come once the browser has the film it wants, and are held back while that takes long", () => {
  const front = new Decoder();
  const { said, play } = opened(front, new Decoder(''));
  play(20);
  assert.deepEqual(said, [], 'nothing comes before the film');
  front.loading = false;
  play(1);
  assert.deepEqual(said, [true]);
  front.loading = true;
  play(2);
  front.loading = false;
  play(1);
  front.loading = true;
  play(2);
  assert.deepEqual(said, [true], 'a film that soon has its fill again holds nothing back');
  play(2);
  assert.deepEqual(said, [true, false]);
  play(20);
  front.loading = false;
  play(1);
  assert.deepEqual(said, [true, false, true]);
});

test('the decoder that readies the next pass counts too', () => {
  const [front, back] = [new Decoder(), new Decoder()];
  front.loading = false;
  const { said, play } = opened(front, back);
  play(5);
  assert.deepEqual(said, []);
  back.loading = false;
  play(1);
  assert.deepEqual(said, [true]);
  back.loading = true;
  play(4);
  assert.deepEqual(said, [true, false]);
});

test('an opening with no film yet says nothing, nor does one that has ended', () => {
  const none = opened(new Decoder(''));
  none.play(1);
  const done = new Decoder();
  done.loading = false;
  const over = opened(done);
  over.stop();
  over.play(1);
  assert.deepEqual([none.said, over.said], [[], []]);
});
