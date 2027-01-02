//! A Company on one mission: up to four commanders in one run, each with a soldier of their own.
//!
//! A run plays one player, `Run::player` and all that goes with them. Every other commander's soldier is one of the
//! squad's `Mate`s, who carries what is theirs besides (`Own`). `Run::trade` puts one commander in another's place, so
//! each in turn is the player, and every rule for a soldier alone is theirs as well. What nobody owns, the enemy, the
//! mission and the ground, goes once a tick. The room and every page step the same run with the same inputs, so all of
//! it comes out alike wherever it runs, whoever the page's own player is.

use super::state::soldiers;
use super::{MOST, Mate, Squad, apart};
use crate::armory::Loadout;
use crate::events::{Act, Input, options, whole};
use crate::json::{Value, parse};
use crate::land::Land;
use crate::maths::{Random, max};
use crate::operation::Operation;
use crate::parts::{Options, Player};
use crate::profile::{Profile, normalize};
use crate::run::Run;
use crate::soldier::Soldier;
use crate::tick::DT;
use crate::worlds::Worlds;
use alloc::boxed::Box;
use alloc::vec::Vec;
use core::mem::swap;

mod places;
mod turns;

pub use places::{Place, Whom};
pub use turns::Word;

/// The most commanders on a mission, each at a seat of their own from 0.
pub const SEATS: usize = MOST + 1;

macro_rules! own {
    ($($field:ident: $kind:ty),+ $(,)?) => {
        /// What of a run is one commander's alone, but for their soldier's body.
        #[derive(Clone, Debug, PartialEq)]
        pub(crate) struct Own { $(pub(crate) $field: $kind),+ }

        impl Own {
            fn of(run: Run) -> Self {
                let Run { $($field),+, .. } = run;
                Self { $($field),+ }
            }

            fn trade(&mut self, run: &mut Run) {
                $(swap(&mut self.$field, &mut run.$field);)+
            }
        }
    };
}

own! {
    seat: usize,
    gunner: Option<crate::vehicle::gunner::Gunner>,
    hatch: crate::operation::Hands<crate::vehicle::seats::Door>,
    service: crate::soldier::Service,
    profile: Profile,
    options: Options,
    act: f64,
    action: crate::parts::Action,
    ammo: Vec<(crate::tables::Gun, u32)>,
    heavy: crate::ordnance::heavy::Heavy,
    gun: Option<crate::tables::Gun>,
    firearm: crate::armory::Firearm,
    other: Option<crate::armory::Other>,
    blade: crate::blade::Blade,
    wells: crate::foes::well::Wells,
    note: Option<crate::parts::Note>,
    shake: f64,
    hit: f64,
    hurt: f64,
    hit_kind: crate::parts::HitKind,
    from: Option<f64>,
    incoming: Vec<crate::run::Injury>,
    trace: Option<crate::parts::Trace>,
    sprint: bool,
    ordnance: crate::parts::Ordnance,
    support: crate::support::Support,
    brunt: crate::ordnance::body::Brunt,
    thrown: Option<crate::parts::Thrown>,
    aim: f64,
    recoil: f64,
    walk: f64,
    step_timer: f64,
    kills: u32,
    unconfirmed_kills: u32,
    loot: crate::loot::Field,
    repair: f64,
    amount: Option<f64>,
    patch: Option<crate::utilities::PatchUse>,
    patched: f64,
    drone: Option<crate::utilities::Drone>,
    tool: Option<crate::repairs::Carried>,
    wind: crate::second_wind::SecondWind,
    chain: u32,
    last_kill: f64,
    frag: Option<crate::parts::Frag>,
    frags: u32,
    random: Random,
    scatter: Random,
}

impl Own {
    /// The ordnance weapon in their hands.
    pub(crate) fn ordnance_weapon(&self) -> Option<crate::tables::Gun> {
        self.gun.filter(|gun| gun.ordnance())
    }
}

/// A commander as they go down: their file, their settings, and the gun of the soldier they chose, unless it is the
/// one in the file.
#[derive(Clone, Debug, PartialEq)]
pub struct Commander {
    pub profile: Profile,
    pub options: Options,
    pub kit: Option<Loadout>,
}

/// Everyone who goes down: the commanders by seat, and then the squadmates, each with whose roster they are of.
#[derive(Clone, Debug, PartialEq)]
pub struct Manifest {
    pub commanders: Vec<Commander>,
    pub mates: Vec<(usize, Loadout)>,
    /// Who each of them is, in the same order. One it does not name is nobody in particular.
    pub soldiers: Vec<Soldier>,
    pub worlds: Worlds,
    pub cargo: Option<Value>,
}

impl Manifest {
    /// Who `{"commanders":[{"saved":…,"options":{…},"kit":…}],"mates":[{"owner":0,"kit":{…}}]}` names, a file and a
    /// gun as an account keeps them, with what their planets send as `"perks"`, or nothing for anything else and for
    /// more than a mission takes.
    #[must_use]
    pub fn read(bytes: &[u8]) -> Option<Self> {
        let said = parse(core::str::from_utf8(bytes).ok()?)?;
        let (Some(Value::Array(commanders)), Some(Value::Array(mates))) = (said.get("commanders"), said.get("mates"))
        else {
            return None;
        };
        let commander = |raw: &Value| {
            let kit = match raw.get("kit") {
                None | Some(Value::Null) => None,
                Some(kit) => Some(Loadout::parse(kit)?),
            };
            Some(Commander { profile: normalize(raw.get("saved")?)?, options: options(raw.get("options")?)?, kit })
        };
        let mate =
            |raw: &Value| Some((whole(raw.get("owner"), SEATS as u32 - 1)? as usize, Loadout::parse(raw.get("kit")?)?));
        let read = Self {
            commanders: commanders.iter().map(commander).collect::<Option<_>>()?,
            mates: mates.iter().map(mate).collect::<Option<_>>()?,
            soldiers: soldiers(&said)?,
            worlds: Worlds::read(said.get("perks"))?,
            cargo: said.get("cargo").cloned(),
        };
        read.stands().then_some(read)
    }

    /// Whether a mission takes them: one commander at least, four soldiers at most, each squadmate somebody's.
    fn stands(&self) -> bool {
        let seats = self.commanders.len();
        seats > 0 && seats + self.mates.len() <= SEATS && self.mates.iter().all(|&(owner, _)| owner < seats)
    }
}

/// How long a soldier's own commander has to choose them in Last Stand before another may, seconds.
const CHOOSES: f64 = 4.;

/// What a Company has besides a squad: who sits where, whose turn it is, and what is kept until a tick's end.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Company {
    /// How many commanders went down.
    seats: usize,
    /// Last Stand cannot give a borrowed seat a player's personal soldier.
    reserve_from: usize,
    /// Those whose page is gone for now. Their soldier goes on as a squadmate.
    away: [bool; SEATS],
    /// Whose turn it is, or nobody's.
    turn: Option<usize>,
    words: Vec<Word>,
    /// What each did in their turn that carries, from where and how far.
    noises: Vec<([f64; 3], f64)>,
    /// When a commander last stood.
    stood: f64,
    /// Enemies killed this tick, by id, for every commander's own reward.
    bodies: Vec<u32>,
    /// The seat of the page whose guess this run is, of what the room has yet to say.
    guess: Option<usize>,
}

impl Squad {
    /// Whether a commander's page is gone for now.
    pub(crate) fn is_away(&self, seat: usize) -> bool {
        self.company.as_ref().is_some_and(|company| company.away[seat])
    }

    /// Whose turn steps this soldier's AI and offers automatic aid. A spare pad or an absent
    /// commander needs a turn even when the player taking it has no authority to issue orders.
    pub(super) fn leads(&self, seat: usize, mate: &Mate) -> bool {
        if self.played(mate) {
            return false;
        }
        let owner = self.owners[mate.slot as usize];
        let first = (0..SEATS).find(|&seat| !self.is_away(seat));
        owner == seat || self.is_away(owner) && first == Some(seat)
    }

    /// Whether another commander plays this soldier now.
    pub(super) fn played(&self, mate: &Mate) -> bool {
        mate.own.as_ref().is_some_and(|own| !self.is_away(own.seat))
    }

    /// Whether this soldier takes a commander's orders: one of the commander's own roster whom nobody plays. Those of
    /// one who is away act for themselves.
    pub(super) fn obeys(&self, seat: usize, mate: &Mate) -> bool {
        mate.recruit() && self.owners[mate.slot as usize] == seat
    }

    /// How long until a commander may go on as this soldier in Last Stand: at once as one of their own roster, and as
    /// another's once that one, if they are there, has had the time to choose. Nothing where they never can.
    pub(super) fn held_for(&self, seat: usize, slot: u32, t: f64) -> Option<f64> {
        let mate = self.mate(slot).filter(|mate| mate.up() && !self.played(mate))?;
        if mate.soldier.role.is_none() && self.company.as_ref().is_some_and(|company| seat >= company.reserve_from) {
            return None;
        }
        let owner = self.owners[slot as usize];
        let company = self.company.as_ref().filter(|_| owner != seat && !self.is_away(owner));
        Some(company.map_or(0., |company| max(0., CHOOSES - (t - company.stood))))
    }

    /// What is theirs alone of every commander but the player.
    pub(crate) fn commanders(&self) -> impl Iterator<Item = &Own> {
        self.mates.iter().filter_map(|mate| mate.own.as_deref())
    }

    pub(crate) fn commanders_mut(&mut self) -> impl Iterator<Item = &mut Own> {
        self.mates.iter_mut().filter_map(|mate| mate.own.as_deref_mut())
    }
}

impl Run {
    /// A Company's run, on its ground from the start, or nothing where the mission does not take them.
    #[must_use]
    pub fn company(land: Land, operation: Operation, manifest: &Manifest, seed: u32) -> Option<Self> {
        let (first, others) = manifest.commanders.split_first().filter(|_| manifest.stands())?;
        let mut run = Self::new(Profile::new_file(), Some(first.profile.clone()), first.options, seed);
        run.worlds = manifest.worlds;
        run.deploy(land, operation);
        if let Some(raw) = &manifest.cargo {
            let mut owners: Vec<_> =
                (0..manifest.commanders.len()).chain(manifest.mates.iter().map(|mate| mate.0)).collect();
            let finds = run.operation.as_mut()?.finds_mut();
            finds.pilots(raw, &manifest.soldiers, &mut owners, manifest.commanders.len())?;
            finds.load(raw, &owners)?;
        }
        let mut kits = Vec::new();
        let mut owns = Vec::new();
        for (at, commander) in others.iter().enumerate() {
            let seat = at + 1;
            // Their own two generators, so that nobody's shots depend on another's.
            let seed = seed.wrapping_add(0x9e37_79b9_u32.wrapping_mul(seat as u32));
            let mut theirs = Self::new(Profile::new_file(), Some(commander.profile.clone()), commander.options, seed);
            theirs.worlds = manifest.worlds;
            theirs.start_operation();
            theirs.support.calls.attach(run.operation.as_deref()?);
            theirs.equip();
            theirs.embody(manifest.soldiers.get(seat), commander.kit);
            theirs.seat = seat;
            kits.push(theirs.kit()?);
            owns.push(Own::of(theirs));
        }
        kits.extend(manifest.mates.iter().map(|&(_, kit)| kit));
        run.embody(manifest.soldiers.first(), first.kit);
        run.line_up(&kits, manifest.soldiers.get(1..).unwrap_or_default());
        let squad = run.squad.as_mut()?;
        for (at, own) in owns.into_iter().enumerate() {
            squad.owners[at + 1] = own.seat;
            squad.mates[at].own = Some(Box::new(own));
        }
        for (at, &(owner, _)) in manifest.mates.iter().enumerate() {
            squad.owners[manifest.commanders.len() + at] = owner;
        }
        for (seat, commander) in manifest.commanders.iter().enumerate() {
            squad.grades[seat] = commander.profile.supplies.patch;
        }
        squad.company = Some(Company {
            seats: manifest.commanders.len(),
            reserve_from: manifest.soldiers.iter().position(|one| one.role.is_some()).unwrap_or(SEATS),
            away: [false; SEATS],
            turn: None,
            words: Vec::new(),
            noises: Vec::new(),
            stood: 0.,
            bodies: Vec::new(),
            guess: None,
        });
        Some(run)
    }

    /// Makes this run a page's guess of what the room has yet to say, where the shots of anyone else harm nothing: they
    /// may never be fired.
    pub fn guess_for(&mut self, seat: usize) {
        if let Some(company) = self.squad.as_mut().and_then(|squad| squad.company.as_mut()) {
            company.guess = Some(seat);
        }
    }

    /// Whether what the player does now is only a guess of what another commander does.
    pub(crate) fn guessed(&self) -> bool {
        let company = self.squad.as_ref().and_then(|squad| squad.company.as_ref());
        company.is_some_and(|company| company.guess.is_some_and(|seat| company.turn.is_some_and(|turn| turn != seat)))
    }

    /// The gun of the player's own soldier, for the others to see and for them to go on with as a squadmate.
    pub(crate) fn kit(&self) -> Option<Loadout> {
        self.profile.armory.or_else(|| Loadout::new(self.profile.starter?, 0, 0))
    }

    /// The pad of a commander's own soldier, or of the AI commander whose hands are that seat's.
    pub(crate) fn pad(&self, seat: usize) -> Option<u32> {
        let squad = self.squad.as_ref()?;
        let theirs = squad.mates.iter().find(|mate| seat != self.seat && squad.hands_of(mate) == Some(seat));
        let at = || self.seated(seat).map(|at| squad.mates[at].slot);
        Some(theirs.map(|mate| mate.slot).or_else(at).unwrap_or(squad.me))
    }

    /// What was done since the last tick that carries, from where and how far.
    pub(crate) fn noises(&mut self) -> Vec<([f64; 3], f64)> {
        use crate::sortie::bands::{SHOT, noise};
        let company = self.squad.as_mut().and_then(|squad| squad.company.as_mut());
        let Some(mut noises) = company.map(|company| core::mem::take(&mut company.noises)) else {
            // One player's squad makes one noise a tick, theirs before a squadmate's.
            let mut noises = core::mem::take(&mut self.works.noises);
            noises.extend(noise(self).or_else(|| Some((self.mates_shots().next()?, SHOT))));
            return noises;
        };
        noises.extend(self.mates_shots().map(|from| (from, SHOT)));
        noises.append(&mut self.works.noises);
        noises
    }

    /// An enemy is dead, and every commander has a reward of their own from it.
    pub(crate) fn reward(&mut self, index: usize) {
        let id = self.host[index].id;
        match self.squad.as_mut().and_then(|squad| squad.company.as_mut()) {
            Some(company) => company.bodies.push(id),
            None => self.drop_loot(index),
        }
    }

    /// How many commanders went down, one of them the player.
    pub(crate) fn seats(&self) -> usize {
        self.squad.as_ref().and_then(|squad| squad.company.as_ref()).map_or(1, |company| company.seats)
    }

    /// The other commanders in the vehicle the player is in.
    pub(crate) fn crew(&self) -> impl Iterator<Item = &Own> {
        let (car, others) = (self.rides_in(), self.squad.iter().flat_map(|squad| squad.commanders()));
        others.filter(move |own| own.gunner.is_some_and(|gunner| car == Some(gunner.car)))
    }

    /// How far the nearest commander's own soldier is from a place.
    pub(crate) fn nearest(&self, x: f64, z: f64) -> f64 {
        let squad = self.squad.iter().flat_map(|squad| &squad.mates).filter(|mate| mate.own.is_some());
        squad.fold(self.near(x, z), |far, mate| crate::maths::min(far, apart(mate.at(), [x, z])))
    }

    /// The commanders' own soldiers who are on their feet, by seat, the player's first.
    fn upright(&self) -> impl Iterator<Item = (usize, &Player)> {
        let mates = self.squad.iter().flat_map(|squad| &squad.mates).filter(|mate| mate.up());
        let mates = mates.filter_map(|mate| Some((mate.own.as_ref()?.seat, &mate.body)));
        (!self.fallen()).then_some((self.seat, &self.player)).into_iter().chain(mates)
    }

    pub(crate) fn standing(&self) -> Vec<(usize, Player)> {
        self.upright().map(|(seat, body)| (seat, *body)).collect()
    }

    /// Only attending commanders can request a patrol. Use seat order even when the
    /// first player changes. Everyone on the ground still vetoes visible placements.
    pub(crate) fn field_party(&self) -> [Option<[f64; 2]>; SEATS] {
        let mut party = [None; SEATS];
        for (seat, body) in self.upright() {
            if !self.squad.as_ref().is_some_and(|squad| squad.is_away(seat)) {
                party[seat] = Some([body.x, body.z]);
            }
        }
        party
    }

    /// The eye of a commander's own soldier, any of those on their feet, as `draw` has it.
    pub(crate) fn any_commander(&self, draw: impl FnOnce() -> f64) -> [f64; 3] {
        let standing: Vec<_> = self.standing().into_iter().map(|(_, body)| [body.x, body.y, body.z]).collect();
        match standing.len() {
            0 => [self.player.x, self.player.y, self.player.z],
            1 => standing[0],
            count => standing[((draw() * count as f64) as usize).min(count - 1)],
        }
    }

    /// One tick of a Company: what each commander does, by seat, and nothing from one whose page is gone. The run is
    /// left played from the place of the first who is there.
    pub fn tick_company(&mut self, inputs: [Option<&Input>; SEATS]) {
        if self.paused || self.dead {
            return;
        }
        self.attend(inputs.map(|input| input.is_some()));
        self.release_switches(inputs);
        let prev = self.age;
        self.works.noises.clear();
        self.t += DT;
        self.age += DT;
        self.end_shocks();
        let seats = self.seats();
        for (seat, input) in inputs.into_iter().enumerate().take(seats) {
            if let Some(input) = input {
                self.as_commander(seat, |run| run.play(input, prev));
            } else {
                // A disconnected soldier's AI tally is the one restored on return. Include
                // kills from flights and ordnance still resolving in the commander's turn.
                let kills = self.as_commander(seat, |run| {
                    let before = run.kills;
                    run.coast(prev);
                    run.kills - before
                });
                if kills > 0
                    && let Some(at) = self.seated(seat)
                    && let Some(squad) = &mut self.squad
                {
                    squad.mates[at].kills += kills;
                }
            }
        }
        if !self.dead {
            self.advance_works(DT);
        }
        for (seat, input) in inputs.into_iter().enumerate().take(seats) {
            if let Some(input) = input.filter(|_| !self.dead) {
                self.as_commander(seat, |run| run.lead_squad(input.held.interact, DT));
            }
        }
        if !self.dead {
            self.tend_squad();
            // What befalls the one the run is played from is said to them. Whoever else it is stands in their place.
            self.as_commander(self.seat, |run| run.pursue(DT));
        }
        let bodies = self.squad.as_mut().and_then(|squad| squad.company.as_mut());
        let bodies = bodies.map(|company| core::mem::take(&mut company.bodies)).unwrap_or_default();
        for seat in 0..if self.dead { 0 } else { seats } {
            self.as_commander(seat, |run| {
                for &id in &bodies {
                    if let Some(index) = run.host.iter().position(|foe| foe.id == id) {
                        run.drop_loot(index);
                    }
                }
                run.recover(DT);
            });
        }
        if !self.dead {
            self.tick_operation(DT);
        }
        self.speak();
        let t = self.t;
        if let Some(squad) = &mut self.squad
            && (squad.down.is_none() || squad.mates.iter().any(|mate| mate.up() && squad.played(mate)))
            && let Some(company) = &mut squad.company
        {
            company.stood = t;
        }
    }

    /// A commander's own turn: what they ask, where they look and what their soldier does of it.
    fn play(&mut self, input: &Input, prev: f64) {
        if self.dead {
            return;
        }
        for act in &input.acts {
            // Nothing else can be asked of a mission others are on: nobody stops it, leaves it or begins it again.
            if matches!(act, Act::Command(_) | Act::Call { .. } | Act::Cargo(_) | Act::Take { .. } | Act::Options(_)) {
                self.act(act);
            }
        }
        self.look_to(input.look);
        self.act += DT * self.quickness();
        self.wear_off();
        let held = &self.burdened(&input.held);
        self.motion(DT, held);
        if self.dead {
            return;
        }
        self.work_operation(held.interact, DT);
        self.mend(held);
        self.hold_beacon(held.orbitals);
        self.reloading(true);
        self.fight(DT, prev, held);
        self.carry_noise();
    }

    /// What goes on by itself for a commander who is away: what they threw and called flies and lands.
    fn coast(&mut self, prev: f64) {
        if self.dead {
            return;
        }
        self.leave_gun();
        self.wear_off();
        self.advance_beacon(DT, prev);
        if self.frag.is_some() {
            self.update_frag();
        }
        self.advance_drone(DT);
        self.tend_wells(DT);
        self.carry_noise();
    }

    /// What a commander was told, and what shook them, is over in its time.
    fn wear_off(&mut self) {
        self.note = self.note.take().filter(|note| note.end >= self.t);
        self.settle(DT);
    }

    /// Each commander supplies the actual origin of their own report before standing back.
    fn carry_noise(&mut self) {
        if !matches!(self.operation.as_deref(), Some(Operation::Sortie(_) | Operation::Expedition(_))) {
            return;
        }
        let noise = crate::sortie::bands::noise(self);
        if let Some(company) = self.squad.as_mut().and_then(|squad| squad.company.as_mut()) {
            company.noises.extend(noise);
        }
    }

    /// Who is there, by seat. The soldier of one who goes carries on as a squadmate until they are back.
    fn attend(&mut self, all: [bool; SEATS]) {
        for (seat, there) in all.into_iter().enumerate().take(self.seats()) {
            let away = |run: &Self| run.squad.as_ref().and_then(|squad| Some(squad.company.as_ref()?.away[seat]));
            if away(self) != Some(there) {
                continue;
            }
            if !there {
                self.as_commander(seat, Self::hands_off);
            }
            if seat == self.seat && !there {
                self.play_from(all);
            }
            let at = self.seated(seat);
            let Some(squad) = &mut self.squad else { return };
            if let Some(company) = &mut squad.company {
                company.away[seat] = !there;
            }
            if let Some(at) = at {
                let mate = &mut squad.mates[at];
                mate.change_hands();
                if there {
                    mate.rejoin();
                }
            }
        }
        // They had all gone, and one is back.
        if !all[self.seat] {
            self.play_from(all);
        }
    }

    /// The run is always played from the place of somebody who is there, if anybody is.
    fn play_from(&mut self, all: [bool; SEATS]) {
        if let Some(at) = (0..SEATS).filter(|&seat| all[seat]).find_map(|seat| self.seated(seat)) {
            self.trade(at);
        }
    }

    /// Whoever has the seat holds nothing any more, for their soldier to go on without them.
    fn hands_off(&mut self) {
        if let Some(front) = self.front.as_mut() {
            front.release_field(self.seat);
        }
        if let Some(operation) = &mut self.operation {
            operation.finds_mut().close(self.seat);
        }
        self.blade = crate::blade::Blade::default();
        self.cancel_burst();
        // Autonomous fire uses the primary, including if another player takes over in Last Stand.
        self.select_primary();
        self.patch = None;
        self.put_by();
        self.service.owed = false;
        self.heavy.rest();
        self.disarm();
        self.pose(crate::parts::Action::Idle);
        (self.aim, self.sprint) = (0., false);
        self.lay_down();
        // Switching to a squadmate releases Use, including the departing seat's unfinished interaction.
        self.work_operation(false, 0.);
    }
}
