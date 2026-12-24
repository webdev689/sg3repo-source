//! The soldiers who go down with the player, by the design's squad rules: up to three of the player's own roster, each
//! with a body, a gun and an order. Here is who they are, whom an enemy goes for, and what happens to one who is hurt.
//! `mind.rs` moves them, `arms.rs` fires for them, `fall.rs` is one of them going down and `aid.rs` picks them up.
//!
//! An enemy knows one soldier: `run.player`. While one is after a squadmate that squadmate stands in the player's place
//! (`stand_in`), so whatever finds, chases and strikes the player does the same to them, by the same rules.

use crate::Command;
use crate::armory::Loadout;
use crate::maths::{Random, hypot, max, min, mix};
use crate::parts::{Action, Enemy, Player, Status, Trace};
use crate::run::Run;
use crate::tables::Kind;
use alloc::boxed::Box;
use alloc::vec::Vec;
use rules::recovery::Recovery;

mod aid;
mod arms;
mod company;
mod fall;
mod mind;
mod state;

pub use company::{Commander, Manifest, Place, SEATS, Whom, Word};
pub use state::Kits;

use aid::Hand;
use company::{Company, Own};
pub(crate) use mind::LADEN;
use mind::Mind;

/// The most who go down beside the player.
pub const MOST: usize = 3;
/// The health a revived soldier stands up with, the seconds the enemy leaves them alone, and how many of those a
/// squadmate takes to get up.
const WAKES: f64 = 50.;
const FRESH: f64 = 2.5;
const RISES: f64 = 0.85;
/// How much nearer another soldier must be before an enemy leaves the one it is after.
const KEEPS: f64 = 0.7;
/// Within this turn of the player's look, and this near, an order is for one soldier alone, radians and metres.
const POINTED: f64 = 0.16;
const HEARS: f64 = 30.;
/// Seconds a line one of them says is shown.
const SAYS: f64 = 2.4;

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
    fn new(slot: u32, kit: Loadout, body: Player, patches: u32) -> Self {
        Self {
            slot,
            kit,
            body,
            fall: None,
            fresh: 0.,
            hurt: 0.,
            order: Order::Follow,
            errand: None,
            rounds: kit.arms().mag,
            patches,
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
    /// What several commanders on one mission have besides.
    company: Option<Company>,
    /// An army fights beside them, which sees to whoever is down: the mission goes on with none of them standing.
    backed: bool,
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

    #[cfg(test)]
    pub(crate) const fn left(&self) -> u32 {
        self.charges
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
        self.bring(&kits.mates);
    }

    /// Puts a gun of the soldier's own in the player's hands, in place of the one their file gives them.
    fn outfit(&mut self, kit: Loadout) {
        let gun = kit.foundry();
        (self.profile.starter, self.profile.armory, self.gun) = (Some(gun), Some(kit), Some(gun));
        self.issue_primary(gun);
    }

    /// Sends squadmates down beside the player, one with each of `kits`, with the revives the mission gives a squad.
    /// Nobody more than `MOST` goes, and none on a run with no mission. A player who goes alone is a squad of one.
    fn bring(&mut self, kits: &[Loadout]) {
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
                Mate::new(n as u32 + 1, kit, body, self.supplies.patches())
            })
            .collect();
        let charges = operation.revives() + self.supplies.revives();
        self.squad = Some(Box::new(Squad {
            mates,
            me: 0,
            down: None,
            fresh: 0.,
            out: false,
            owners: [0; MOST + 1],
            company: None,
            backed: false,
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
    pub(crate) fn soldiers(&self) -> [([f64; 2], bool); MOST + 1] {
        let mut all = [([f64::MAX; 2], false); MOST + 1];
        all[0] = ([self.player.x, self.player.z], !self.fallen() && !self.dead);
        if let Some(squad) = &self.squad {
            for (at, mate) in squad.mates.iter().enumerate() {
                all[at + 1] = (mate.at(), mate.up());
            }
        }
        all
    }

    /// Everyone of the squad on their feet and at no vehicle's gun: their pad and their eye.
    pub(crate) fn afoot(&self) -> Vec<(u32, [f64; 3])> {
        let eye = |body: &Player| [body.x, body.y, body.z];
        let me = (!self.fallen() && !self.dead && self.gunner.is_none())
            .then(|| (self.squad.as_ref().map_or(0, |squad| squad.me), eye(&self.player)));
        let mates = self
            .squad
            .iter()
            .flat_map(|squad| &squad.mates)
            .filter(|mate| mate.up() && mate.own.as_ref().is_none_or(|own| own.gunner.is_none()));
        me.into_iter().chain(mates.map(|mate| (mate.slot, eye(&mate.body)))).collect()
    }

    /// Whoever of the squad a hull is on goes where `aside` has them, down or not. The pads of those who were on their
    /// feet.
    pub(crate) fn push_squad(
        &mut self,
        car: &crate::vehicle::Vehicle,
        aside: impl Fn(f64, f64) -> Option<[f64; 2]>,
    ) -> Vec<u32> {
        let mut pushed = Vec::new();
        let up = !self.fallen();
        let me = self.squad.as_ref().map_or(0, |squad| squad.me);
        let mine = self.gunner.is_none().then_some((me, up, &mut self.player));
        let mates = self.squad.iter_mut().flat_map(|squad| &mut squad.mates);
        let mates = mates.filter(|mate| mate.own.as_ref().is_none_or(|own| own.gunner.is_none()));
        for (slot, up, body) in mine.into_iter().chain(mates.map(|mate| (mate.slot, mate.up(), &mut mate.body))) {
            // Whoever is on its roof is not in its way.
            let under = body.motion.height < car.y + car.frame.size()[1] - 0.5;
            if under
                && car.covers(body.x, body.z, 0.37)
                && let Some([x, z]) = aside(body.x, body.z)
            {
                (body.x, body.z) = (x, z);
                if up {
                    pushed.push(slot);
                }
            }
        }
        pushed
    }

    /// Whether a soldier on their feet is within `far` metres of a place.
    pub(crate) fn guarded(&self, x: f64, z: f64, far: f64) -> bool {
        self.soldiers().iter().any(|&(at, up)| up && apart(at, [x, z]) < far)
    }

    /// How many of the squad on their feet are.
    pub(crate) fn standing_within(&self, x: f64, z: f64, far: f64) -> u8 {
        self.soldiers().iter().map(|&(at, up)| u8::from(up && apart(at, [x, z]) < far)).sum()
    }

    /// Whether nobody stands or lies within `far` metres of a place that `gap` measures to.
    pub(crate) fn vacant(&self, far: f64, gap: impl Fn(f64, f64) -> f64) -> bool {
        self.soldiers().iter().all(|&([x, z], _)| x == f64::MAX || gap(x, z) > far)
    }

    /// The nearest soldier on their feet to a place, or the player where none is.
    pub(crate) fn nearest_soldier(&self, from: [f64; 2]) -> [f64; 2] {
        let mut nearest = (f64::INFINITY, [self.player.x, self.player.z]);
        for (at, up) in self.soldiers() {
            let far = apart(at, from);
            if up && far < nearest.0 {
                nearest = (far, at);
            }
        }
        nearest.1
    }

    /// Where whoever an enemy is after is.
    pub(crate) fn prey_at(&self, foe: &Enemy) -> [f64; 2] {
        let mate = self.squad.as_ref().and_then(|squad| squad.mate(foe.prey));
        mate.map_or([self.player.x, self.player.z], Mate::at)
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

    /// The way round to whoever of the squad an enemy is after, from near them.
    pub(crate) fn way_to_prey(&self, x: f64, z: f64) -> Option<(f64, f64)> {
        let pad = |squad: &Squad| self.double().map_or(squad.me, |at| squad.mates[at].slot);
        let [tx, tz] = self.land.as_ref()?.way_to(self.squad.as_deref().map_or(0, pad), [x, z])?;
        let span = max(0.001, apart([x, z], [tx, tz]));
        Some(((tx - x) / span, (tz - z) / span))
    }

    /// Where squadmates fired from this tick.
    fn mates_shots(&self) -> impl Iterator<Item = [f64; 2]> {
        let fired = |mate: &&Mate| mate.trace.is_some_and(|shot| shot.born >= self.t);
        self.squad.iter().flat_map(|squad| &squad.mates).filter(fired).map(Mate::at)
    }

    /// Which soldier an enemy goes for: the one it was after, unless another is a good deal nearer. It never turns in
    /// the middle of a strike, and lets the fallen lie.
    pub(crate) fn choose_prey(&self, foe: &mut Enemy) {
        let Some(squad) = &self.squad else { return };
        if foe.hp <= 0. || foe.kind == Kind::Nest {
            return;
        }
        let me = (squad.me, [self.player.x, self.player.z], squad.down.is_none(), squad.fresh);
        let mates = squad.mates.iter().map(|mate| (mate.slot, mate.at(), mate.up(), mate.fresh));
        let standing = core::iter::once(me).chain(mates).filter(|&(_, _, up, _)| up);
        let busy = foe.status == Status::Attack || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy);
        let mut best = (f64::INFINITY, squad.me);
        for (slot, at, _, fresh) in standing {
            if busy && slot == foe.prey {
                return;
            }
            let far = apart(at, [foe.x, foe.z]) * if slot == foe.prey { KEEPS } else { 1. };
            // Somebody just revived is the last anyone goes for.
            let far = if fresh > self.t { far + 1000. } else { far };
            if far < best.0 {
                best = (far, slot);
            }
        }
        foe.prey = best.1;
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
    pub(crate) fn harm_mate(&mut self, amount: f64) -> bool {
        let Some(at) = self.double() else { return false };
        let Some(squad) = &mut self.squad else { return false };
        let eased = if self.options.story { 0.45 } else { 1. };
        self.player.hp = max(0., self.player.hp - amount * eased);
        squad.mates[at].hurt = 1.;
        squad.hot = self.t + mind::ANGRY;
        let (x, z) = (self.player.x, self.player.z);
        self.enemy_sound("flesh", x, z);
        true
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
        let (me, patches) = ([self.player.x, self.player.z], self.supplies.patches());
        let mates = self.squad.iter_mut().flat_map(|squad| &mut squad.mates);
        for mate in mates.filter(|mate| mate.own.is_none() && apart(mate.at(), me) < HEARS) {
            mate.patches = patches;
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
