// The Last Shift, as it is heard: one story for each place, told whole in one run. Someone could have left, and stayed.
// Dispatch says where the squad is, the recorder keeps what the one who stayed said, and Dispatch says who the squad
// fought. The recorder is a risk the squad may leave alone, so the two calls make sense without it.
export type Place = 'wreck' | 'cave' | 'derelict';
export type Take = readonly [seconds: number, speaker: string, words: string];

export const calls: Record<Place, Record<'entry' | 'opened' | 'leaving', readonly Take[]>> = {
  wreck: {
    entry: [
      [4.8, 'Dispatch', 'The Mercy of Kestrel. Crimson hospital ship. The wave brought her down.'],
      [3.6, 'Dispatch', 'Her last boat left nine patients behind.'],
    ],
    opened: [
      [2.8, 'Nurse', 'One seat left, Orr. It’s yours.'],
      [3.2, 'S. Orr', 'Ward’s dark. I’ll just see to the lights.'],
      [2.4, 'Nurse', 'The boat’s not going to wait.'],
      [1.6, 'S. Orr', 'I know.'],
      [3, 'Nurse', 'Half of them won’t know you’re there.'],
      [2.6, 'S. Orr', 'Half of them will.'],
    ],
    leaving: [
      [4.8, 'Dispatch', 'That was the ward you fought. All nine, and Orr with them.'],
      [4.6, 'Dispatch', 'The ward lights are on. I’ll mark Orr’s job done.'],
    ],
  },
  cave: {
    entry: [
      [5.4, 'Dispatch', 'Nine Bell. A Jovian mine. Night shift was below when the wave came over.'],
      [2.6, 'Dispatch', 'Nobody came back up.'],
    ],
    opened: [
      [4.4, 'J. Saye', 'Mick, the sirens are going here too. Get out of there.'],
      [3.8, 'M. Saye', 'If I let go of this brake, the cage drops.'],
      [1.8, 'J. Saye', 'Who’s in it?'],
      [1.6, 'M. Saye', 'All eight.'],
      [2.4, 'J. Saye', 'That’s my shift, Mick.'],
      [2.6, 'M. Saye', 'So you owe me one.'],
    ],
    leaving: [
      [4.2, 'Dispatch', 'What you fought down there was the night shift.'],
      [5.2, 'Dispatch', 'J. Saye calls me every week. I’ll tell him you found his brother.'],
    ],
  },
  derelict: {
    entry: [
      [5.4, 'Dispatch', 'The Ice House. A Saturnian food ship. It went quiet when the wave passed.'],
      [3.4, 'Dispatch', 'Six aboard. Nobody’s heard from them since.'],
    ],
    opened: [
      [1.8, 'P. Noor', 'Ren! Get in!'],
      [2.8, 'B. Ren', 'It only locks from out here.'],
      [2.2, 'P. Noor', 'Then leave it open!'],
      [2.4, 'B. Ren', 'And it gets all of us.'],
      [1.4, 'P. Noor', 'Ren.'],
      [4, 'B. Ren', 'There’s shoes in my bunk. See that she gets them.'],
    ],
    leaving: [
      [4.6, 'Dispatch', 'The door didn’t stop it. That was Ren’s crew you fought.'],
      [4.8, 'Dispatch', 'There’s school shoes in Ren’s bunk. I’ll see they get there.'],
    ],
  },
};
