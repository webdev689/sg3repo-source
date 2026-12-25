//! The soldiers who go down with the player, by the design's squad rules: up to three of the player's own roster, each
//! with a body, a gun and an order. Here is who they are, and what happens to one who is hurt.
//! `mind.rs` moves them, `arms.rs` fires for them, `aid.rs` picks up whoever falls and `prey.rs` says whom an enemy
//! goes for.
//!
//! An enemy knows one soldier: `run.player`. While one is after a squadmate that squadmate stands in the player's place
//! (`stand_in`), so whatever finds, chases and strikes the player does the same to them, by the same rules.

use crate::armory::Loadout;
use crate::maths::{Random, hypot, max, min, mix};
use crate::parts::{Action, Player, Trace};
use crate::run::Run;
use crate::soldier::Soldier;
use crate::{Command, Event};
use alloc::boxed::Box;
use alloc::vec::Vec;
use rules::recovery::Recovery;

mod aid;
mod arms;
mod company;
mod mind;
mod prey;
mod state;
mod tally;

pub use company::{Commander, Manifest, Place, SEATS, Whom, Word};
pub use state::Kits;

use aid::Hand;
use company::{Company, Own};
pub(crate) use mind::LADEN;
use mind::Mind;
pub(crate) use tally::Cause;
use tally::Tally;

/// The most who go down beside the player.
pub const MOST: usize = 3;
/// The health a revived soldier stands up with, the seconds the enemy leaves them alone, and how many of those a
/// squadmate takes to get up.
const WAKES: f64 = 50.;
const FRESH: f64 = 2.5;
const RISES: f64 = 0.85;
/// Within this turn of the player's look, and this near, an order is for one soldier alone, radians and metres.
const POINTED: f64 = 0.16;
const HEARS: f64 = 30.;
/// Seconds a line one of them says is shown.
const SAYS: f64 = 2.4;
/// Every soldier's Medpatches to start with.
const PATCHES: u32 = 3;

/// What the player last told a squadmate.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Order {
    Follow,
    /// To stay at this place.
    Hold([f64; 2]),
    /// To come back before anything else.
    Regroup,
}

impl Order {
    const fn name(self) -> &'static str {
        match self {
            Self::Follow => "follow",
            Self::Hold(_) => "hold",
            Self::Regroup => "regroup",
        }
    }
}

/// A soldier the player does not control: a squadmate, or the one the player left behind in Last Stand.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Mate {
    /// The pad they went down by, 0 to 3. It says who they are for good.
    slot: u32,
    kit: Loadout,
    body: Player,
    /// Who they are, which goes wherever the body does.
    soldier: Soldier,
    /// Whether they lie on the ground, and what is being done about it.
    fall: Option<Recovery<u32>>,
    /// Until when the enemy leaves them alone.
    fresh: f64,
    hurt: f64,
    order: Order,
    /// Whom they go to help, by pad.
    errand: Option<u32>,
    rounds: u32,
    patches: u32,
    kills: u32,
    action: Action,
    act: f64,
    aim: f64,
    sprint: bool,
    trace: Option<Trace>,
    mind: Mind,
    /// They were in the circle when the way out went.
    out: bool,
    /// What another commander has besides, whose own soldier this is.
    own: Option<Box<Own>>,
}

impl Mate {
    fn new(slot: u32, kit: Loadout, soldier: Soldier, mut body: Player) -> Self {
        body.rest(soldier);
        Self {
            slot,
            kit,
            body,
            soldier,
            fall: None,
            fresh: 0.,
            hurt: 0.,
            order: Order::Follow,
            errand: None,
            rounds: kit.arms().mag,
            patches: PATCHES,
            kills: 0,
            action: Action::Idle,
            act: 0.,
            aim: 0.,
            sprint: false,
            trace: None,
            mind: Mind::new(slot),
            out: false,
            own: None,
        }
    }

    const fn up(&self) -> bool {
        self.fall.is_none()
    }

    const fn at(&self) -> [f64; 2] {
        [self.body.x, self.body.z]
    }

    /// Whoever had the soldier lets them go, or has them back: nothing they were about goes on.
    fn change_hands(&mut self) {
        (self.order, self.errand, self.trace) = (Order::Follow, None, None);
        (self.action, self.act, self.aim, self.sprint) = (Action::Idle, 0., 0., false);
        self.rounds = self.rounds.min(self.kit.arms().mag);
        self.mind = Mind::new(self.slot);
    }
}

/// What one of them says, for the page to put in words.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Line {
    slot: u32,
    what: &'static str,
    born: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Squad {
    /// Everyone but the soldier the player controls, whose pad is `me`.
    mates: Vec<Mate>,
    me: u32,
    /// The player's own soldier is on the ground.
    down: Option<Recovery<u32>>,
    fresh: f64,
    /// They were in the circle when the way out went.
    out: bool,
    /// Whose roster each is of, by pad: a commander's seat.
    owners: [usize; MOST + 1],
    /// The grade of Medpatch each commander's soldiers carry, by seat.
    grades: [u32; MOST + 1],
    /// What the mission did to each, by pad.
    tallies: [Tally; MOST + 1],
    /// What several commanders on one mission have besides.
    company: Option<Company>,
    /// Revives the squad has left, and how many the mission gave.
    charges: u32,
    given: u32,
    /// Who stands in the player's place, and whose shot is being worked out, by their place in `mates`.
    stand_in: Option<usize>,
    acting: Option<usize>,
    /// What each player's hands are about, and whether E must be let go before it does more, by pad.
    hands: [Option<Hand>; MOST + 1],
    spent: [bool; MOST + 1],
    said: Option<Line>,
    /// The way each last walked, radians, by pad, which those they lead keep about.
    heading: [f64; MOST + 1],
    /// Until when they shoot at whatever they see, not only at what comes at them.
    hot: f64,
    random: Random,
}

impl Squad {
    fn say(&mut self, t: f64, slot: u32, what: &'static str) {
        self.said = Some(Line { slot, what, born: t });
    }

    fn mate(&self, slot: u32) -> Option<&Mate> {
        self.mates.iter().find(|mate| mate.slot == slot)
    }

    /// No revive is left: whoever is down stays down.
    const fn last_stand(&self) -> bool {
        self.charges == 0
    }
}

fn apart([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}

impl Run {
    /// Sends the squad down with its guns, once the run is on the mission's ground.
    pub fn muster(&mut self, kits: &Kits) {
        if let Some(kit) = kits.me {
            self.outfit(kit);
        }
        if let Some(&soldier) = kits.soldiers.first() {
            self.embody(soldier);
        }
        self.line_up(&kits.mates, kits.soldiers.get(1..).unwrap_or_default());
    }

    /// Puts a gun of the soldier's own in the player's hands, in place of the one their file gives them.
    fn outfit(&mut self, kit: Loadout) {
        let gun = kit.foundry();
        (self.profile.starter, self.profile.armory, self.gun) = (Some(gun), Some(kit), Some(gun));
        self.issue_primary(gun);
    }

    /// The player goes down as this soldier, unhurt and rested.
    fn embody(&mut self, soldier: Soldier) {
        self.soldier = soldier;
        self.player.rest(soldier);
    }

    /// Sends squadmates down beside the player, one with each of `kits`, with the revives the mission gives a squad.
    /// Nobody more than `MOST` goes, and none on a run with no mission. A player who goes alone is a squad of one.
    fn line_up(&mut self, kits: &[Loadout], soldiers: &[Soldier]) {
        let (Some(land), Some(operation)) = (&self.land, &self.operation) else { return };
        let me = self.player;
        let mates: Vec<_> = kits
            .iter()
            .take(MOST)
            .enumerate()
            .map(|(n, &kit)| {
                let [x, z] = mind::beside(land, [me.x, me.z], me.yaw, n).unwrap_or([me.x, me.z]);
                let mut body = Player { x, z, ..me };
                body.motion.height = land.height(x, z);
                body.y = 1.61 + body.motion.height;
                Mate::new(n as u32 + 1, kit, soldiers.get(n).copied().unwrap_or_default(), body)
            })
            .collect();
        let charges = operation.revives();
        self.squad = Some(Box::new(Squad {
            mates,
            me: 0,
            down: None,
            fresh: 0.,
            out: false,
            owners: [0; MOST + 1],
            grades: [self.profile.supplies.patch; MOST + 1],
            tallies: [Tally::default(); MOST + 1],
            company: None,
            charges,
            given: charges,
            stand_in: None,
            acting: None,
            hands: [None; MOST + 1],
            spent: [false; MOST + 1],
            said: None,
            heading: [me.yaw; MOST + 1],
            hot: 0.,
            random: Random { state: self.random.state ^ 0x51ed_270b },
        }));
    }

    /// Lends the squad the run it is in.
    fn with_squad<T>(&mut self, act: impl FnOnce(&mut Squad, &mut Self) -> T) -> Option<T> {
        let mut squad = self.squad.take()?;
        let done = act(&mut squad, self);
        self.squad = Some(squad);
        Some(done)
    }

    /// The player's own soldier is on the ground, and others still stand.
    pub(crate) fn fallen(&self) -> bool {
        self.squad.as_ref().is_some_and(|squad| squad.down.is_some())
    }

    /// Everyone on the mission, down or not: where they are and whether they stand. Whoever is not there is far off.
    fn soldiers(&self) -> [([f64; 2], bool); MOST + 1] {
        let mut all = [([f64::MAX; 2], false); MOST + 1];
        all[0] = ([self.player.x, self.player.z], !self.fallen() && !self.dead);
        if let Some(squad) = &self.squad {
            for (at, mate) in squad.mates.iter().enumerate() {
                all[at + 1] = (mate.at(), mate.up());
            }
        }
        all
    }

    /// Everyone on the mission but the player: where they are and whether they stand.
    pub(crate) fn squadmates(&self) -> impl Iterator<Item = ([f64; 2], bool)> {
        self.squad.iter().flat_map(|squad| &squad.mates).map(|mate| (mate.at(), mate.up()))
    }

    /// Whether a soldier on their feet is within `far` metres of a place.
    pub(crate) fn guarded(&self, x: f64, z: f64, far: f64) -> bool {
        self.soldiers().iter().any(|&(at, up)| up && apart(at, [x, z]) < far)
    }

    /// Whether nobody stands or lies within `far` metres of a place that `gap` measures to.
    pub(crate) fn vacant(&self, far: f64, gap: impl Fn(f64, f64) -> f64) -> bool {
        self.soldiers().iter().all(|&([x, z], _)| x == f64::MAX || gap(x, z) > far)
    }

    /// The nearest soldier on their feet to a place, or the player where none is.
    pub(crate) fn nearest_soldier(&self, from: [f64; 2]) -> [f64; 2] {
        let nearest = self.soldier_by(from);
        [nearest.x, nearest.z]
    }
    pub(crate) fn soldier_by(&self, from: [f64; 2]) -> Player {
        let far = |body: &Player| apart([body.x, body.z], from);
        let mates = self.squad.iter().flat_map(|squad| &squad.mates).filter(|mate| mate.up()).map(|mate| mate.body);
        let me = (!self.fallen() && !self.dead).then_some(self.player);
        let nearest = me.into_iter().chain(mates).min_by(|one, other| far(one).total_cmp(&far(other)));
        nearest.unwrap_or(self.player)
    }

    /// Who is in the circle as the way out goes, on their feet or not: whether any of them stands, without whom nobody
    /// gets out.
    pub(crate) fn board(&mut self, x: f64, z: f64, circle: f64) -> bool {
        let me = self.near(x, z) <= circle;
        let Some(squad) = &mut self.squad else { return me };
        let any = me && squad.down.is_none()
            || squad.mates.iter().any(|mate| mate.up() && apart(mate.at(), [x, z]) <= circle);
        squad.out = any && me;
        for mate in &mut squad.mates {
            mate.out = any && apart(mate.at(), [x, z]) <= circle;
        }
        any
    }

    /// Keeps up the ways to the squad, one of them a tick, for whatever is after them and for each other.
    pub(crate) fn chart(&mut self) {
        let Some(land) = &mut self.land else { return };
        let me = (self.squad.as_ref().map_or(0, |squad| squad.me), [self.player.x, self.player.z]);
        let mates = self.squad.iter().flat_map(|squad| &squad.mates).map(|mate| (mate.slot, mate.at()));
        // The first that is out of date, and no more.
        let _ = core::iter::once(me).chain(mates).any(|(pad, at)| land.chart(pad, at));
    }

    /// The next point of the way round to whoever of the squad an enemy is after, from near them.
    pub(crate) fn way_by(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        let pad = |squad: &Squad| self.double().map_or(squad.me, |at| squad.mates[at].slot);
        self.land.as_ref()?.way_to(self.squad.as_deref().map_or(0, pad), [x, z])
    }

    /// Where squadmates fired from this tick.
    fn mates_shots(&self) -> impl Iterator<Item = [f64; 2]> {
        let fired = |mate: &&Mate| mate.trace.is_some_and(|shot| shot.born >= self.t);
        self.squad.iter().flat_map(|squad| &squad.mates).filter(fired).map(Mate::at)
    }

    /// Puts whoever has this pad in the player's place, until `stand_back`. The player stands in their own.
    pub(crate) fn stand_in(&mut self, slot: u32) {
        let Some(squad) = &mut self.squad else { return };
        let Some(at) = squad.mates.iter().position(|mate| mate.slot == slot && mate.up()) else { return };
        squad.stand_in = Some(at);
        if !self.trade_in(at)
            && let Some(squad) = &mut self.squad
        {
            core::mem::swap(&mut self.player, &mut squad.mates[at].body);
            core::mem::swap(&mut self.soldier, &mut squad.mates[at].soldier);
        }
    }

    /// Everyone back in their own place. A squadmate hurt to nothing meanwhile goes down.
    pub(crate) fn stand_back(&mut self) {
        let Some(squad) = &mut self.squad else { return };
        let Some(at) = squad.stand_in.take() else { return };
        if squad.mates[at].own.is_some() {
            return self.trade_back(at);
        }
        core::mem::swap(&mut self.player, &mut squad.mates[at].body);
        core::mem::swap(&mut self.soldier, &mut squad.mates[at].soldier);
        if squad.mates[at].body.hp <= 0. {
            self.drop_mate(at);
        }
    }

    /// The squadmate who stands in the player's place, unless it is a commander, who is the player meanwhile.
    fn double(&self) -> Option<usize> {
        let squad = self.squad.as_ref()?;
        squad.stand_in.filter(|&at| squad.mates[at].own.is_none())
    }

    /// Where the player hears from, whoever stands in their place.
    pub(crate) fn listener(&self) -> &Player {
        let own = self.squad.as_ref().and_then(|squad| Some(&squad.mates[self.double()?].body));
        own.unwrap_or(&self.player)
    }

    /// Hurts the squadmate who stands in the player's place. False where it is the player who is there.
    pub(crate) fn harm_mate(&mut self, cause: Cause, amount: f64) -> bool {
        let Some(at) = self.double() else { return false };
        let eased = if self.options.story { 0.45 } else { 1. };
        let before = self.player.hp;
        self.player.hp = max(0., before - amount * eased);
        self.count_harm(Some(at), before - self.player.hp, cause);
        let Some(squad) = &mut self.squad else { return false };
        squad.mates[at].hurt = 1.;
        squad.hot = self.t + mind::ANGRY;
        let (x, z) = (self.player.x, self.player.z);
        self.enemy_sound("flesh", x, z);
        true
    }

    /// A squadmate goes down where they stand, and lets go of whoever they were helping.
    fn drop_mate(&mut self, at: usize) {
        let t = self.t;
        let Some(squad) = &mut self.squad else { return };
        let mate = &mut squad.mates[at];
        mate.fall = Some(Recovery::down());
        (mate.errand, mate.action, mate.act, mate.aim) = (None, Action::Idle, 0., 0.);
        (mate.body.vx, mate.body.vz, mate.sprint) = (0., 0., false);
        let (slot, x, z) = (mate.slot, mate.body.x, mate.body.z);
        squad.say(t, slot, "down");
        self.count_fall(slot);
        self.enemy_sound("down", x, z);
        if self.soldiers().iter().all(|(_, up)| !up) {
            self.wipe();
        }
    }

    /// The player's soldier is hurt to nothing: they go down, and with nobody left on their feet the mission is over.
    pub(crate) fn drop_player(&mut self) {
        self.blade = crate::blade::Blade::default();
        let t = self.t;
        match self.squad.as_mut().filter(|squad| squad.mates.iter().any(Mate::up)) {
            Some(squad) => {
                squad.down = Some(Recovery::down());
                squad.say(t, squad.me, "down");
                self.cancel_burst();
                self.patch = None;
                self.service.owed = false;
                self.pose(Action::Idle);
                (self.player.vx, self.player.vz, self.sprint, self.aim) = (0., 0., false, 0.);
                self.lay_down();
            }
            None => self.wipe(),
        }
        if let Some(slot) = self.squad.as_ref().map(|squad| squad.me) {
            self.count_fall(slot);
        }
    }

    fn wipe(&mut self) {
        self.dead = true;
        self.events.push(Event::Defeat);
    }

    /// Whether what is happening is a squadmate's doing, for whatever is counted or shown as the player's.
    pub(crate) fn mates_doing(&self) -> bool {
        self.squad.as_ref().is_some_and(|squad| squad.acting.is_some())
    }

    /// The pad of whoever is doing what is happening, for the enemy to turn on.
    pub(crate) fn doer(&self) -> u32 {
        let doer = |squad: &Squad| squad.acting.map_or(squad.me, |at| squad.mates[at].slot);
        self.squad.as_ref().map_or(0, |squad| doer(squad))
    }

    /// A kill goes to the squadmate who made it. False where it is the player's.
    pub(crate) fn credit_mate(&mut self) -> bool {
        let Some(squad) = &mut self.squad else { return false };
        let Some(at) = squad.acting else { return false };
        squad.mates[at].kills += 1;
        true
    }

    /// Fills the Medpatches of everyone near enough to be handed some.
    pub(crate) fn share_patches(&mut self) {
        let me = [self.player.x, self.player.z];
        let mates = self.squad.iter_mut().flat_map(|squad| &mut squad.mates);
        for mate in mates.filter(|mate| mate.own.is_none() && apart(mate.at(), me) < HEARS) {
            mate.patches = PATCHES;
        }
    }

    /// The one squadmate the player looks straight at, whom an order is then for alone.
    fn pointed(&self) -> Option<u32> {
        let me = &self.player;
        let off = |mate: &Mate| {
            let bearing = libm::atan2(mate.body.x - me.x, me.z - mate.body.z);
            crate::maths::angle(bearing - me.yaw).abs()
        };
        let squad = self.squad.as_ref()?;
        let near = |mate: &&Mate| {
            mate.up() && squad.obeys(self.seat, mate) && apart(mate.at(), [me.x, me.z]) < HEARS && off(mate) < POINTED
        };
        squad.mates.iter().filter(near).min_by(|a, b| off(a).total_cmp(&off(b))).map(|mate| mate.slot)
    }

    /// One of the four orders, to whoever the player looks at or else to all of them. True where it was one.
    pub(crate) fn squad_command(&mut self, command: Command) -> bool {
        let orders = [Command::Follow, Command::HoldPosition, Command::Regroup, Command::Revive];
        if !orders.contains(&command) {
            return false;
        }
        let pointed = self.pointed();
        self.with_squad(|squad, run| {
            if squad.down.is_some() {
                return;
            }
            if command == Command::Revive {
                return squad.send_help(run, pointed);
            }
            let t = run.t;
            let mut first = None;
            for at in 0..squad.mates.len() {
                if !squad.mates[at].up() || !squad.obeys(run.seat, &squad.mates[at]) {
                    continue;
                }
                let mate = &mut squad.mates[at];
                if pointed.is_some_and(|slot| slot != mate.slot) {
                    continue;
                }
                mate.order = match command {
                    Command::HoldPosition => Order::Hold(mate.at()),
                    Command::Regroup => Order::Regroup,
                    _ => Order::Follow,
                };
                // Another order calls them off whoever they were going to.
                mate.errand = None;
                mate.mind.forget();
                first.get_or_insert((mate.slot, mate.order.name()));
            }
            if let Some((slot, what)) = first {
                squad.say(t, slot, what);
                run.sound("comm");
            }
        });
        true
    }

    /// A tick of the squad: everyone thinks, moves and fires, then those on the ground are seen to.
    pub(crate) fn tick_squad(&mut self, held: bool, dt: f64) {
        self.lead_squad(held, dt);
        self.tend_squad();
    }

    /// Those on the ground are seen to, by whoever's hands are on them.
    pub(crate) fn tend_squad(&mut self) {
        self.with_squad(Squad::tend);
    }

    /// The tick of those the player leads, and what the player's own hands are about.
    pub(crate) fn lead_squad(&mut self, held: bool, dt: f64) {
        let began = self.with_squad(|squad, run| {
            let me = &run.player;
            if hypot(&[me.vx, me.vz]) > 0.6 {
                squad.heading[squad.me as usize] = libm::atan2(me.vx, -me.vz);
            }
            squad.said = squad.said.filter(|line| run.t - line.born < SAYS);
            squad.alert(run);
            squad.muster(run);
            squad.mates.len()
        });
        for at in 0..began.unwrap_or(0) {
            let shot = self.with_squad(|squad, run| {
                if !squad.leads(run.seat, &squad.mates[at]) {
                    return None;
                }
                let mate = &mut squad.mates[at];
                mate.hurt = max(0., mate.hurt - dt * 1.54);
                mate.act += dt;
                mate.body.lag = mix(mate.body.lag, mate.body.hp, min(1., dt * 3.));
                if mate.up() { squad.think(run, at, dt) } else { None }
            });
            // The squad is back in the run, so that what the round does is known for whose it is.
            if let Some(shot) = shot.flatten() {
                self.mate_shot(at, shot);
            }
        }
        self.with_squad(|squad, run| squad.lay_hands(run, held));
    }
}
