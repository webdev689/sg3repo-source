//! From the casualty bay to the armory. All three obstructions share one collision and contact model.
//! The encounter starts at Hale's checkpoint and retires at the blast weld. No private progress on a
//! client can open an obstruction, claim a kill, or skip ahead to the demolition lesson.
use crate::json::Writer;
use crate::maths::{max, min};
use crate::maze::{LOCKER, Structure, Wall};
use crate::parts::{Action, HitKind};
use crate::rank::Rank;
use crate::tables::Kind;
use crate::{Command, Run};

pub(crate) const PICKUP: (f64, f64) = (-0.55, 426.5);
const WARD: (f64, f64) = (-17., 385.);
const WARD_CALL: &str = "Hale’s call was logged six hours before impact.";
const TISSUE: [Wall; 3] = [membrane(0., 417., 3.2, 0.), membrane(-9., 398., 3.2, 1.6), membrane(-4., 346., 5.6, 0.4)];

const fn membrane(x: f64, z: f64, w: f64, deck: f64) -> Wall {
    Wall { x, z, w, high: deck + 4.83, depth: 0.26, kind: Structure::Hull }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Beat {
    Pickup,
    First,
    Second,
    Ward,
    Patients,
    Observatory,
    Answer,
    Intake,
    Locker,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Hollow {
    pub(crate) beat: Beat,
    at: f64,
    broken: [f64; 3],
    signal: Option<(&'static str, f64)>,
}

impl Hollow {
    fn seek(self) -> Option<Wall> {
        Some(
            TISSUE[match self.beat {
                Beat::First => 0,
                Beat::Second => 1,
                Beat::Observatory => 2,
                _ => return None,
            }],
        )
    }

    fn battle(self) -> bool {
        matches!(self.beat, Beat::Patients | Beat::Answer)
    }

    pub(crate) fn holds_blade(self) -> bool {
        !matches!(self.beat, Beat::Pickup | Beat::Locker)
    }
}

impl Run {
    pub(crate) fn start_hollow(&mut self) {
        if self.rack_closed() && !self.rescuing() {
            self.hollow = Some(Hollow { beat: Beat::Pickup, at: self.t, broken: [-1.; 3], signal: None });
        }
    }

    pub(crate) fn membranes(&self) -> impl Iterator<Item = Wall> + '_ {
        self.hollow
            .iter()
            .flat_map(|story| TISSUE.into_iter().zip(story.broken).filter_map(|(wall, at)| (at < 0.).then_some(wall)))
    }

    fn advance_hollow(&mut self, beat: Beat) {
        if let Some(story) = &mut self.hollow {
            story.beat = beat;
            story.at = self.t;
        }
    }

    pub(crate) fn near_blade(&self) -> bool {
        self.hollow.is_some_and(|story| story.beat == Beat::Pickup)
            && self.near(PICKUP.0, PICKUP.1) <= 2.35
            && self.action == Action::Idle
            && self.patch.is_none()
            && !self.player.motion.climbing()
    }

    /// A damaged suit channel, transcribed on the visor. It never interrupts the voice on the radio.
    fn transmission(&mut self, data: &'static str) {
        if let Some(story) = &mut self.hollow {
            story.signal = Some((data, self.t + 4.2));
            self.events.push(crate::Event::Announce { text: data.into() });
        }
    }

    pub(crate) fn take_blade(&mut self) {
        if self.near_blade() {
            self.advance_hollow(Beat::First);
            // The opening soldier always starts with the common Honorblade. Pick it up once.
            self.blade_command(Command::Blade);
            self.transmission("Honorblade linked to Ben Hale.");
        }
    }

    /// A cut reaches any part of the membrane. Use the near face, even for a lunge. An
    /// eight-metre lunge needs a creature to close with and cannot slice across an empty room.
    fn contact_membrane(&self, reach: f64) -> Option<(Wall, [f64; 3])> {
        let wall = self.hollow?.seek()?;
        let me = self.player;
        let z = wall.z + wall.depth * 0.5;
        // A blade swept along the surface from behind the shoulder is not a forward cut.
        // Project the look onto the actual face, then clip that point to the reachable edge.
        let gap = me.z - z;
        let limit = min(reach, 3.5);
        let forward = libm::cos(me.yaw);
        if gap <= 0. || gap > limit || forward <= 1e-9 {
            return None;
        }
        let side = wall.w * 0.5;
        let swing = roots::sqrt((limit - gap) * (limit + gap));
        let aim = me.x + (libm::sin(me.yaw) * gap / forward).clamp(-swing, swing);
        let x = aim.clamp(wall.x - side, wall.x + side);
        let (across, depth, y, distance) = self.sight(x, z)?;
        if distance > limit + 1e-9 || across.abs() > 0.55 + depth * 0.4 || y < wall.high - 5.4 || y > wall.high + 0.3 {
            return None;
        }
        Some((wall, [x, y.clamp(wall.high - 4.63, wall.high - 0.65), z]))
    }

    pub(crate) fn cut_membrane(&mut self, reach: f64) -> bool {
        let Some((wall, at)) = self.contact_membrane(reach) else { return false };
        let Some(story) = &mut self.hollow else { return false };
        let Some(index) = TISSUE.iter().position(|item| item.z == wall.z) else { return false };
        story.broken[index] = self.t;
        self.routing = None;
        self.hit = 1.;
        self.hit_kind = HitKind::Hit;
        self.shake = max(self.shake, 0.11);
        self.sound("bladeImpact");
        self.burst(at, "#e7472b", 13, 3.4);
        self.burst(at, "#9ee7ef", 6, 1.6);
        match index {
            0 => {
                self.advance_hollow(Beat::Second);
                self.panned("wireSnap", self.pan(1.2, 416.));
            }
            1 => {
                self.advance_hollow(Beat::Ward);
                self.panned("hatchDrag", self.pan(-18., 390.));
            }
            _ => {
                self.advance_hollow(Beat::Answer);
                self.panned("rupture", self.pan(2., 337.));
                self.transmission("Incoming image from Hale’s suit. You, facing the glass.");
                self.release_patient(Kind::Skitter, -1.7, 342.8, 0.2);
                self.spawn(Kind::Husk, 1.9, 337.4, 0.95);
                self.release_patient(Kind::Skitter, 4., 333., 2.1);
            }
        }
        true
    }

    fn release_patient(&mut self, kind: Kind, x: f64, z: f64, delay: f64) {
        let index = self.spawn(kind, x, z, delay);
        self.promote(index, Rank::Lesser);
    }

    pub(crate) fn hollow_target(&self) -> (f64, f64) {
        let Some(story) = self.hollow else { return (LOCKER.x, LOCKER.z) };
        if story.battle()
            && let Some(foe) = self.host.iter().filter(|host| host.hp > 0.).min_by(|a, b| {
                (a.t < 0.).cmp(&(b.t < 0.)).then_with(|| self.near(a.x, a.z).total_cmp(&self.near(b.x, b.z)))
            })
        {
            return (foe.x, foe.z);
        }
        if let Some(wall) = story.seek() {
            return (wall.x, wall.z);
        }
        match story.beat {
            Beat::Pickup => PICKUP,
            Beat::Ward | Beat::Patients => WARD,
            _ => (LOCKER.x, LOCKER.z),
        }
    }

    /// Called before the corridor updates its high-water mark. A recruit can retreat, listen
    /// or open the wrist for as long as they want without advancing or replaying a scare.
    pub(crate) fn hollow_tick(&mut self) {
        let Some(story) = self.hollow else { return };
        let z = self.player.z;
        let cross = |threshold| self.furthest_z > threshold && z <= threshold;
        match story.beat {
            Beat::Second if cross(412.) => {
                self.panned("doorHit1", self.pan(-10.3, 399.4));
                self.transmission("Distress call from the ward. Ben Hale, pulse 68.");
            }
            Beat::Ward if z <= 394. => {
                self.advance_hollow(Beat::Patients);
                self.shake = max(self.shake, 0.15);
                self.panned("doorHit3", self.pan(-17., 388.));
                self.release_patient(Kind::Skitter, -15.6, 389.7, 0.);
                self.release_patient(Kind::Husk, -17.9, 384.2, 1.35);
            }
            Beat::Patients if self.host.iter().all(|foe| foe.hp <= 0.) => {
                self.advance_hollow(Beat::Observatory);
                self.transmission(WARD_CALL);
            }
            // The last patient can follow the player past the gallery trigger. Wait for the
            // ward call to finish even there, and replace it only once, without a second crossing.
            Beat::Observatory
                if z <= 369. && story.signal.is_some_and(|(line, end)| line == WARD_CALL && self.t >= end) =>
            {
                self.panned("buzz", self.pan(-10.75, 364.5));
                self.transmission("The stars are pulsing 68 times a minute.");
            }
            Beat::Answer if self.host.iter().all(|foe| foe.hp <= 0.) => {
                self.advance_hollow(Beat::Intake);
                self.transmission("Signal lost. Five new distress calls from the ward.");
            }
            Beat::Intake if z <= 312. => {
                self.advance_hollow(Beat::Locker);
                self.stow_hollow_blade();
            }
            _ => {}
        }
    }

    pub(crate) fn write_hollow(&self, out: &mut Writer<'_>) {
        let Some(story) = self.hollow else { return };
        let (x, z) = self.hollow_target();
        out.open("hollow", "{");
        out.whole("beat", story.beat as u32);
        out.number("since", self.t - story.at);
        if let Some((message, end)) = story.signal
            && self.t < end
        {
            out.text("signal", message);
            out.unseen(|out| out.number("expires", end));
        }
        out.flag("taken", story.beat != Beat::Pickup);
        out.flag("pickup", self.near_blade());
        out.flag("canCut", self.contact_membrane(self.blade_reach()).is_some());
        out.whole("cuts", story.broken.iter().filter(|&&at| at >= 0.).count() as u32);
        out.whole("threats", self.host.iter().filter(|foe| foe.hp > 0.).count() as u32);
        out.open("target", "{");
        out.number("x", x);
        out.number("z", z);
        out.close("}");
        out.open("seals", "[");
        for (wall, at) in TISSUE.into_iter().zip(story.broken) {
            out.open("", "{");
            out.number("x", wall.x);
            out.number("z", wall.z);
            out.number("w", wall.w);
            out.number("y", wall.high - 4.83);
            out.number("broken", at);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}
