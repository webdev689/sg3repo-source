//! Calls for more, and what answers one. A husk that is after a soldier can call, and whoever kills or staggers it
//! first stops that. A call that is heard opens the ground about it: they pour out of every mouth in surges, and
//! whoever there is no room for yet waits below until there is.

use super::bands::Band;
use super::{Sortie, apart};
use crate::json::Writer;
use crate::maths::max;
use crate::parts::Status;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

/// Seconds a call takes, and from it until the ground opens.
const CALLS: f64 = 2.8;
const BREACHES: f64 = 8.;
/// In how many surges they come, the seconds between two, and that those of one take to climb out.
const SURGES: u32 = 4;
const PAUSE: f64 = 3.5;
const CLIMBS: f64 = 2.4;
/// Seconds the ground stays open for those who wait below.
const STAYS: f64 = 40.;
/// How far from the caller the first mouth opens, and the others from that, metres.
const NEAR: [f64; 2] = [4., 14.];
const ABOUT: [f64; 2] = [9., 18.];
/// Seconds after it makes a soldier out before a band calls: whoever holds a place, and a patrol, which is dealt with
/// quickly or not at all.
const ROUSED: [f64; 2] = [1.6, 5.];
/// How often one band tries to call, and the seconds from one try to the next.
const TRIES: u8 = 2;
const RALLIES: f64 = 8.;
/// How far from a soldier one calls, metres.
const CALLS_FROM: core::ops::Range<f64> = 8.0..60.;

/// One of them calls for more: who, and the seconds until it is heard.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Call {
    pub(super) id: u32,
    band: usize,
    left: f64,
}

/// The ground open under those who heard.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Breach {
    mouths: Vec<[f64; 2]>,
    /// Seconds until it opens, and under nought those since.
    left: f64,
    pub(super) band: usize,
    /// How many are still below, and at what `left` the next surge comes.
    below: u32,
    next: f64,
}

impl Sortie {
    /// The call being made, the breach it opens, and who calls next.
    pub(super) fn tend_calls(&mut self, run: &mut Run, dt: f64) {
        self.wait = max(0., self.wait - dt);
        if let Some(mut breach) = self.breach.take() {
            breach.left -= dt;
            self.pour(run, &mut breach);
            let over = if breach.below == 0 { breach.left < breach.next } else { breach.left < -STAYS };
            self.breach = (!over).then_some(breach);
        }
        if let Some(mut call) = self.call {
            call.left -= dt;
            let caller = run.host.iter().find(|foe| foe.id == call.id && foe.hp > 0.);
            let steady = caller.filter(|foe| foe.stagger.is_none_or(|at| run.t - at > 0.48));
            let Some(at) = steady.map(|foe| [foe.x, foe.z]) else {
                self.bands[call.band].rallies = self.t + RALLIES;
                self.call = None;
                return;
            };
            self.call = (call.left > 0.).then_some(call);
            if self.call.is_none() {
                self.open(run, at);
            }
            return;
        }
        if self.wait > 0. || self.breach.is_some() || self.outcome.is_some() {
            return;
        }
        let t = self.t;
        let caller = run.host.iter().find_map(|foe| {
            let roam = foe.roam?;
            let band = &self.bands[roam.band];
            let since = ROUSED[usize::from(roam.band >= self.camps.len())];
            let able = foe.hp > 0. && foe.t > 0.5 && foe.kind == Kind::Husk && foe.flicker.is_none();
            let due = band.hunts(t) && !band.sent && band.tries < TRIES && t > max(band.roused + since, band.rallies);
            let at = [foe.x, foe.z];
            // How far the nearest soldier is costs the most to ask, so it is asked last.
            let near = || CALLS_FROM.contains(&apart(run.nearest_soldier(at), at));
            (able && due && foe.status != Status::Attack && near()).then_some((
                Call { id: foe.id, band: roam.band, left: CALLS },
                foe.x,
                foe.z,
            ))
        });
        if let Some((call, x, z)) = caller {
            self.bands[call.band].tries += 1;
            self.call = Some(call);
            run.enemy_sound("bwWindup", x, z);
        }
    }

    /// A call from here was heard: the ground gives way about it.
    fn open(&mut self, run: &mut Run, at: [f64; 2]) {
        let rules = self.rules();
        self.wait = rules.wait;
        let mut mouths = Vec::new();
        if let Some(land) = &run.land {
            let first = land.beside(&mut self.random, at, NEAR[0], NEAR[1]).unwrap_or(at);
            mouths.push(first);
            for _ in 1..rules.mouths {
                mouths.extend(land.beside(&mut self.random, first, ABOUT[0], ABOUT[1]));
            }
        }
        for [x, z] in &mouths {
            run.sound_at("alarm", *x, *z);
        }
        let band = self.form(Band::called(at, self.t));
        self.breach = Some(Breach { mouths, left: BREACHES, band, below: rules.called, next: 0. });
    }

    /// The next surge out of it, once it is due and as far as there is room: a few at every mouth, one after another.
    fn pour(&mut self, run: &mut Run, breach: &mut Breach) {
        if breach.left > breach.next || breach.below == 0 {
            return;
        }
        let count = self.rules().called.div_ceil(SURGES).min(breach.below).min(self.room(run));
        if count == 0 {
            return;
        }
        breach.next = breach.left - PAUSE;
        for n in 0..count {
            let Some(land) = &run.land else { return };
            let mouth = breach.mouths[n as usize % breach.mouths.len()];
            let spot = land.beside(&mut self.random, mouth, 0.3, 3.).unwrap_or(mouth);
            self.recruit(run, breach.band, spot, breach.below, 0.);
            breach.below -= 1;
            if let Some(foe) = run.host.last_mut() {
                (foe.t, foe.appearance) = (-CLIMBS * f64::from(n) / f64::from(count), 0.);
            }
        }
        for [x, z] in &breach.mouths {
            run.enemy_sound("bwSlam", *x, *z);
        }
    }

    pub(super) fn write_calls(&self, out: &mut Writer<'_>) {
        if let Some(call) = self.call {
            out.open("call", "{");
            out.whole("id", call.id);
            out.number("left", call.left);
            out.number("span", CALLS);
            out.close("}");
        } else {
            out.null("call");
        }
        let Some(breach) = &self.breach else { return out.null("breach") };
        out.open("breach", "{");
        out.number("left", breach.left);
        out.number("span", BREACHES);
        out.whole("below", breach.below);
        out.open("mouths", "[");
        for [x, z] in &breach.mouths {
            out.open("", "{");
            out.number("x", *x);
            out.number("z", *z);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}
