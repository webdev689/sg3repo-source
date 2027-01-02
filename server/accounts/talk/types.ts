// What the parts of a commander's talk hand to each other. A line is heard (its words and what they name), read (which
// move it is, of all the things people say), answered by every part that knows something, and the best answer is said
// in the commander's own voice. No part writes anything down but through `Learned`, and no part asks the network.

/** One line of a conversation, oldest first. `you` is the player the commander talks with. */
export interface Turn {
  readonly by: 'you' | 'me' | 'other';
  readonly text: string;
  /** When it was said, ms. */
  readonly at: number;
  /** Which answer one of the commander's own lines was. */
  readonly mark?: Mark;
}

/** What is kept of an answer besides its words: codes, and never anything a player wrote. */
export interface Mark {
  /** The move it answered. */
  readonly move: string;
  /** Which of that move's replies it was, where the library had it. */
  readonly reply?: number;
}

/** What a span of words names. */
export type Kind =
  | 'person'
  | 'animal'
  | 'soldier'
  | 'commander'
  | 'thing'
  | 'food'
  | 'place'
  | 'event'
  | 'activity'
  | 'day'
  | 'time'
  | 'date'
  | 'span'
  | 'number'
  | 'money'
  | 'distance'
  | 'planet'
  | 'mission'
  | 'enemy'
  | 'gear'
  | 'vehicle'
  | 'faction'
  | 'union';

/** Somebody or something a line names. */
export interface Entity {
  /** As it was written, without "a", "the" or "my": "old sofa", "Pepper", "wednesday". */
  readonly text: string;
  /** The word it turns on, in its plain form: "sofa", "pepper", "wednesday". */
  readonly head: string;
  readonly kind: Kind;
  /** It is a name, not a description. */
  readonly named?: boolean;
  /** Whose it is: "you" for the player's, "me" for the commander's, or somebody's name. */
  readonly of?: string;
  /** What the player calls them by. */
  readonly pronoun?: 'she' | 'he' | 'they' | 'it';
  /** A number, and what it counts or measures: 12 seats, 3 hours. */
  readonly value?: number;
  readonly unit?: string;
  /** Where its words stand in `Heard.words`, from and up to. */
  readonly from: number;
  readonly to: number;
}

export interface Word {
  /** As written, and with its typos and slang put right, in lower case. */
  readonly raw: string;
  readonly word: string;
  /** Its plain form: "went" is "go", "cats" is "cat". */
  readonly lemma: string;
  readonly tag: Tag;
}

export type Tag =
  | 'noun'
  | 'name'
  | 'pronoun'
  | 'verb'
  | 'helper'
  | 'adjective'
  | 'adverb'
  | 'number'
  | 'article'
  | 'preposition'
  | 'joiner'
  | 'question'
  | 'not'
  | 'shout'
  | 'mark';

/** One thing said of somebody or something: who or what, what they did or are, and to what. */
export interface Clause {
  readonly subject?: Entity | 'you' | 'me' | 'us';
  /** The verb's plain form, or "be" and what it is said to be. */
  readonly verb?: string;
  readonly object?: Entity;
  readonly is?: string;
  readonly rest: readonly Entity[];
  readonly when: 'past' | 'now' | 'ahead';
  readonly not: boolean;
}

/** What a question wants. */
export interface Question {
  readonly wants:
    'who' | 'what' | 'which' | 'when' | 'where' | 'why' | 'how' | 'how many' | 'how much' | 'how long' | 'yes';
  /** The words that say what it is about, in their plain form, without the small ones. */
  readonly about: readonly string[];
  /** Whom it is about. */
  readonly of: 'you' | 'me' | 'us' | 'other';
  /** What it offers to choose from: "hot or smoky". */
  readonly options?: readonly string[];
  /** It asks for something said before: "what did I say", "remind me", "again". */
  readonly recalls: boolean;
}

/** What a line is about and how it sounds, over all the moves it may be: worth more than any one of them. */
export interface Sense {
  /** How much of it each domain has, 0 to 1. What the talk was on before is still there, fading. */
  readonly about: Readonly<Record<string, number>>;
  /** How likely it wants each reaction (`library/react.json`), 0 to 1. Only this line counts. */
  readonly wants: Readonly<Record<string, number>>;
  /** -1 bad for them, 1 good for them. */
  readonly feel: number;
}

/** A line as it was heard. */
export interface Heard {
  readonly text: string;
  /** The line with its typos and slang put right, in lower case, as the reader takes it. */
  readonly clean: string;
  readonly words: readonly Word[];
  readonly entities: readonly Entity[];
  readonly clauses: readonly Clause[];
  /** Every question in it, in order. */
  readonly questions: readonly Question[];
  /** How it sounds: -1 bad for them, 1 good for them. */
  readonly feel: number;
  /** It puts something said before right: "wait no, it's Tuesday", "*15th", "scrap that". */
  readonly corrects: boolean;
}

/** Which move a line is, with how sure the reader is. */
export interface Read {
  readonly move: string;
  readonly sure: number;
}

export type Tone = 'warm' | 'dry' | 'blunt' | 'playful' | 'formal';

/** What has to be so for a reply to be said. */
export type If =
  /** They have lost a soldier whose name they know, have one healing, flew today, and how their last flight went. */
  | 'lost'
  | 'hurt'
  | 'flew'
  | 'won'
  | 'failed'
  /** They are on a mission with the player now, or in their Company waiting. */
  | 'mission'
  | 'party'
  /** They are somebody's friend or rival, and in a Union. */
  | 'friend'
  | 'rival'
  | 'union'
  /** They have flown with this player three times or more, or never. */
  | 'bonded'
  | 'new';

/** One thing a commander may answer a move with. Slots in braces are filled from the line or the commander's life. */
export interface Reply {
  readonly say: string;
  readonly if?: readonly If[];
  /** The domains it is for, where it does not fit every subject. */
  readonly about?: readonly string[];
  readonly tone?: Tone;
  /** What they say if they are asked why, and how they take a yes, a no or anything else to what they asked. */
  readonly why?: string;
  readonly yes?: string;
  readonly no?: string;
  readonly other?: string;
}

/** Something to ask or say about what a line tells, once it is known who did what to what (`wonder.ts`). */
export interface Wonder extends Reply {
  /** Who it may be about: the player, or somebody or something else. Without it, anybody. */
  readonly of?: 'you' | 'other';
  /** When it may have happened, of "past", "now" and "ahead". Without it, at any time. */
  readonly then?: string;
  /** It fits only what did not happen or is not so. Everything else fits only what did or is. */
  readonly not?: true;
  /** For a thing: the verbs it goes with. "What is it called?" is for a dog somebody has, and not for one they saw. */
  readonly with?: string;
  /** What it asks for, so that nobody is asked what they have said. */
  readonly gap?: 'when' | 'long' | 'where' | 'who' | 'why' | 'many' | 'name';
}

/** One of the things people say, and how a commander may answer it. Its example lines stand in `tools/talk/says/`. */
export interface Move {
  /** What somebody does who says this, in one plain sentence. */
  readonly when: string;
  /** The moves, or whole domains of them, that it usually follows. */
  readonly after?: readonly string[];
  readonly feel?: -1 | 0 | 1;
  /** The reaction whoever says it is after, and the next likeliest, by their names in `library/react.json`. */
  readonly wants?: readonly string[];
  /** The part of the code that answers it. Its replies are then for when that part has nothing. */
  readonly by?: string;
  /** Somebody may be in danger, so it is answered before anything else a line may be (`danger.ts`). */
  readonly urgent?: true;
  readonly replies: readonly (string | Reply)[];
}

/** One of the commander's own soldiers. */
export interface Trooper {
  readonly name: string;
  readonly role: string;
  readonly missions: number;
  readonly healing: boolean;
}

/** One of the commander's own flights. */
export interface Flight {
  readonly at: number;
  readonly won: boolean;
  readonly planet: string;
  readonly region?: string;
  readonly kind?: string;
  readonly level?: string;
  readonly with: readonly string[];
  /** The soldier it cost. */
  readonly lost?: string;
}

/** The commander who talks, as their own record has them. Nothing here is anything a player said. */
export interface Self {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly faction: string;
  readonly union?: string;
  readonly ship: string;
  readonly shipClass: string;
  readonly crew: readonly Trooper[];
  /** Soldiers they lost, the latest first, where they remember them. */
  readonly lost: readonly { readonly name: string; readonly where?: string; readonly at?: number }[];
  /** Their flights, the latest first. */
  readonly flights: readonly Flight[];
  readonly friends: readonly string[];
  readonly rivals: readonly { readonly name: string; readonly why?: string }[];
  readonly mentor?: string;
  /** How they are, 0 to 100: how steady under fire, how open to people, how true to their own side. */
  readonly nerve: number;
  readonly warmth: number;
  readonly loyalty: number;
  /** How they feel now, what they are about, and what they are after, each in a few words. */
  readonly mood: string;
  readonly doing?: string;
  readonly goal?: string;
  readonly title?: string;
}

/** The player they talk with, as this commander knows them. */
export interface Listener {
  readonly name: string;
  readonly faction?: string;
  /** Missions flown together, and how far they trust the player, 0 to 100. */
  readonly flown: number;
  readonly trust: number;
  /** What they kept of earlier talks. */
  readonly notes: readonly Note[];
}

/** A fact the player told them that may be kept: labels, never a sentence of theirs (`notes.ts`). */
export interface Note {
  /** What it is about, and what is said of it: "dog" "name" "Biscuit", "driving test" "soon" and the day it is. */
  readonly about: string;
  readonly what: 'name' | 'has' | 'likes' | 'hates' | 'learns' | 'plays' | 'makes' | 'soon';
  readonly is: string;
  readonly at: number;
  /** When they last brought it up themselves. */
  readonly raised?: number;
}

/** The mission the two are on or about to fly, and the war as it stands, as far as the game can tell. */
export interface Scene {
  readonly now: number;
  readonly mission?: {
    readonly kind: string;
    readonly planet: string;
    readonly region?: string;
    readonly level: string;
    readonly begun: boolean;
  };
  /** Planets by name, with who holds how many of their regions. */
  readonly planets: readonly { readonly name: string; readonly held: Readonly<Record<string, number>> }[];
  /** The fights going on now, the nearest to being settled first. */
  readonly fronts: readonly {
    readonly planet: string;
    readonly region: string;
    readonly attacker: string;
    readonly defender: string;
    readonly bar: number;
  }[];
}

/** Everything a commander has to go by when they answer. The same one gives the same answer. */
export interface Ask {
  readonly line: string;
  /** What was said before it, oldest first, without the line itself. */
  readonly past: readonly Turn[];
  readonly self: Self;
  readonly listener: Listener;
  readonly scene: Scene;
  /** A number of its own for each line, so that two commanders do not choose alike. */
  readonly seed: number;
}

/** A past line with what it meant. */
export interface HeardTurn extends Turn {
  readonly heard: Heard;
  readonly reads: readonly Read[];
}

/** The line being answered, and everything there is to answer it with. */
export interface Moment {
  readonly ask: Ask;
  readonly heard: Heard;
  /** The likeliest moves, the likeliest first. */
  readonly reads: readonly Read[];
  readonly sense?: Sense;
  readonly past: readonly HeardTurn[];
}

/** One answer a part offers. */
export interface Offer {
  readonly say: string;
  /** How sure the part is that this answers what was said, 0 to 1. */
  readonly sure: number;
  readonly mark: Mark;
  readonly tone?: Tone;
  /** It tells the player something they did not know, or asks what the commander would like to know. */
  readonly news?: boolean;
  /** What they kept of an earlier talk that it brings up. */
  readonly note?: Note;
}

/** A part that may answer. It offers nothing where it knows nothing. */
export type Part = (moment: Moment) => readonly Offer[];

export interface Answer {
  readonly say: string;
  readonly mark: Mark;
  /** Everything the commander keeps of the player from now on, where this line changed it. */
  readonly notes?: readonly Note[];
}
