//! What a mission has for the squad to take home: Alloy and Shards lying on its ground, by the design's shared
//! resources. One soldier takes a find up by hand and every commander has it. The orders say where each lies and how
//! much it is, so whoever plans the ground is the one who says what there is to find.

use crate::json::Writer;
use crate::loot::Kind;
use crate::operation::write_moment;
use crate::run::Run;
use crate::whole::Reader;
use alloc::vec::Vec;

/// From how near a find is taken up, metres, and the seconds E is held for it.
const REACH: f64 = 2.2;
pub(crate) const TAKES: f64 = 0.4;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Find {
    kind: Kind,
    count: u32,
    x: f64,
    z: f64,
    /// When it was taken, by the mission's clock.
    taken: Option<f64>,
}

/// All a mission's finds, taken or not.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Finds(Vec<Find>);

impl Finds {
    /// A fight for command posts has none.
    pub(crate) const NONE: &'static Self = &Self(Vec::new());

    /// Those a mission's orders end with: their count, then each 0 for Alloy or 1 for Shards, how many, and its point.
    pub(crate) fn read(from: &mut Reader<'_>) -> Option<Self> {
        let mut all = Vec::new();
        for _ in 0..from.count(0, 32)? {
            let kind = if from.count(0, 1)? == 0 { Kind::Alloy } else { Kind::Shards };
            let count = from.count(1, 100)?.into();
            all.push(Find { kind, count, x: from.metres()?, z: from.metres()?, taken: None });
        }
        Some(Self(all))
    }

    /// Whether a soldier gets to every one of them.
    pub(crate) fn within(&self, reached: impl Fn([f64; 2]) -> bool) -> bool {
        self.0.iter().all(|find| reached([find.x, find.z]))
    }

    /// The one the player can take up from where they stand.
    pub(crate) fn near(&self, run: &Run) -> Option<usize> {
        self.0.iter().position(|find| find.taken.is_none() && run.near(find.x, find.z) < REACH)
    }

    /// Everyone has it, and is told so.
    pub(crate) fn take(&mut self, run: &mut Run, id: usize, t: f64) {
        let find = &mut self.0[id];
        find.taken = Some(t);
        let (kind, count) = (find.kind, find.count);
        // No drop's own number is as high.
        let told = |run: &mut Run| run.loot.found(u32::MAX - id as u32, kind, count, run.t);
        for seat in 0..run.seats() {
            run.as_commander(seat, told);
        }
    }

    /// How much of one kind the squad has.
    pub(crate) fn taken(&self, kind: Kind) -> u32 {
        self.0.iter().filter(|find| find.kind == kind && find.taken.is_some()).map(|find| find.count).sum()
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("finds", "[");
        for find in &self.0 {
            out.open("", "{");
            out.text("kind", find.kind.name());
            out.whole("count", find.count);
            out.number("x", find.x);
            out.number("z", find.z);
            write_moment(out, "taken", find.taken);
            out.close("}");
        }
        out.close("]");
    }
}
