// What a mission asks of the page's shared systems where the player is now: which of the game's own screens shows,
// whether the player plays here, which orbital support the wrist offers, and the like. A mission's table fills one for
// each of its steps (the intro's in introStage.ts), and each system reads it, never which step the run is at, so each
// carries over to the next mission as it is. The rules have the same (`crates/mission/src/stage.rs`).

/** The game's own screens around a mission: the title, the crossing to a file, the debrief and the ship's deck. */
export type Screen = 'title' | 'crossing' | 'debrief' | 'hub';

/** A form a mission opens: the account, the commander's appearance and history, a vessel or a Foundry's pledge. */
export type Form = 'account' | 'create' | 'history' | 'commission' | 'pledge';

/** The mission's settings where the player is now. */
export interface MissionStage {
  /** Which of the game's own screens shows, or none in a mission. */
  readonly screen: Screen | null;
  /** The form that opens here, if any. */
  readonly form: Form | null;
  /** The player plays here: moves, fights and uses, rather than watching a film or filling in a form. */
  readonly play: boolean;
  /** Field equipment remains available through cut-ins between fights. */
  readonly field: boolean;
  /** A film's length, seconds, where one plays. */
  readonly film: number | undefined;
  /** The film can be skipped. */
  readonly skippable: boolean;
  /** A film that cuts into a fight: the pointer stays held through it, and hiding the page pauses it. */
  readonly cutIn: boolean;
  /** The mission's first film, where the title's film stops. */
  readonly firstFilm: boolean;
  /** The recruit first sees their own hands here. */
  readonly handsSeen: boolean;
  /** The recruit has no face yet: their look is not made. */
  readonly faceless: boolean;
  /** The recruit may change outfit here. */
  readonly wardrobe: boolean;
  /** Enemies fight here. */
  readonly combat: boolean;
  /** A frag can be drawn and thrown here. */
  readonly frags: boolean;
  /** The player is on a planet's surface, under the open sky. */
  readonly outside: boolean;
  /** The wrist offers the heavy weapon's drop. */
  readonly heavy: boolean;
  /** The heavy weapon's drop is on its way down. */
  readonly heavyInbound: boolean;
  /** The heavy weapon has landed, for the player to take. */
  readonly heavyLanded: boolean;
  /** The wrist offers the field's support: supplies, the kinetic strike and the boost pack. */
  readonly fieldSupport: boolean;
  /** The ship's link reaches the wrist only through a ground relay here, indoors. */
  readonly relay: boolean;
  /** Riflemen take aim at the player here. */
  readonly riflemen: boolean;
  /** A strafe sweeps the field. */
  readonly strafe: boolean;
  /** The boss fights here: the centre of the screen stays clear for its targets. */
  readonly boss: boolean;
  /** A fallen teammate can be recovered here. */
  readonly rescue: boolean;
  /** The way on climbs here: the map's legend marks the slope. */
  readonly uphill: boolean;
  /** A press of use at a place moves the mission on here. */
  readonly usePlace: boolean;
  /** The way out: its ring is powered from here, open, or its coils are cut. */
  readonly transmat: 'power' | 'open' | 'cut' | null;
  /** The player is in a vehicle's turret: nothing on foot shows, and the camera is the vehicle's. */
  readonly mounted: boolean;
  /** The speakers are in the room, not on the radio. */
  readonly inPerson: boolean;
  /** The squad's voices come over the radio here. */
  readonly squadRadio: boolean;
  /** Live calls from attached commanders are allowed during a deployed mission. */
  readonly commanderRadio: boolean;
  /** The run heads home: the home's scene is made ready. */
  readonly homeward: boolean;
}
