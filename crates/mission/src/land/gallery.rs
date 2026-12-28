//! Two stairwells share a set of bridges in the expedition court. The fixed mast
//! locates the rear landing, even while the freight platform is between levels.
use super::{Flight, Land, Place, Point, gap, place};

impl Flight {
    pub(super) fn paired(self, land: &Land, other: Self) -> bool {
        let Some(lift) = land.hoist else { return false };
        [self, other]
            .iter()
            .all(|stair| (stair.low[0] - stair.high[0]).abs() < 0.01 && gap(place(stair.low), lift.position()) < 24.)
            && (self.high[2] - other.high[2]).abs() < 0.01
            && (self.low[2] - other.low[2]).abs() < 0.01
            && (self.high[0] - other.high[0]).abs() > 1.
    }

    /// Offer both side routes and the central tunnel to the ordinary visibility
    /// graph. Only the bridges with continuous floor on this storey will connect.
    pub(super) fn gallery(self, land: &Land) -> Option<[[Place; 2]; 3]> {
        let lift = land.hoist?;
        let other = land.flights().find(|other| self.paired(land, *other))?;
        let front = self.landing(true, 0.)[1];
        let rear = lift.position()[1];
        let x = self.high[0];
        let opposite = other.high[0];
        Some([x, opposite, (x + opposite) * 0.5].map(|across| [[across, front], [across, rear]]))
    }

    pub(super) fn serves_gallery(self, land: &Land, at: Point) -> bool {
        let Some(turns) = self.gallery(land) else { return false };
        let here = place(at);
        let open = |a, b| land.level(a, b, at[1], 0.04);
        turns.into_iter().any(|[front, rear]| {
            (open(here, front) || (open(here, rear) && open(rear, front))) && open(front, self.landing(true, 0.))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{Land, gap, place};
    use crate::foes::navigation::RADIUS;
    use crate::land::ground::{self, Ground};
    use crate::land::vertical::Guide;
    use crate::tick::DT;

    #[test]
    fn a_pursuer_rounds_the_far_turn_on_each_kind_of_bridge() {
        for tunnel in [true, false] {
            let mut solids = vec![(9, [10.08, -7.6, -5.8], [3.2, 7.6, 3.2], 0.)];
            let mut deck = |x, y, z, width, depth| solids.push((0, [x, y - 0.24, z], [width, 0.24, depth], 0.));
            for top in [3.8, 7.6] {
                deck(0., top, 2.55, 16., 2.9);
                deck(0., top, -5.8, 16., 3.2);
                if (top > 4.) == tunnel {
                    deck(0., top, -1.55, 3.2, 5.3);
                } else {
                    for sign in [-1., 1.] {
                        deck(6.6 * sign, top, -1.55, 2.8, 5.3);
                    }
                }
            }
            for sign in [-1., 1.] {
                deck(5.6 * sign, 3.8, 9.5, 4.8, 2.2);
                deck(4.4 * sign, 3.8, 6.2, 2.4, 4.4);
            }
            for sign in [-1., 1.] {
                for base in [0., 3.8] {
                    solids.push((5, [6.8 * sign, base, 6.2], [2.4, 3.8, 4.4], 0.));
                }
                solids.push((0, [1.49 * sign, if tunnel { 7.6 } else { 3.8 }, -1.55], [0.22, 2.78, 3.9], 0.));
            }
            let mut land = Land::read(&ground::bytes(&Ground {
                west: -20,
                north: -20,
                side: 41,
                height: &|_, _| 0.,
                flags: &|_, _| 0,
                sides: &[(0., 19.), (90., 19.), (180., 19.), (270., 19.)],
                solids: &solids,
            }))
            .expect("court");
            let top = [-3.1, 7.6, -5.8];
            let [x, z] = land.entrance(top);
            let foot = [x, 0., z];
            assert!((x + 6.8).abs() < 0.01 && (z - 9.15).abs() < 0.01, "{foot:?}");
            land.lead(x, z, 1.);
            let mut from = foot;
            for goal in [top, foot] {
                let mut guide = Guide::EMPTY;
                for step in 0..1000 {
                    let Some(next) = guide.walk(&land, from, goal, 0, RADIUS, 0.065, f64::from(step) * DT) else {
                        break;
                    };
                    assert!((next[1] - from[1]).abs() <= crate::land::STEP);
                    assert!(land.clear_at(next[0], next[2], next[1], RADIUS));
                    from = next;
                    if gap(place(goal), place(from)) < 0.25 && (goal[1] - from[1]).abs() < 0.01 {
                        break;
                    }
                }
                assert!(
                    gap(place(goal), place(from)) < 0.25 && (goal[1] - from[1]).abs() < 0.01,
                    "tunnel {tunnel} from {from:?} to {goal:?}"
                );
            }
        }
    }
}
