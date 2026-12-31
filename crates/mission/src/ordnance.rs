//! Every piece of ordnance a commander can bring down to a mission's own ground, beside the four the opening has:
//! how far it is thrown, how often it can be called, and what is on its way or at work. Each piece's own rules are in
//! a file of its own under `ordnance/`; the weapons brought down share `heavy.rs`. See `ranks.rs` for the field limits.

pub(crate) mod beam;
pub(crate) mod blast;
pub(crate) mod body;
mod field;
pub(crate) mod fire;
pub(crate) mod flamer;
mod flight;
pub(crate) mod guns;
pub(crate) mod heavy;
pub(crate) mod lobber;
pub(crate) mod motors;
pub mod ranks;
pub(crate) mod sight;
pub(crate) mod sky;

use crate::conquest::Side;
use crate::json::Writer;
use crate::maths::Random;
use crate::parts::Ordnance as Wrist;
use crate::refit::ORDNANCE;
use crate::run::Run;
use crate::support::{BOOST, Flight, GATLING, SUPPLY};
use crate::vehicle::Vehicle;
use crate::vehicle::arms::Round;
use alloc::vec::Vec;
pub use heavy::Landed;

/// The pieces' numbers go on from the wrist's four (`support.rs`), in the order of `refit::ORDNANCE`.
pub const ARTILLERY: u32 = 5;
pub const STRAFE: u32 = 6;
pub const BEAM: u32 = 7;
pub const BARRAGE: u32 = 8;
pub const WALKING: u32 = 9;
pub const RAILCANNON: u32 = 10;
pub const FLAMETHROWER: u32 = 11;
pub const LOBBER: u32 = 12;
pub const PACK: u32 = 13;
pub const PANTHER: u32 = 14;
pub const MEERKAT_AUTOCANNON: u32 = 15;
pub const MEERKAT_CANNON: u32 = 16;
pub const MEERKAT_LAUNCHER: u32 = 17;
pub const PANTHER_SUPPLY: u32 = 18;
pub const MASTIFF: u32 = 19;
pub const MASTIFF_AUTOCANNON: u32 = 20;
pub const MASTIFF_CANNON: u32 = 21;
pub const MASTIFF_LAUNCHER: u32 = 22;
pub const PIECES: usize = ORDNANCE.len();
/// What a commander brings before they choose: what the vessel is issued. The strike is the Fletcher's, as the
/// Kinetic strike is the intro's alone.
pub const ISSUED: [u32; 4] = [GATLING, SUPPLY, ARTILLERY, BOOST];

/// The seconds from the throw to the beacon's lock, when a strike's own clock is already running.
pub(crate) const LOCK: f64 = 1.39;
/// How long a strike is told of once it is over: what it killed and hurt.
const TOLD: f64 = 3.;

/// How often a piece can be called.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Limit {
    /// As often as its wait allows.
    Wait(f64),
    /// So many a mission, and a wait between them.
    Uses(u32, f64),
    /// So many passes and a wait between them, until the Fletcher rearms.
    Passes(u32, f64),
}

/// The limit of a piece at a rank, by its number.
#[must_use]
pub const fn limit(piece: u32, rank: u32) -> Limit {
    ranks::limits(piece, rank)
}

/// How near and how far a piece is thrown, metres.
pub(crate) const fn reach(piece: u32) -> [f64; 2] {
    if matches!(piece, BEAM | BARRAGE | WALKING | RAILCANNON) { [9., 44.] } else { [4., 32.] }
}

/// Whether what a piece brings strikes where its beacon lies, so that it needs no room to stand there.
pub(crate) const fn strikes(piece: u32) -> bool {
    matches!(piece, ARTILLERY..=RAILCANNON)
}

/// What one commander has left of each piece.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Calls {
    /// What their planets send down: one more of whatever runs out, or shorter waits.
    pub worlds: crate::worlds::Worlds,
    /// The four pieces they brought, and the rank their vessel has every piece at.
    pub brought: [u32; 4],
    column: Option<[u32; 4]>,
    pub ranks: [u32; PIECES],
    /// When each may be called again, on the run's clock.
    ready: [f64; PIECES],
    used: [u32; PIECES],
    /// When the Fletcher is back.
    armed: f64,
}

impl Default for Calls {
    fn default() -> Self {
        Self {
            worlds: crate::worlds::Worlds::default(),
            brought: ISSUED,
            column: None,
            ranks: crate::refit::Refit::default().ranks,
            ready: [0.; PIECES],
            used: [0; PIECES],
            armed: 0.,
        }
    }
}

impl Calls {
    pub(crate) fn bringing(brought: [u32; 4], ranks: [u32; PIECES]) -> Self {
        Self { brought, ranks, ..Self::default() }
    }

    /// The rank they call a piece down at: its first, for one brought that was never bought.
    pub(crate) fn rank(&self, piece: u32) -> u32 {
        self.ranks[piece as usize - 1].max(1)
    }

    fn limit(&self, piece: u32) -> Limit {
        limit(piece, self.rank(piece))
    }

    pub(crate) fn left(&self, piece: u32) -> Option<u32> {
        let used = self.used[piece as usize - 1];
        match self.limit(piece) {
            Limit::Uses(most, _) | Limit::Passes(most, _) => Some((most + self.worlds.strikes()).saturating_sub(used)),
            Limit::Wait(_) => None,
        }
    }

    /// The seconds until a piece may be called, however many are left.
    pub(crate) fn wait(&self, piece: u32, now: f64) -> f64 {
        let own = self.ready[piece as usize - 1];
        let until = if ranks::flown(piece) && self.armed > own { self.armed } else { own };
        if until - now > 1e-8 { until - now } else { 0. }
    }

    pub(crate) fn spend(&mut self, piece: u32, now: f64) {
        let at = piece as usize - 1;
        self.used[at] += 1;
        let (Limit::Wait(wait) | Limit::Uses(_, wait) | Limit::Passes(_, wait)) = self.limit(piece);
        self.ready[at] = now + wait * self.worlds.wait();
        if ranks::flown(piece) {
            // A single airframe flies both payloads. Changing payload cannot skip its turn.
            for payload in [ARTILLERY, STRAFE] {
                self.ready[payload as usize - 1] = self.ready[at];
            }
            if self.flown().all(|piece| self.left(piece) == Some(0)) {
                self.rearm(now);
            }
        }
    }

    /// The strikes they brought that the Fletcher flies.
    fn flown(&self) -> impl Iterator<Item = u32> {
        self.payloads().filter(|&piece| ranks::flown(piece))
    }

    /// The crew services both racks in parallel. Only racks that fired need service.
    /// An unused, high-rank second payload must never shorten the first one's rearm.
    fn rearm(&mut self, now: f64) {
        let away = self
            .flown()
            .filter(|piece| self.used[*piece as usize - 1] > 0)
            .map(|piece| ranks::rearms(piece, self.rank(piece)))
            .max_by(f64::total_cmp);
        self.armed = now + away.unwrap_or(0.) * self.worlds.wait();
        for piece in [ARTILLERY, STRAFE] {
            self.used[piece as usize - 1] = 0;
            self.ready[piece as usize - 1] = 0.;
        }
    }
}

/// What is at work on the ground, whoever called it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Works {
    pub strikes: Vec<Strike>,
    pub(crate) fire: fire::Fire,
    pub(crate) lobs: Vec<lobber::Lob>,
    /// The rounds of the called vehicles' guns.
    pub(crate) rounds: Vec<Round>,
    /// The vehicles on their way down.
    pub(crate) falls: Vec<motors::Fall>,
    /// Numbers the grenades and the rounds.
    pub(crate) serial: u32,
    /// The weapons and packs a link has set down, for whichever commander takes them.
    pub landed: Vec<Landed>,
    /// What went off since the last tick, where, and how far it is heard, for whoever listens on a mission.
    pub(crate) noises: Vec<([f64; 3], f64)>,
}

/// A squadmate uses the owning vessel and earns their own kills, with a separate reserve.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Caller {
    Commander(usize),
    Squadmate { seat: usize, slot: u32 },
    Observer(Side, u32),
}

/// One strike on its way or at work.
#[derive(Clone, Debug, PartialEq)]
pub struct Strike {
    pub piece: u32,
    pub(crate) by: Caller,
    /// Seconds since its beacon left the hand.
    pub age: f64,
    pub at: [f64; 3],
    /// The bearing it was thrown along.
    pub yaw: f64,
    /// Seeds what it does and what the page draws of it.
    pub seed: u32,
    /// The creatures it has hurt that still stand, by number, and how many it killed.
    hurt: Vec<u32>,
    killed: u32,
    pub(crate) work: Work,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Work {
    Artillery(flight::Fletcher),
    Strafe(alloc::boxed::Box<sky::Pass>),
    Beam(alloc::boxed::Box<beam::Beam>),
    Guns(guns::Salvo),
}

impl Run {
    /// Whether the wrist offers the pieces the commander brought, rather than what a step of the opening does.
    pub(crate) fn brings(&self) -> bool {
        self.land.is_some() && self.stage.field_support
    }

    /// Whether a piece can be called now, as far as its own limits go.
    pub(crate) fn offers_piece(&self, piece: u32) -> bool {
        let calls = &self.support.calls;
        self.brings()
            && calls.payloads().any(|offered| offered == piece)
            && calls.wait(piece, self.t) == 0.
            && calls.left(piece) != Some(0)
    }

    /// Asks for a piece by its number. Asking for a strike the jet has none left of sends it to rearm.
    pub(crate) fn call_piece(&mut self, piece: u32) {
        if self.brings() && ranks::flown(piece) {
            let calls = &mut self.support.calls;
            if calls.payloads().any(|offered| offered == piece) && calls.left(piece) == Some(0) && calls.armed <= self.t
            {
                calls.rearm(self.t);
                self.sound("equip");
                return;
            }
        }
        self.select_support(piece);
    }

    /// The beacon has locked: the piece starts its own work.
    pub(crate) fn begin_piece(&mut self, &Flight { slot: piece, age, x, z, yaw }: &Flight) {
        let seed = self.seed_piece();
        let at = [x, self.floor_under(x, z, 24.), z];
        self.launch(piece, at, yaw, seed, age, Caller::Commander(self.seat));
    }

    pub(crate) fn launch(&mut self, piece: u32, at: [f64; 3], yaw: f64, seed: u32, age: f64, by: Caller) {
        let rank = match by {
            Caller::Commander(_) | Caller::Squadmate { .. } => self.support.calls.rank(piece),
            Caller::Observer(..) => 1,
        };
        let work = match piece {
            ARTILLERY => {
                let attack = match by {
                    Caller::Commander(_) | Caller::Squadmate { .. } => flight::Attack::Bomb,
                    Caller::Observer(..) => flight::Attack::Observer,
                };
                Work::Artillery(flight::Fletcher::plan(self.land.as_deref(), at, yaw, attack))
            }
            STRAFE => Work::Strafe(alloc::boxed::Box::new(self.strafe_pass(at, yaw, seed))),
            BEAM => Work::Beam(alloc::boxed::Box::new(beam::Beam::over(at))),
            _ => Work::Guns(guns::Salvo::planned(
                piece,
                rank,
                at,
                yaw,
                seed,
                piece == BARRAGE && matches!(by, Caller::Observer(..)),
            )),
        };
        self.works.strikes.push(Strike { piece, by, age, at, yaw, seed, hurt: Vec::new(), killed: 0, work });
    }

    pub(crate) fn seed_piece(&self) -> u32 {
        let mut random = Random { state: self.scatter.state ^ (libm::round(self.t * 1000.) as u32) };
        random.draw();
        random.state
    }

    /// The enemy's vehicles still in the fight.
    pub(crate) fn enemy_hulls(&self) -> impl Iterator<Item = &Vehicle> {
        self.vehicles.iter().filter(|car| car.hostile && car.alive() && car.hp > 0.)
    }

    /// What every enemy has left, vehicles first, whose number no strike changes.
    fn health(&self) -> Vec<(u32, f64)> {
        let hulls = self.vehicles.iter().filter(|car| car.hostile).map(|car| (car.id, car.hp));
        hulls.chain(self.host.iter().map(|foe| (foe.id, foe.hp))).collect()
    }

    /// One tick of everything at work, each strike in the turn of whoever called it.
    pub(crate) fn advance_works(&mut self, dt: f64) {
        if self.land.is_none() {
            return;
        }
        self.clear_abandoned_support();
        for mut strike in core::mem::take(&mut self.works.strikes) {
            strike.age += dt;
            if let Caller::Observer(side, _) = strike.by {
                let on = match &mut strike.work {
                    Work::Artillery(jet) => self.artillery(jet, strike.age, dt, strike.at, Some(side)),
                    Work::Guns(salvo) => self.salvo(salvo, strike.piece, strike.age, Some(side)),
                    _ => false,
                };
                if on {
                    self.works.strikes.push(strike);
                }
                continue;
            }
            let (seat, caller) = match strike.by {
                Caller::Commander(seat) => (seat, None),
                Caller::Squadmate { seat, slot } => (seat, Some(slot)),
                Caller::Observer(..) => continue,
            };
            let stood = self.health();
            let on = self.as_commander(seat, |run| {
                run.as_spotter(caller, |run| match &mut strike.work {
                    Work::Artillery(jet) => run.artillery(jet, strike.age, dt, strike.at, None),
                    Work::Strafe(pass) => run.strafe(pass, strike.age, dt),
                    Work::Beam(beam) => run.beam(beam, strike.age, dt),
                    Work::Guns(salvo) => run.salvo(salvo, strike.piece, strike.age, None),
                })
            });
            for ((same, left), (id, hp)) in self.health().into_iter().zip(stood) {
                if same == id && left < hp && hp > 0. {
                    strike.hurt.retain(|one| *one != id);
                    if left <= 0. {
                        strike.killed += 1;
                    } else {
                        strike.hurt.push(id);
                    }
                }
            }
            if on {
                self.works.strikes.push(strike);
            }
        }
        self.advance_motors(dt);
        self.fly_lobs();
        self.fly_rounds(dt);
        self.burn_ground(dt);
        for seat in 0..self.seats() {
            self.as_commander(seat, |run| run.bear(dt));
        }
    }

    /// The wrist's own words for the pieces brought, and what is at work, while there is any of it to tell.
    pub(crate) fn write_works(&self, out: &mut Writer<'_>) {
        if !self.brings() {
            return;
        }
        let calls = &self.support.calls;
        out.open("brought", "[");
        for piece in calls.payloads() {
            let kept = !matches!(piece, SUPPLY | crate::support::STRIKE);
            out.open("", "{");
            out.whole("slot", piece);
            out.text("id", ORDNANCE[piece as usize - 1].id);
            out.flag("ready", self.can_select(piece));
            out.number("wait", if kept { calls.wait(piece, self.t) } else { self.cooldowns()[piece as usize - 1] });
            if let Some(left) = calls.left(piece).filter(|_| kept) {
                out.whole("left", left);
            }
            if ranks::flown(piece) {
                out.flag("away", calls.armed > self.t);
            }
            out.close("}");
        }
        out.close("]");
        out.open("works", "[");
        for strike in &self.works.strikes {
            out.open("", "{");
            out.whole("slot", strike.piece);
            if let Caller::Observer(side, id) = strike.by {
                out.text("army", side.name());
                out.whole("observer", id);
            }
            if let Caller::Squadmate { seat, slot } = strike.by {
                out.whole("squadmate", slot);
                out.unseen(|out| out.whole("vessel", seat as u32));
            }
            if strike.by != Caller::Commander(self.seat) {
                out.flag("anothers", true);
            }
            out.number("age", strike.age);
            for (key, value) in ["x", "y", "z"].into_iter().zip(strike.at) {
                out.number(key, value);
            }
            out.number("yaw", strike.yaw);
            out.whole("seed", strike.seed);
            out.whole("killed", strike.killed);
            out.whole("hurt", strike.hurt.len() as u32);
            match &strike.work {
                Work::Artillery(flight) => flight.write_bomber(out, strike.age),
                Work::Strafe(pass) => pass.write(out, strike.age),
                Work::Beam(beam) => beam.write(out),
                Work::Guns(salvo) => salvo.write(out, matches!(strike.by, Caller::Observer(..))),
            }
            out.close("}");
        }
        out.close("]");
        self.write_rounds(out);
        self.write_falls(out);
        self.works.fire.write(out, self.brunt.alight);
        self.write_heavy(out);
    }

    /// The beacon's hand is free again once a piece has taken over from it.
    pub(crate) fn handed_over(&mut self) {
        self.thrown = None;
        self.ordnance = Wrist::Spent;
    }
}
