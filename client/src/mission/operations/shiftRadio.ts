// Only people speak. The terminal readouts and evidence in expeditionLog stay on the page.
import type { Strata } from './shiftStrata.ts';

type Take = readonly [seconds: number, speaker: string, words: string];
type Exchange = Record<'entry' | 'opened' | 'leaving', Take>;
export type Excerpts<T> = Record<Strata['district'], Record<'a' | 'b' | 'c', T>>;

// Each block of nine seeds from seed one visits every district. Never use a personal visit count for a squad call.
export function excerptOf(seed: number): 'a' | 'b' | 'c' {
  // Three accounts against four orders. Over 108 surveys each account can appear
  // with every order. A returning crew keeps the same account for a given seed.
  const block = Math.floor(Math.max(0, seed - 1) / 9);
  return (['a', 'b', 'c'] as const)[block % 3]!;
}

export const calls: Excerpts<Exchange> = {
  'Cinder coast': {
    a: {
      entry: [5.6, 'Dispatch', 'The Axis wave hit the hospital ship. Did the last boat get clear?'],
      opened: [5.7, 'S. Orr', 'I strapped her in with my belt. She wanted both addresses written down.'],
      leaving: [5.6, 'Dispatch', 'All nine got out. Her grandson knew the street on Earth by heart.'],
    },
    b: {
      entry: [5, 'Dispatch', 'The ward needs a way to reach patient nine’s family.'],
      opened: [5.6, 'S. Orr', 'She asked for a pencil. Said the boy couldn’t read the street yet.'],
      leaving: [5.7, 'Dispatch', 'Her grandson sent a drawing. Same gate, right down to the broken hinge.'],
    },
    c: {
      entry: [5, 'Dispatch', 'The pilot says they took a piece of fence aboard the boat.'],
      opened: [5.4, 'S. Orr', 'It’s got her kids’ heights on it. I cut it down to fit.'],
      leaving: [5, 'Dispatch', 'The pilot kept the offcut. There’s a name on that bit too.'],
    },
  },
  'White shelf': {
    a: {
      entry: [5, 'Dispatch', 'The ward keeps paging a fitter. Find out who’s on duty.'],
      opened: [5.2, 'S. Orr', 'My belt’s on her stretcher. Stop paging me. I’m on the boat.'],
      leaving: [5, 'Dispatch', 'The pilot says it sounds like Orr calling for himself.'],
    },
    b: {
      entry: [5, 'Dispatch', 'The boat has a fitter aboard. The ward still wants one.'],
      opened: [5, 'S. Orr', 'I called for a fitter myself, before I cut my belt.'],
      leaving: [5.2, 'Dispatch', 'Calls pile up when the line’s busy. His has no send time.'],
    },
    c: {
      entry: [5, 'Dispatch', 'The ward was empty when somebody picked up beside the switchboard.'],
      opened: [5.4, 'S. Orr', 'I left the receiver on her pillow. She wanted to hear him breathe.'],
      leaving: [5.8, 'Dispatch', 'Her grandson fell asleep with his end open. His dad heard the whole thing.'],
    },
  },
  'Salt marsh': {
    a: {
      entry: [5.2, 'Dispatch', 'The pilot heard a hum over the radio just before the crash.'],
      opened: [5.6, 'S. Orr', 'I pulled the last fuse. I can still feel it in my teeth.'],
      leaving: [5.2, 'Dispatch', 'On the pilot’s tape, the hum starts before he opens the channel.'],
    },
    b: {
      entry: [5, 'Dispatch', 'Why is there a search report in Orr’s medical file?'],
      opened: [5, 'S. Orr', 'I thought it was a bad filling. Ask what the others felt.'],
      leaving: [5, 'Dispatch', 'Those were the searchers. The ship came back empty.'],
    },
    c: {
      entry: [5, 'Dispatch', 'Orr handed out earplugs before they started the engines.'],
      opened: [5, 'S. Orr', 'It helped when I took my jaw off the handrail.'],
      leaving: [5, 'Dispatch', 'The pilot felt it through the stick. He was wearing his plugs.'],
    },
  },
  'Basalt flues': {
    a: {
      entry: [5.2, 'Dispatch', 'The Axis wave crossed Nine Bell. Nobody rode the cage back up.'],
      opened: [5, 'M. Saye', 'That’s my brother on the rails. Send the cage back down.'],
      leaving: [5, 'Dispatch', 'His brother heard it up top. He thought it was Saye.'],
    },
    b: {
      entry: [5, 'Dispatch', 'One miner stayed by the brake when the Axis wave hit.'],
      opened: [5, 'M. Saye', 'I’ve got both hands on the brake. Who knocked back?'],
      leaving: [5, 'Dispatch', 'The winch can do that when it takes the weight.'],
    },
    c: {
      entry: [5, 'Dispatch', 'There’s a cup in the brake housing. Is that part of it?'],
      opened: [5.4, 'M. Saye', 'We used it to hear Dad coming. You could tell by his limp.'],
      leaving: [5, 'Dispatch', 'His brother remembers the cup. Says Dad always came home by truck.'],
    },
  },
  'Blue ice': {
    a: {
      entry: [5, 'Dispatch', 'Nine lamps came back. Why did only eight miners draw pay?'],
      opened: [5.2, 'M. Saye', 'I owed my brother a shift. Put the hours on his slip.'],
      leaving: [5, 'Dispatch', 'I’ve put Saye on the roll. His brother keeps the hours.'],
    },
    b: {
      entry: [5, 'Dispatch', 'Whose lamp was number seven? I can’t read the tag.'],
      opened: [5.6, 'M. Saye', 'My brother dented that lamp on his first day. I took it today.'],
      leaving: [5.6, 'Dispatch', 'His brother wants it back. He asked if the dent was still there.'],
    },
    c: {
      entry: [5, 'Dispatch', 'I have two signatures for one battery. Which brother took it down?'],
      opened: [5, 'M. Saye', 'He couldn’t sign in gloves. I did both. I always do.'],
      leaving: [5, 'Dispatch', 'One of those names was already on the slip last week.'],
    },
  },
  'Root vault': {
    a: {
      entry: [5.2, 'Dispatch', 'The miners heard a hum below the pumps. See who stayed behind.'],
      opened: [5.6, 'M. Saye', 'The pumps are off. Cut the fans too. I can still feel it.'],
      leaving: [5, 'Dispatch', 'The hum got louder when the last fan stopped.'],
    },
    b: {
      entry: [5.2, 'Dispatch', 'We lost the mine during the Axis wave. One line stayed open.'],
      opened: [5, 'M. Saye', 'Did someone say “Hold the boat”? We’re underground.'],
      leaving: [5, 'Dispatch', 'Ships use that channel too. I’ll check what passed overhead.'],
    },
    c: {
      entry: [5, 'Dispatch', 'The pump crew left a phone off the hook all night.'],
      opened: [5, 'M. Saye', 'Keep it open. There’s a kid on there. He’s having trouble breathing.'],
      leaving: [5, 'Dispatch', 'The medic counted the breaths. She wants to hear the start again.'],
    },
  },
  'Low orbit': {
    a: {
      entry: [5.4, 'Dispatch', 'One woman’s clocking in on a freighter the Axis wave left empty.'],
      opened: [5.6, 'B. Ren', 'I wired her card to the defrost timer. Her boy still gets paid.'],
      leaving: [5.2, 'Dispatch', 'Leave the timer alone. Send me both names on a private channel.'],
    },
    b: {
      entry: [5, 'Dispatch', 'The freighter still pays a missing woman’s wages to her son.'],
      opened: [5.6, 'B. Ren', 'His mom used to mark his size on the box. Keep doing that.'],
      leaving: [5.2, 'Dispatch', 'He sent the old pair back. Says somebody else can use them.'],
    },
    c: {
      entry: [5, 'Dispatch', 'Somebody paid more to send that board than the boy earned.'],
      opened: [5, 'B. Ren', 'I offered to copy the marks. He wanted the ones she made.'],
      leaving: [5, 'Dispatch', 'His aunt says he stands against it every year on his birthday.'],
    },
  },
  'Shatter belt': {
    a: {
      entry: [5.2, 'Dispatch', 'There’s a crate on that ship addressed to a hospital on Earth.'],
      opened: [5.6, 'B. Ren', 'I packed a boy’s school shoes in Gran’s old pear crate.'],
      leaving: [5.8, 'Dispatch', 'He’s outgrown two pairs waiting for those. I’ll tell him you found them.'],
    },
    b: {
      entry: [5.3, 'Dispatch', 'A boy stopped getting his mother’s pay. Find out where it went.'],
      opened: [5.2, 'B. Ren', 'His grandma buys the shoes. She always gets them a size big.'],
      leaving: [5.2, 'Dispatch', 'The ward’s got the envelope. She wants him to open it himself.'],
    },
    c: {
      entry: [5, 'Dispatch', 'The ward kept the paper that came around the pears.'],
      opened: [5, 'B. Ren', 'Gran reads the names out before bed. She still takes attendance.'],
      leaving: [5.8, 'Dispatch', 'I heard the boy answer twice. Once for himself and once for his mother.'],
    },
  },
  'Red giant': {
    a: {
      entry: [5, 'Dispatch', 'We heard knocking inside the hold after the Axis wave.'],
      opened: [5, 'B. Ren', 'It’s the pipes. They knock when the ice starts to melt.'],
      leaving: [5, 'Dispatch', 'The heaters start when the first card goes through.'],
    },
    b: {
      entry: [5.2, 'Dispatch', 'We’ve got two clocks in that hold. Which one did Ren use?'],
      opened: [5, 'B. Ren', 'The ship’s clock skips when the heater starts. I used Dad’s.'],
      leaving: [5, 'Dispatch', 'Ren checked both clocks. Didn’t say which one needed setting.'],
    },
    c: {
      entry: [5, 'Dispatch', 'There’s a red line across the watch face in the hold.'],
      opened: [5, 'B. Ren', 'I drew it where the long hand was when the knocking stopped.'],
      leaving: [5, 'Dispatch', 'The line’s on the glass. Ren had the glass changed last winter.'],
    },
  },
};
