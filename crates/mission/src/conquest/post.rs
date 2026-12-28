//! A command post: a circle that whoever has more soldiers in it takes, from the other side to nobody's and from
//! nobody's to their own.

use super::Side;
use crate::json::Writer;
use crate::maths::{clamp, max, min};

/// The circle's radius, metres.
pub(super) const CIRCLE: f64 = 12.;
/// What one of the squad counts for in it, against any other soldier's one.
pub(super) const SQUAD: f64 = 2.;
/// Seconds one soldier alone takes to bring a flag down, and as long again to raise their own. More are quicker by the
/// root of how many more, up to this many.
const TAKES: f64 = 10.;
const CROWD: f64 = 6.;
/// Seconds it takes to go back to how it was once nobody is there.
const SETTLES: f64 = 30.;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Post {
    pub(super) at: [f64; 2],
    pub(super) holder: Option<Side>,
    /// How far it is a side's: all the squad's side's at 1, all the other's at -1.
    hold: f64,
    /// How many of each side's army are in the circle.
    pub(super) near: [f64; 2],
    /// When it last changed hands.
    changed: Option<f64>,
}

impl Post {
    pub(super) const fn new(at: [f64; 2], holder: Option<Side>) -> Self {
        let hold = match holder {
            None => 0.,
            Some(Side::Ours) => 1.,
            Some(Side::Theirs) => -1.,
        };
        Self { at, holder, hold, near: [0.; 2], changed: None }
    }

    /// Has the garrison had a full settling interval since the last change of hands?
    pub(super) fn established(&self, now: f64) -> bool {
        self.holder.is_some() && self.changed.is_none_or(|when| now - when >= SETTLES)
    }

    /// Whether the side that holds it is losing it.
    pub(super) fn slips(&self) -> bool {
        self.holder.is_some() && self.hold.abs() < 1.
    }

    /// A tick with this much of each side in the circle. True where it changed hands, if only to nobody's.
    pub(super) fn tend(&mut self, [ours, theirs]: [f64; 2], t: f64, dt: f64) -> bool {
        let edge = ours - theirs;
        let rests = match self.holder {
            None => 0.,
            Some(Side::Ours) => 1.,
            Some(Side::Theirs) => -1.,
        };
        if edge != 0. {
            let pace = roots::sqrt(min(CROWD, edge.abs())) / TAKES;
            self.hold = clamp(self.hold + if edge > 0. { pace } else { -pace } * dt, -1., 1.);
        } else if ours == 0. {
            let back = dt / SETTLES;
            self.hold += clamp(rests - self.hold, -back, back);
        }
        let holder = match self.holder {
            Some(Side::Ours) if self.hold <= 0. => None,
            Some(Side::Theirs) if self.hold >= 0. => None,
            None if self.hold >= 1. => Some(Side::Ours),
            None if self.hold <= -1. => Some(Side::Theirs),
            same => same,
        };
        let changed = holder != self.holder;
        if changed {
            (self.holder, self.changed) = (holder, Some(t));
        }
        changed
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.open("", "{");
        out.number("x", self.at[0]);
        out.number("z", self.at[1]);
        out.number("radius", CIRCLE);
        match self.holder {
            Some(side) => out.text("holder", side.name()),
            None => out.null("holder"),
        }
        out.number("hold", self.hold);
        out.open("near", "[");
        for near in self.near {
            out.number("", max(0., near));
        }
        out.close("]");
        crate::operation::write_moment(out, "changed", self.changed);
        out.close("}");
    }
}

#[test]
fn a_new_flag_needs_time_to_establish_a_drop_site() {
    assert!(Post::new([0.; 2], Some(Side::Ours)).established(0.));
    let mut flag = Post::new([0.; 2], None);
    assert!(!flag.established(0.));
    assert!(flag.tend([0., 1.], TAKES, TAKES));
    assert!(!flag.established(TAKES + SETTLES - 0.1));
    assert!(flag.established(TAKES + SETTLES));
    assert!(flag.tend([1., 0.], 50., TAKES));
    assert!(!flag.established(50. + SETTLES));
}
