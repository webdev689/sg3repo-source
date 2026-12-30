//! Honorblade from Armory v13 R5. The same room tick owns the contact, the gun lockout and the
//! pose both views consume. A linked recovery never schedules damage by itself.

use crate::events::{Command, Held};
use crate::json::Writer;
use crate::parts::Action;
use crate::run::Run;
use crate::traversal::Travel;

mod contact;

#[cfg(test)]
mod tests;

const IMPACT: f64 = 0.46;
const BUFFER_MS: f64 = 180.;
const CHAIN_MS: f64 = 580.;
const SETTLE_MS: f64 = 125.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Move {
    Draw,
    Sheathe,
    Quick,
    Cross,
    Return,
    Rising,
    Heavy,
    Lunge,
    Plunge,
}

#[derive(Clone, Copy)]
struct Stroke {
    name: &'static str,
    cue: &'static str,
    ms: f64,
    damage: f64,
    reach: f64,
}

impl Move {
    // Keep Armory's clocks and reach. A fresh Skitterling takes the first two
    // light cuts, a soldier or ordinary Husk takes the third.
    const fn stroke(self) -> Stroke {
        let (name, cue, ms, damage, reach) = match self {
            Self::Draw => ("draw", "bladeDraw", 480., 0., 0.),
            Self::Sheathe => ("sheathe", "bladeSheathe", 440., 0., 0.),
            Self::Quick => ("quick", "bladeQuick", 510., 36., 3.),
            Self::Cross => ("light1", "bladeLight1", 420., 32., 3.),
            Self::Return => ("light2", "bladeLight2", 390., 36., 3.),
            Self::Rising => ("light3", "bladeLight3", 550., 52., 3.4),
            Self::Heavy => ("heavy", "bladeHeavy", 950., 84., 3.5),
            Self::Lunge => ("sprint", "bladeSprint", 650., 54., 8.),
            Self::Plunge => ("aerial", "bladeAerial", 790., 66., 5.),
        };
        Stroke { name, cue, ms, damage, reach }
    }

    const fn follows(self) -> Self {
        match self {
            Self::Cross => Self::Return,
            Self::Return => Self::Rising,
            Self::Rising => Self::Heavy,
            _ => Self::Cross,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Swing {
    cut: Move,
    at: f64,
    struck: bool,
    contact: Option<f64>,
    link_in: bool,
    link_out: Option<bool>,
}

impl Swing {
    fn phase(self, now: f64) -> f64 {
        (now - self.at) * 1000. / self.cut.stroke().ms
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Blade {
    drawn: bool,
    // Fixed ticks from upright to low guard. A replay or newly joined view
    // must see the same carry pose without integrating its own frame time.
    lower: u32,
    swing: Option<Swing>,
    queued: Option<Move>,
    last: Option<(Move, f64)>,
    settling: bool,
    fire: bool,
}

impl Blade {
    pub(crate) fn active(self) -> bool {
        self.drawn || self.swing.is_some()
    }

    /// Both hands take the ledge. Cancel contact and the chain, keeping the chosen weapon and guard height.
    /// Drawing selects the blade immediately. An explicit sheathe or a quick cut returns to the gun.
    pub(crate) fn grab(&mut self) {
        let drawn = self.drawn && self.swing.is_none_or(|swing| swing.cut != Move::Sheathe);
        *self = Self { drawn, lower: self.lower, ..Self::default() };
    }

    /// Whether the blade itself is moving: struck with, drawn or put away.
    pub(crate) fn moving(self) -> bool {
        self.swing.is_some()
    }

    /// Whether a strike is under way, rather than the blade carried, drawn or put away.
    pub(crate) fn striking(self) -> bool {
        self.swing.is_some_and(|swing| !matches!(swing.cut, Move::Draw | Move::Sheathe))
    }

    pub(crate) fn write(self, out: &mut Writer<'_>, now: f64) {
        if !self.active() {
            return;
        }
        out.open("blade", "{");
        out.flag("drawn", self.drawn);
        if self.lower != 0 {
            out.whole("lower", self.lower);
        }
        out.flag("ready", self.swing.is_none());
        out.text("action", self.swing.map_or("idle", |swing| swing.cut.stroke().name));
        out.number("p", self.swing.map_or(0., |swing| swing.phase(now)));
        out.flag("linkIn", self.swing.is_some_and(|swing| swing.link_in));
        out.flag("linkOut", self.swing.is_some_and(|swing| swing.link_out == Some(true)));
        out.flag("connected", self.swing.is_some_and(|swing| swing.contact.is_some()));
        if let Some(at) = self.swing.and_then(|swing| swing.contact) {
            out.number("impactMs", (now - at) * 1000.);
        }
        if let Some((cut, at)) = self.last {
            out.unseen(|out| {
                out.text("last", cut.stroke().name);
                out.number("end", at);
            });
            if self.settling && (now - at) * 1000. < SETTLE_MS {
                out.text("settle", cut.stroke().name);
                out.number("settleMs", (now - at) * 1000.);
            }
        }
        out.unseen(|out| {
            if let Some(queued) = self.queued {
                out.text("queued", queued.stroke().name);
            }
            out.flag("fire", self.fire);
        });
        out.close("}");
    }
}

impl Run {
    pub(crate) fn blade_command(&mut self, command: Command) -> bool {
        let cut = match command {
            // The one attack: a quick cut from the sheath, else what the moment calls for.
            Command::Quick => {
                if self.blade.drawn {
                    self.attack(self.sprint)
                } else {
                    Move::Quick
                }
            }
            Command::Blade => {
                if self.blade.drawn {
                    Move::Sheathe
                } else {
                    Move::Draw
                }
            }
            Command::Crouch | Command::Jump | Command::CancelOrbital | Command::Utility => return false,
            Command::Use if self.blade.swing.is_none() => return false,
            _ => return self.blade.active(),
        };
        if self.gun.is_some()
            && matches!(self.action, Action::Idle | Action::Fire)
            && !self.player.motion.climbing()
            && (self.blade.drawn || matches!(cut, Move::Quick | Move::Draw))
        {
            self.request_cut(cut);
        }
        true
    }

    /// The attack the moment calls for: a plunge from the air, a lunge `charging` (a forward sprint with breath to
    /// spare), else the chain's next strike, which `start_cut` picks: cross, return, rising, then the heavy.
    fn attack(&self, charging: bool) -> Move {
        match self.player.motion.kind {
            Travel::Jump | Travel::Fall | Travel::Boost => Move::Plunge,
            Travel::Ground if charging && !self.player.tired => Move::Lunge,
            _ => Move::Cross,
        }
    }

    fn request_cut(&mut self, cut: Move) {
        if let Some(swing) = self.blade.swing {
            let phase = swing.phase(self.t);
            if swing.cut != Move::Sheathe
                && (swing.cut.stroke().ms * (1. - phase) <= BUFFER_MS + 1e-7 || cut == Move::Cross && phase > 0.43)
            {
                self.blade.queued = Some(cut);
            }
            return;
        }
        self.start_cut(cut, false);
    }

    fn start_cut(&mut self, mut cut: Move, link_in: bool) {
        if cut == Move::Cross
            && let Some((last, end)) = self.blade.last
            && (self.t - end) * 1000. <= CHAIN_MS
        {
            cut = last.follows();
        }
        if cut == Move::Draw {
            self.blade.drawn = true;
        }
        self.disarm();
        self.put_by();
        self.cancel_burst();
        self.aim = 0.;
        self.recoil = 0.;
        self.pose(Action::Idle);
        // A running thrust can continue from the low guard it already has.
        if cut != Move::Lunge {
            self.blade.lower = 0;
        }
        self.blade.queued = None;
        self.blade.last = None;
        self.blade.settling = false;
        self.blade.swing = Some(Swing { cut, at: self.t, struck: false, contact: None, link_in, link_out: None });
        self.sound(cut.stroke().cue);
    }

    pub(crate) fn advance_blade(&mut self, held: &Held) {
        if !self.blade.active() || self.player.motion.climbing() {
            return;
        }
        if self.blade.last.is_some_and(|(_, end)| (self.t - end) * 1000. > CHAIN_MS) {
            self.blade.last = None;
            self.blade.settling = false;
        }
        if self.blade.drawn && held.fire && !self.blade.fire && self.patch.is_none() {
            let cut = self.attack(held.sprint && held.z > 0.35);
            self.request_cut(cut);
        }
        self.blade.fire = held.fire;
        let Some(mut swing) = self.blade.swing else {
            let motion = self.player.motion;
            let target: u32 = match motion.kind {
                Travel::Jump | Travel::Fall | Travel::Boost | Travel::Slide => 12,
                Travel::Ground if self.sprint || motion.impact > 0.4 => 12,
                Travel::Ground if motion.low => 6,
                _ => 0,
            };
            let lower = self.blade.lower;
            self.blade.lower = target.clamp(lower.saturating_sub(1), lower + 1);
            return;
        };
        let phase = swing.phase(self.t);
        let cut = swing.cut;
        if phase >= IMPACT && !swing.struck {
            swing.struck = true;
            self.blade.lower = 0;
            if cut.stroke().damage > 0. && self.hit_blade(cut) {
                swing.contact = Some(self.t);
            }
        }
        let follow =
            self.blade.queued.or((self.blade.drawn && cut != Move::Sheathe && held.fire).then_some(Move::Cross));
        if matches!(cut, Move::Cross | Move::Return) && phase >= 0.68 && swing.link_out.is_none() {
            swing.link_out = Some(follow == Some(Move::Cross));
        }
        if phase + 1e-9 < 1. {
            self.blade.swing = Some(swing);
            return;
        }
        if cut == Move::Sheathe || cut == Move::Quick {
            self.blade = Blade::default();
        } else {
            self.blade.swing = None;
            if matches!(cut, Move::Cross | Move::Return | Move::Rising) {
                self.blade.last = Some((cut, self.t));
                self.blade.settling = swing.link_out == Some(true);
            }
        }
        if let Some(next) = follow {
            self.start_cut(next, swing.link_out == Some(true) && next == Move::Cross);
        }
    }
}
