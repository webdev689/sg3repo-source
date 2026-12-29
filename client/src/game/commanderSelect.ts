// The title's commander screen, on the game's side: which commander the player starts with. It asks what the slots
// keep, shows them, and joins the room again as the commander chosen, whose own file the room then plays on from.
// Each slot's file is its own, and so is each account's four: nothing here reads one for another.
import { careerOf } from '../../../shared/crew/commanderCareer.ts';
import { noTitle } from '../../../shared/crew/titles.ts';
import { founderGlyph, bannerId } from '../../../shared/crew/marketBanners.ts';
import { SLOTS } from '../../../shared/rooms/roomNames.ts';
import type { KeptCommanders } from '../net/commanders.ts';
import { type CommanderSaid, type Commanders, COMMANDERS_DOWN } from '../platform/accountMessages.ts';
import type { Choice } from '../platform/messages.ts';
import { phases } from '../platform/introStage.ts';
import { lookOf } from '../platform/wardrobe.ts';
import type { MissionFile, Step } from '../rules/mission.ts';
import type { Shell } from './shell.ts';
import type { ShellOut } from './shellOut.ts';

/** A name the rules take for a commander's (`valid_alias`). */
const CALLSIGN = /^[A-Za-z0-9_-]{3,18}$/;

/** The opening of a commander from before there was one: they have been met. */
const MET = { seed: 0, vessel: '', livery: 0, commander: true } as const;

/** Steps that a file from before the finale or its vessel's film was kept at, as `saved_at` in the rules' `steps.rs`
 *  reads them. */
export const KEPT_AT: Partial<Record<string, Step>> = { extract: 'repair', commission: 'boarding' };

/** A slot's file as it is kept, or null for none. Only the accounts say in it which titles are its commander's. */
function readFile(file: string | null): (Partial<MissionFile> & { readonly titles?: readonly number[] }) | null {
  try {
    const read: unknown = JSON.parse(file ?? 'null');
    return typeof read === 'object' ? read : null;
  } catch {
    return null;
  }
}

/** What a slot's file says of its commander, whose titles are `earned`, or null for none: a file the rules would not
 *  resume is none. */
export function commanderOf(file: string | null, earned?: readonly number[]): CommanderSaid | null {
  const read = readFile(file);
  if (!read) return null;
  const { alias, look, cleared, intro, wardrobe, haul, title: chosen = noTitle } = read;
  const title = (earned ?? read.titles ?? []).includes(chosen) ? chosen : noTitle;
  const save = (read.save && KEPT_AT[read.save]) ?? read.save;
  if (typeof alias !== 'string' || !CALLSIGN.test(alias) || !save || !Object.hasOwn(phases, save) || !look) return null;
  const worn = lookOf({ save, look, ...(intro && { intro }), ...(wardrobe && { wardrobe }) });
  const { level } = careerOf((haul as { bank?: { credits?: number } } | undefined)?.bank?.credits ?? 0);
  return { alias, look: worn, save, cleared: !!cleared, level, title, ...(intro && { intro }) };
}

export class CommanderSelect {
  private revision = 0;
  glyph = 0;

  /** A 401 may replace this tab's account when another room asks for a ticket. The next welcome
   *  must choose afresh even if we were about to go straight back into play. */
  session(revision: number, joined: boolean): void {
    if (this.revision === revision) return;
    this.revision = revision;
    const requested = this.joining === 'choose';
    this.asked++;
    this.kept = null;
    this.earned.clear();
    this.username = null;
    this.discord = false;
    this.glyph = 0;
    this.runs = null;
    this.joining = 'choose';
    this.busy = 'reading';
    if (!joined && this.shell.route === 'commanders') this.show();
    if (!joined && !requested) this.out.rejoin();
  }

  get founder(): boolean {
    return this.kept?.founder === true;
  }

  /** Do not depend on the separate crew refresh to get a commander's banner right on opening pause. */
  get insignia() {
    const earnedGlyphs = [...(this.kept?.purchases?.[this.out.commanders.slot] ?? [])];
    if (this.founder) earnedGlyphs.push(founderGlyph);
    return { glyph: this.glyph, ...(earnedGlyphs.length && { earnedGlyphs }) };
  }

  /** The accounts said which titles are the commander's in `slot`. */
  titled(slot: number, earned: readonly number[]): void {
    this.earned.set(slot, earned);
  }

  canWearTitle(profile: MissionFile, id: number) {
    if (!profile.cleared || profile.practice) return false;
    return id === noTitle || !!this.earned.get(this.out.commanders.slot)?.includes(id);
  }

  wear(glyph: number) {
    if (glyph === founderGlyph && !this.founder) return;
    this.glyph = bannerId(glyph);
  }

  /** The account the commanders are of, by its username: null for a guest, or alone. */
  username: string | null = null;
  /** Whether Discord keeps that account, so a guest's callsign needs no password. */
  discord = false;
  /** What was just done to the account, in words the screen says until it closes. */
  note: string | null = null;
  private kept: KeptCommanders | null = null;
  /** The titles that are each slot's commander's, as the accounts last said them, with their files or their crew. */
  private readonly earned = new Map<number, readonly number[]>();
  private chosen = 0;
  private busy: Commanders['busy'] = null;
  private refused: string | null = null;
  /** Counts what is asked of the files, so an answer to an older ask changes nothing. */
  private asked = 0;
  /** The room is being joined again to open the screen, or to start the commander chosen. */
  private joining: 'choose' | 'go' | null = null;
  /** The slot whose commander the run is: none once they are deleted, until the room is joined again. It is not the
   *  slot the room is asked for, which changes before the run does. */
  private runs: number | null = null;
  /** The last delete asked, once it is answered or given up. */
  private removed: Promise<void> = Promise.resolve();
  private readonly shell: Shell;
  private readonly out: ShellOut;

  constructor(shell: Shell, out: ShellOut) {
    [this.shell, this.out] = [shell, out];
  }

  /** What a run made again does at the title: `go` on as the commander chosen, `choose` one, or stay (null). */
  get next(): 'choose' | 'go' | null {
    return this.joining ?? (this.shell.route === 'commanders' ? 'choose' : null);
  }

  /** The requested slot changes before its file arrives. Never enlist the previous run in that slot. */
  get crewSlot(): number | null {
    return this.next || this.runs !== this.out.commanders.slot ? null : this.runs;
  }

  /** Whether the screen open now is the one a room joined again opens: closed meanwhile, it would blink. */
  get stays(): boolean {
    return this.shell.route === 'commanders' && this.next === 'choose' && this.shell.stage?.screen === 'title';
  }

  /** Whether the commander about to be played is past the intro: the one chosen while the screen shows the slots, else
   *  the run's. */
  get cleared(): boolean {
    const chosen = this.shell.route === 'commanders' && this.kept;
    return !!(chosen ? this.said(this.chosen) : this.shell.run?.saved)?.cleared;
  }

  /** Opens the screen, asking what the slots keep. Open already, as the room is joined again, it goes on showing them
   *  and what it waits for until they are read, so nothing blinks. */
  open(): void {
    if (this.shell.route !== 'commanders') this.kept = null;
    const again = this.kept !== null;
    // A delete still on its way is waited for, or the slots would show who it is about to take.
    this.read(
      this.removed.then(() => this.out.commanders.list()),
      this.busy ?? 'reading',
      (kept) => {
        if (!kept) this.kept = null;
        else if (!again) this.chosen = kept.last;
      },
    );
  }

  /** The room was joined, and the run made of the slot it was asked for. */
  made(): void {
    [this.runs, this.joining] = [this.out.commanders.slot, null];
  }

  /** The screen closed, for the title or for a run made again. */
  closed(): void {
    this.asked += 1;
    [this.joining, this.busy, this.refused, this.note] = [null, null, null, null];
  }

  /** The account form's entry, through the accounts: the reference's act once they take it, else their words. */
  account(alias: string, password: string, returning: boolean): void {
    const { shell, out } = this;
    if (!out.account || shell.stage?.form !== 'account') return;
    const refused = (why: string) => out.menus({ kind: 'accountRefused', why });
    out.account(alias, password, returning).then(
      (why) => {
        if (why !== null) return refused(why);
        shell.sound();
        this.username = returning ? null : alias;
        if (returning) {
          // Another account has its own four commanders, and none of this one's: the room is joined again as it, also
          // where a lost room was joined again as the last one meanwhile.
          this.joining = 'choose';
          return out.rejoin();
        }
        // A run made again meanwhile takes the name as it comes to the form (`callsign`).
        if (shell.stage?.form === 'account') shell.act({ account: alias });
      },
      (error: unknown) => refused(error instanceof Error ? error.message : String(error)),
    );
  }

  /** This browser is a new guest's, as `note` says why: the room is joined again as it, and the screen opens. */
  again(note: string): void {
    [this.username, this.discord, this.kept, this.glyph] = [null, false, null, 0];
    this.earned.clear();
    [this.joining, this.note] = ['choose', note];
    this.out.rejoin();
  }

  /** The name a new commander of a signed-in account starts under, or null where the player is asked for one. */
  get callsign(): string | null {
    return this.out.account && this.username !== null && CALLSIGN.test(this.username) ? this.username : null;
  }

  heard({ action, slot, glyph }: Extract<Choice, { kind: 'commander' }>): void {
    if (this.shell.route !== 'commanders') return;
    if (action === 'back') return this.shell.toTitle();
    if (this.busy) return;
    if (action === 'retry') return this.open();
    if (!this.kept || slot < 0 || slot >= SLOTS) return;
    this.chosen = slot;
    if (action === 'play') {
      this.glyph = 0;
      if (glyph && this.said(slot)) this.wear(glyph);
      return this.play(slot);
    }
    if (action === 'delete') return this.remove(slot);
    this.figure();
  }

  private play(slot: number): void {
    const { commanders } = this.out;
    // The room already plays this commander, and its run resumes what the slot keeps.
    const asked = slot === commanders.slot && slot === this.runs;
    const joined = asked && (this.said(slot) === null) === (this.shell.run?.saved === null);
    commanders.play(slot);
    if (joined) return this.shell.goOn();
    [this.joining, this.busy, this.refused] = ['go', 'entering', null];
    this.show();
    this.out.rejoin();
  }

  private remove(slot: number): void {
    if (!this.said(slot)) return;
    const removing = this.out.commanders.remove(slot);
    // Left before its answer, or never answered, it may still have deleted them: the run is theirs no more.
    const forget = () => {
      if (slot === this.runs) this.runs = null;
    };
    this.removed = removing.then(forget, forget);
    this.read(removing, 'deleting', (kept) => {
      if (!kept || slot !== this.out.commanders.slot) return;
      // The room still holds the deleted commander's file: it is joined again, and the screen opens on what is left.
      // Until then nothing starts, or it would be the deleted commander's run.
      [this.joining, this.busy] = ['choose', 'deleting'];
      this.out.rejoin();
    });
  }

  /** Shows the screen `busy` with an ask of the files, then what they answered, or that they did not (null). */
  private read(
    asking: Promise<KeptCommanders>,
    busy: Commanders['busy'],
    then: (kept: KeptCommanders | null) => void,
  ): void {
    const asked = ++this.asked;
    [this.busy, this.refused] = [busy, null];
    this.show();
    const answered = (change: () => void): void => {
      if (asked !== this.asked) return;
      this.busy = null;
      change();
      this.show();
    };
    asking.then(
      (kept) =>
        answered(() => {
          [this.kept, this.username, this.discord] = [kept, kept.username, kept.discord];
          for (const [slot, file] of kept.files.entries()) this.titled(slot, readFile(file)?.titles ?? []);
          then(kept);
        }),
      () =>
        answered(() => {
          this.refused = COMMANDERS_DOWN;
          then(null);
        }),
    );
  }

  /** The commander in `slot`: the run's own, as it last saved, which the files may not hold yet. */
  private said(slot: number): CommanderSaid | null {
    const saved = slot === this.runs ? this.shell.run?.saved : null;
    return commanderOf(saved ? JSON.stringify(saved) : (this.kept?.files[slot] ?? null), this.earned.get(slot));
  }

  private show(): void {
    const { padMode: pad, touchMode: touch } = this.shell;
    this.shell.showCommanders({
      kind: 'commanders',
      ...(this.founder && { founder: true }),
      ...(this.kept?.purchases && { purchases: this.kept.purchases }),
      online: !!this.out.account,
      username: this.username,
      slots: this.kept && Array.from({ length: SLOTS }, (_none, slot) => this.said(slot)),
      chosen: this.chosen,
      busy: this.busy,
      refused: this.refused,
      note: this.note,
      pad,
      touch,
    });
    this.figure();
  }

  /** Has the page shown the chosen commander as they are dressed, and ready the deck's music where they go there. */
  private figure(): void {
    if (this.cleared) this.out.score({ kind: 'fx', voice: 'deck.next', pan: 0 });
    const said = this.kept && this.said(this.chosen);
    const { profile } = this.shell;
    if (!said || !profile) return;
    // The run's own opening is not the chosen commander's, who may not have been met yet.
    this.out.pauseActor({ ...profile, look: said.look, intro: said.intro ?? MET });
  }
}
