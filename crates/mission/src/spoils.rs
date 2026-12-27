//! What a mission has for the squad to take home. Alloy and Shards are the design's shared resources: one soldier
//! takes a find up by hand and every commander has it. A weapon case is each commander's own: what one takes from it
//! leaves the others theirs, and which weapon it held is settled once they are home. The orders say where each lies and
//! how much it is, so whoever plans the ground is the one who says what there is to find. The Credits an enemy leaves
//! are each commander's own too (`loot.rs`), and are counted here with the rest.

use crate::json::Writer;
use crate::loot::Kind;
use crate::operation::write_moment;
use crate::run::Run;
use crate::squad::SEATS;
use crate::whole::Reader;
use alloc::vec::Vec;

/// One mission in this many has Shards on its ground.
const SHARDS_ONE_IN: u32 = 4;
/// From how near a find is taken up, metres, and the seconds E is held for it.
const REACH: f64 = 2.2;
pub(crate) const TAKES: f64 = 0.4;

#[derive(Clone, Copy, Debug, PartialEq)]
struct Find {
    kind: Kind,
    count: u32,
    x: f64,
    z: f64,
    /// When each commander had it, by the mission's clock.
    taken: [Option<f64>; SEATS],
}

/// All a mission's finds, taken or not, and the Credits each commander picked up from its enemies.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Finds {
    all: Vec<Find>,
    /// The security interlock is shared. Each commander still takes their own weapon.
    pub(crate) case_locked: bool,
    credits: [u32; SEATS],
}

impl Finds {
    /// Those a mission's orders end with: their count, then each 0 for Alloy, 1 for Shards or 2 for a weapon case,
    /// how many, and its point.
    pub(crate) fn read(from: &mut Reader<'_>) -> Option<Self> {
        let mut all = Vec::new();
        for _ in 0..from.count(0, 32)? {
            let kind = [Kind::Alloy, Kind::Shards, Kind::Weapon][usize::from(from.count(0, 2)?)];
            let count = from.count(1, 100)?.into();
            all.push(Find { kind, count, x: from.metres()?, z: from.metres()?, taken: [None; SEATS] });
        }
        Some(Self { all, ..Self::default() })
    }

    /// Only an Expedition needs exactly one personal case behind the recorder lock.
    pub(crate) fn one_case(&self) -> bool {
        let mut cases = self.all.iter().filter(|find| find.kind == Kind::Weapon);
        cases.next().is_some_and(|find| find.count == 1) && cases.next().is_none()
    }

    /// Leaves the Shards at one of the places the ground has for them on one mission in four, and at none on the rest.
    /// The same place is the same ground each time, so `word` is the mission's own.
    pub(crate) fn hide(&mut self, word: u32) {
        let places = self.all.iter().filter(|find| find.kind == Kind::Shards).count() as u32;
        let kept = (word.is_multiple_of(SHARDS_ONE_IN) && places > 0).then(|| word / SHARDS_ONE_IN % places);
        let mut place = 0;
        self.all.retain(|find| {
            let here = place;
            place += u32::from(find.kind == Kind::Shards);
            find.kind != Kind::Shards || kept == Some(here)
        });
    }

    /// Whether a soldier gets to every one of them.
    pub(crate) fn within(&self, reached: impl Fn([f64; 2]) -> bool) -> bool {
        self.all.iter().all(|find| reached([find.x, find.z]))
    }

    /// The one the player can take up from where they stand.
    pub(crate) fn near(&self, run: &Run) -> Option<usize> {
        self.all.iter().position(|find| {
            (!self.case_locked || find.kind != Kind::Weapon)
                && find.taken[run.seat].is_none()
                && run.near(find.x, find.z) < REACH
        })
    }

    /// The player has it and is told so, and so is everyone else unless each has their own.
    pub(crate) fn take(&mut self, run: &mut Run, id: usize, t: f64) {
        let find = &mut self.all[id];
        let (kind, count) = (find.kind, find.count);
        let seats = if kind == Kind::Weapon { run.seat..run.seat + 1 } else { 0..run.seats() };
        find.taken[seats.clone()].fill(Some(t));
        // No drop's own number is as high.
        let told = |run: &mut Run| run.loot.found(u32::MAX - id as u32, kind, count, run.t);
        for seat in seats {
            run.as_commander(seat, told);
        }
    }

    /// A commander picks up what an enemy left them.
    pub(crate) const fn pocket(&mut self, seat: usize, credits: u32) {
        self.credits[seat] += credits;
    }

    /// How much of one kind a commander has.
    pub(crate) fn taken(&self, kind: Kind, seat: usize) -> u32 {
        if kind == Kind::Credits {
            return self.credits[seat];
        }
        self.all.iter().filter(|find| find.kind == kind && find.taken[seat].is_some()).map(|find| find.count).sum()
    }

    /// As the commander in `seat` finds them.
    pub(crate) fn write(&self, out: &mut Writer<'_>, seat: usize) {
        out.open("finds", "[");
        for find in &self.all {
            if self.case_locked && find.kind == Kind::Weapon {
                continue;
            }
            out.open("", "{");
            out.text("kind", find.kind.name());
            out.whole("count", find.count);
            out.number("x", find.x);
            out.number("z", find.z);
            write_moment(out, "taken", find.taken[seat]);
            out.close("}");
        }
        out.close("]");
        if self.credits[seat] > 0 {
            out.whole("credits", self.credits[seat]);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::vec;

    #[test]
    fn the_shards_are_at_one_of_their_places_and_everything_else_stays() {
        let find = |kind, x| Find { kind, count: 1, x, z: 0., taken: [None; SEATS] };
        let places = [find(Kind::Shards, 1.), find(Kind::Alloy, 2.), find(Kind::Shards, 3.), find(Kind::Weapon, 4.)];
        let left = |word| {
            let mut finds = Finds { all: places.to_vec(), ..Finds::default() };
            finds.hide(word);
            finds.all.iter().map(|find| find.x).collect::<Vec<_>>()
        };
        assert_eq!([0, 4, 8].map(left), [vec![1., 2., 4.], vec![2., 3., 4.], vec![1., 2., 4.]]);
        assert_eq!([1, 2, 3].map(left), [vec![2., 4.], vec![2., 4.], vec![2., 4.]]);
        let mut none = Finds { all: vec![find(Kind::Alloy, 2.)], ..Finds::default() };
        none.hide(0);
        assert_eq!(none.all.len(), 1, "a ground with no place for them");
    }
}
