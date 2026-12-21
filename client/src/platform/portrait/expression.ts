/** A face's expression at one moment: the mouth shape (0 seal, 1 narrow, 2 open, 3 rounded, 4 teeth), whether
 *  the eyes are shut, the glance (-1 left, 0 ahead, 1 right), whether the eyes look down, and the brow (-1 knit,
 *  0 rest, 1 raised, 2 one raised, 3 raised high). */
export interface Expression {
  mouth: number;
  blink: boolean;
  gaze: number;
  down: boolean;
  brow: number;
}

/** Shared idle and comms facial motion. The scripted wake and briefing cues remain in the campaign. */
// prettier-ignore
export function expression(t:number,talk:boolean):Expression{
 const key=t%5
 return {
  mouth:talk?Number('012104003221041100102314'[Math.floor(t*12)%24]):0,
  blink:(t+.2)%3.96>3.83||t%8.92>8.81,
  gaze:talk?(t%6.3<.74?1:t%6.3>5.3?-1:0):(key<.66||key>4.57?1:key>3.21&&key<3.77?-1:0),
  down:talk&&key>2.24&&key<2.56,
  brow:talk?(key>.6&&key<1.1?2:key>2.18&&key<3?-1:key>3.5&&key<4.4?1:0):0
 }
};
