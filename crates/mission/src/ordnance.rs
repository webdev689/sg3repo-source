//! Every piece of ordnance a commander can bring down to a mission's own ground, beside the four the opening has:
//! how far it is thrown, how often it can be called, and what is on its way or at work. Each piece's own rules are in
//! a file of its own under `ordnance/`; the weapons brought down share `heavy.rs`. The figures are Helldivers 2's,
//! as the owner's decisions record them.

pub(crate) mod beam;
pub(crate) mod blast;
pub(crate) mod body;
pub(crate) mod fire;
pub(crate) mod flamer;
pub(crate) mod guns;
pub(crate) mod heavy;
pub(crate) mod lobber;
pub(crate) mod motors;
pub(crate) mod sight;
pub(crate) mod sky;

use crate::json::Writer;
use crate::maths::Random;
use crate::parts::Ordnance as Wrist;
use crate::refit::{BOMBS, BOMBS_REARM, ORDNANCE, Refit};
use crate::run::Run;
use crate::support::{BOOST, GATLING, SUPPLY};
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
pub const PIECES: usize = ORDNANCE.len();
/// What a commander brings before they choose: what the vessel is issued. The strike is the Fletcher's, as the
/// Kinetic strike is the intro's alone.
pub const ISSUED: [u32; 4] = [GATLING, SUPPLY, ARTILLERY, BOOST];

/// The seconds from the throw to the beacon's lock, when a strike's own clock is already running.
pub(crate) const LOCK: f64 = 1.39;
/// How long a strike is told of once it is over: what it killed and hurt.
const TOLD: f64 = 3.;
const MINUTE: f64 = 60.;
/// The Fletcher away to rearm, which fills every strike it flies. The bombs' own rank may have it back sooner.
pub const REARM: f64 = 2.5 * MINUTE;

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

/// The limit of a piece at its first rank, by its number. The supplies keep the opening's own.
#[must_use]
pub const fn limit(piece: u32) -> Limit {
    match piece {
        ARTILLERY => Limit::Passes(1, 0.),
        STRAFE => Limit::Passes(4, 15.),
        BEAM => Limit::Uses(3, 5. * MINUTE),
        BARRAGE | WALKING => Limit::Wait(4. * MINUTE),
        RAILCANNON => Limit::Wait(3. * MINUTE),
        PANTHER..=MEERKAT_LAUNCHER => Limit::Uses(3, 7. * MINUTE),
        _ => Limit::Wait(8. * MINUTE),
    }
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
    /// The four pieces they brought.
    pub brought: [u32; 4],
    /// When each may be called again, on the run's clock.
    ready: [f64; PIECES],
    used: [u32; PIECES],
    /// When the Fletcher is back.
    armed: f64,
    /// The bombs it carries for the Artillery Strike, and the seconds it is away for more.
    bombs: (u32, f64),
}

impl Default for Calls {
    fn default() -> Self {
        Self {
            worlds: crate::worlds::Worlds::default(),
            brought: ISSUED,
            ready: [0.; PIECES],
            used: [0; PIECES],
            armed: 0.,
            bombs: (BOMBS[0], BOMBS_REARM[0]),
        }
    }
}

impl Calls {
    pub(crate) fn bringing(brought: [u32; 4], refit: &Refit) -> Self {
        let rank = refit.ranks[ARTILLERY as usize - 1] as usize - 1;
        Self { brought, bombs: (BOMBS[rank], BOMBS_REARM[rank]), ..Self::default() }
    }

    pub(crate) fn left(&self, piece: u32) -> Option<u32> {
        let used = self.used[piece as usize - 1];
        let most = match limit(piece) {
            Limit::Passes(..) if piece == ARTILLERY => self.bombs.0,
            Limit::Uses(most, _) | Limit::Passes(most, _) => most,
            Limit::Wait(_) => return None,
        };
        Some((most + self.worlds.strikes()).saturating_sub(used))
    }

    /// The seconds until a piece may be called, however many are left.
    fn wait(&self, piece: u32, now: f64) -> f64 {
        let own = self.ready[piece as usize - 1];
        let until = if matches!(limit(piece), Limit::Passes(..)) && self.armed > own { self.armed } else { own };
        if until - now > 1e-8 { until - now } else { 0. }
    }

    pub(crate) fn spend(&mut self, piece: u32, now: f64) {
        let at = piece as usize - 1;
        self.used[at] += 1;
        let (Limit::Wait(wait) | Limit::Uses(_, wait) | Limit::Passes(_, wait)) = limit(piece);
        self.ready[at] = now + wait * self.worlds.wait();
        // The jet goes to rearm by itself once nothing it was brought for is left.
        let passes = |piece: &u32| matches!(limit(*piece), Limit::Passes(..)) && *piece > BOOST;
        if passes(&piece) && self.brought.iter().filter(|piece| passes(piece)).all(|piece| self.left(*piece) == Some(0))
        {
            self.rearm(now);
        }
    }

    /// Sends the jet away: both its strikes come back full, once the slower of those it was brought for is loaded.
    fn rearm(&mut self, now: f64) {
        let away = if self.brought.contains(&STRAFE) { REARM } else { self.bombs.1 };
        self.armed = now + away * self.worlds.wait();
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
    pub(crate) noises: Vec<([f64; 2], f64)>,
}

/// One strike on its way or at work.
#[derive(Clone, Debug, PartialEq)]
pub struct Strike {
    pub piece: u32,
    /// The seat of the commander who called it.
    pub(crate) by: usize,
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
    Artillery,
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
            && calls.brought.contains(&piece)
            && calls.wait(piece, self.t) == 0.
            && calls.left(piece) != Some(0)
    }

    /// Asks for a piece by its number. Asking for a strike the jet has none left of sends it to rearm.
    pub(crate) fn call_piece(&mut self, piece: u32) {
        if self.brings() && matches!(limit(piece), Limit::Passes(..)) && piece > BOOST {
            let calls = &mut self.support.calls;
            if calls.brought.contains(&piece) && calls.left(piece) == Some(0) && calls.armed <= self.t {
                calls.rearm(self.t);
                self.sound("equip");
                return;
            }
        }
        self.select_support(piece);
    }

    /// The beacon has locked: the piece starts its own work.
    pub(crate) fn begin_piece(&mut self, piece: u32, x: f64, z: f64, age: f64) {
        let seed = self.seed_piece();
        let (yaw, at) = (self.player.yaw, [x, self.floor_under(x, z, 24.), z]);
        let work = match piece {
            ARTILLERY => Work::Artillery,
            STRAFE => Work::Strafe(alloc::boxed::Box::new(self.strafe_pass(at, yaw, seed))),
            BEAM => Work::Beam(alloc::boxed::Box::new(beam::Beam::over(at))),
            _ => Work::Guns(guns::Salvo::planned(piece, at, yaw, seed)),
        };
        let by = self.seat;
        self.works.strikes.push(Strike { piece, by, age, at, yaw, seed, hurt: Vec::new(), killed: 0, work });
    }

    fn seed_piece(&mut self) -> u32 {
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
        self.works.noises.clear();
        for mut strike in core::mem::take(&mut self.works.strikes) {
            strike.age += dt;
            let stood = self.health();
            let on = self.as_commander(strike.by, |run| match &mut strike.work {
                Work::Artillery => run.artillery(strike.age, dt, strike.at),
                Work::Strafe(pass) => run.strafe(pass, strike.age, dt),
                Work::Beam(beam) => run.beam(beam, strike.age, dt),
                Work::Guns(salvo) => run.salvo(salvo, strike.piece, strike.age),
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
        for piece in calls.brought {
            let kept = !matches!(piece, GATLING..=BOOST) || piece == GATLING;
            out.open("", "{");
            out.whole("slot", piece);
            out.text("id", ORDNANCE[piece as usize - 1].id);
            out.flag("ready", self.can_select(piece));
            out.number("wait", if kept { calls.wait(piece, self.t) } else { self.cooldowns()[piece as usize - 1] });
            if let Some(left) = calls.left(piece).filter(|_| kept) {
                out.whole("left", left);
            }
            if matches!(limit(piece), Limit::Passes(..)) && kept {
                out.flag("away", calls.armed > self.t);
            }
            out.close("}");
        }
        out.close("]");
        out.open("works", "[");
        for strike in &self.works.strikes {
            out.open("", "{");
            out.whole("slot", strike.piece);
            if strike.by != self.seat {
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
                Work::Artillery => {}
                Work::Strafe(pass) => pass.write(out, strike.age),
                Work::Beam(beam) => beam.write(out),
                Work::Guns(salvo) => salvo.write(out),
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
