//! A working set of tiles around the action. Changing a solid or the terrain withdraws every tile that reads it
//! immediately. No path can follow an out-of-date floor while its replacement waits for a slice of simulation time.

use super::{Bounds, Collider, Rise, Terrain, TileMap};
use alloc::collections::VecDeque;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Ordering;

// Only compare validated (finite) geometry. Numeric order treats -0 and +0 alike, as Collider equality does.
fn order(left: &Collider, right: &Collider) -> Ordering {
    let key = |solid: &Collider| {
        let (kind, lower, upper) = match solid {
            Collider::Block(block) => (0, block.bottom, block.top),
            Collider::Trunk(block) => (1, block.bottom, block.top),
            Collider::Ramp(ramp) => (if ramp.rises == Rise::East { 2 } else { 3 }, ramp.low, ramp.high),
        };
        (kind, solid.footprint(), lower, upper)
    };
    key(left).partial_cmp(&key(right)).expect("validated coordinates are finite")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum State {
    Away,
    Changed,
    Waiting,
    Ready,
    Failed,
}

/// Owns one body's navigation surface. The active rectangle can move on every tick. Surviving work keeps its
/// position in the queue, so an often-changing door cannot starve the far end of a passage.
#[derive(Clone, Debug, PartialEq)]
pub struct Stream {
    map: TileMap,
    focus: Option<Bounds>,
    state: Vec<State>,
    queue: VecDeque<usize>,
    input: Vec<Collider>,
    colliders: Vec<Collider>,
    valid: bool,
}

impl Stream {
    /// Starts with no active tiles and no solids. A supplied bake has no matching geometry snapshot, so drop it.
    #[must_use]
    pub fn new(mut map: TileMap) -> Self {
        for index in 0..map.len() {
            map.invalidate(index);
        }
        Self {
            state: vec![State::Away; map.len()],
            map,
            focus: None,
            queue: VecDeque::new(),
            input: Vec::new(),
            colliders: Vec::new(),
            valid: true,
        }
    }

    /// Only clean, active tiles are visible.
    #[must_use]
    pub fn map(&self) -> &TileMap {
        &self.map
    }

    /// Bring in the tiles around an area, including their clearance margin, and release any no longer needed.
    /// The same set of tiles leaves both the bake and the pending work untouched.
    pub fn focus(&mut self, bounds: Bounds) {
        if self.focus == Some(bounds) {
            return;
        }
        let target = self.cover(bounds);
        if self.focus.and_then(|area| self.cover(area)) == target {
            return;
        }
        if let Some(previous) = self.focus {
            let mut incoming = self.map.affected(bounds).peekable();
            for index in self.map.affected(previous) {
                while incoming.next_if(|&next| next < index).is_some() {}
                if incoming.peek() != Some(&index) {
                    self.state[index] = State::Away;
                    self.map.invalidate(index);
                }
            }
            self.queue.retain(|&index| self.state[index] != State::Away);
        }
        self.focus = target.map(|_| bounds);
        for index in self.map.affected(bounds) {
            if self.state[index] == State::Away {
                self.request(index);
            }
        }
    }

    // First and last tile identify the entire rectangle. Motion within it must do constant work.
    fn cover(&self, bounds: Bounds) -> Option<(usize, usize)> {
        let mut tiles = self.map.affected(bounds);
        let first = tiles.next()?;
        let last = tiles.nth(tiles.len().saturating_sub(1)).unwrap_or(first);
        Some((first, last))
    }

    fn request(&mut self, index: usize) {
        self.map.invalidate(index);
        if !self.valid {
            self.state[index] = State::Failed;
        } else if self.state[index] != State::Waiting {
            self.state[index] = State::Waiting;
            self.queue.push_back(index);
        }
    }

    /// Call for each changed area of terrain, including the old extent of a crater filled back in.
    pub fn dirty(&mut self, bounds: Bounds) {
        for index in self.map.affected(bounds) {
            if self.state[index] != State::Away {
                self.request(index);
            }
        }
    }

    /// Supply the complete current snapshot, in any order. Identical solids count once, including for bake
    /// limits. A malformed snapshot closes the working set until a valid one arrives.
    pub fn sync(&mut self, colliders: &[Collider]) {
        if self.valid && self.input == colliders {
            return;
        }
        let valid = colliders.iter().all(|collider| self.map.valid_collider(collider));
        let reset = valid != self.valid;
        if reset {
            self.valid = valid;
            self.queue.clear();
            if let Some(focus) = self.focus {
                self.dirty(focus);
            }
        }
        if !valid {
            return;
        }

        // Keep input order for the usual unchanged tick. Reuse that allocation to sort only changed snapshots.
        let mut next = core::mem::take(&mut self.input);
        next.clear();
        next.extend_from_slice(colliders);
        next.sort_unstable_by(order);
        next.dedup();
        if !reset
            && let Some(focus) = self.focus
            && next != self.colliders
        {
            self.mark_changes(&next);
            // Append the batch in tile order independent of the order the colliders were supplied.
            for index in self.map.affected(focus) {
                if self.state[index] == State::Changed {
                    self.request(index);
                }
            }
        }
        self.input = core::mem::replace(&mut self.colliders, next);
        self.input.clear();
        self.input.extend_from_slice(colliders);
    }

    /// Scan both sorted sets for removals and additions, including both footprints of a moved solid.
    fn mark_changes(&mut self, new: &[Collider]) {
        let old = self.colliders.as_slice();
        for (list, other) in [(old, new), (new, old)] {
            let mut remaining = other.iter().peekable();
            for solid in list {
                while remaining.next_if(|entry| order(entry, solid).is_lt()).is_some() {}
                if remaining.next_if_eq(&solid).is_some() {
                    continue;
                }
                let [min_x, min_y, max_x, max_y] = solid.footprint();
                for index in self.map.affected(Bounds { min_x, min_y, max_x, max_y }) {
                    if matches!(self.state[index], State::Ready | State::Failed) {
                        self.state[index] = State::Changed;
                    }
                }
            }
        }
    }

    /// How many tiles still need a bake. A failed tile leaves this queue and stays closed.
    #[must_use]
    pub fn pending(&self) -> usize {
        self.queue.len()
    }

    /// The number of active tiles with invalid inputs. Repair the terrain and call `dirty` over the repaired
    /// area, or supply a corrected collider snapshot with `sync`, to schedule them again.
    #[must_use]
    pub fn failed(&self) -> usize {
        self.focus
            .map_or(0, |focus| self.map.affected(focus).filter(|&index| self.state[index] == State::Failed).count())
    }

    /// Try at most `budget` whole tiles and return the number tried. Use a fixed budget per simulation tick
    /// so different machines agree on the tick when a newly opened route first becomes usable.
    pub fn advance(&mut self, ground: &dyn Terrain, budget: usize) -> usize {
        let count = budget.min(self.pending());
        for _ in 0..count {
            let index = self.queue.pop_front().expect("count is at most the pending work");
            self.state[index] =
                if self.map.rebuild(index, ground, &self.colliders) { State::Ready } else { State::Failed };
        }
        count
    }
}
