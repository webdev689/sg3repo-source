//! Player decisions and the physical contact required for squad recovery.
use super::{Action, Help, Mate, REACH, Run, Squad, State, apart, hypot};

impl Squad {
    // Revive, automatic rescue and the closing steps of a lift all need
    // contact at the actual deck height. A narrow gate can separate two
    // soldiers well within arm's reach, including on an upper walkway.
    pub(in crate::squad) fn aid_gap(&self, run: &Run, helper: u32, patient: u32) -> f64 {
        let (Some(from), Some(to)) = (self.place(run, helper), self.place(run, patient)) else {
            return f64::INFINITY;
        };
        let low = self.feet(run, helper).unwrap_or_default();
        let high = self.feet(run, patient).unwrap_or_default();
        let distance = hypot(&[apart(from, to), low - high]);
        if distance <= REACH && !Self::contact(run, [from[0], low, from[1]], [to[0], high, to[1]]) {
            return f64::INFINITY;
        }
        distance
    }

    pub(super) fn contact(run: &Run, [x, y, z]: [f64; 3], [tx, ty, tz]: [f64; 3]) -> bool {
        let start = [x, y + 0.75, z];
        let end = [tx, ty + 0.48, tz];
        let line = core::array::from_fn(|i| end[i] - start[i]);
        run.field_hit(start, line, 1.).is_none()
            && run.land.as_ref().is_none_or(|land| land.sees(&run.damage, start, end))
    }

    /// Whom the player can see to where they stand, and what they would do.
    pub(super) fn offers(&self, run: &Run) -> Option<(u32, Help)> {
        if !self.mates.iter().any(|mate| mate.fall.is_some())
            || self.down.is_some()
            || self.out
            || run.dead
            || run.player.motion.climbing()
            || run.laden()
            || run.stage.mounted
            || run.gunner.is_some()
            || run.held_slot(self.me)
            || run.patch.is_some()
            || run.blade.active()
            || matches!(run.action, Action::Frag | Action::Throw | Action::Orbitals)
        {
            return None;
        }
        let me = [run.player.x, run.player.z];
        let carried = |mate: &&Mate| {
            mate.fall.as_ref().is_some_and(|fall| fall.helper() == Some(self.me) && fall.state() != State::Revive)
        };
        if let Some(mate) = self.mates.iter().find(carried) {
            return Some((mate.slot, Help::Lower));
        }
        // A second casualty coming nearer must not restart a held revive on the wrong soldier.
        if let Some(mate) =
            self.mates.iter().find(|other| other.fall.is_some_and(|fall| fall.helper() == Some(self.me)))
        {
            return (!mate.out && self.aid_gap(run, self.me, mate.slot) <= REACH).then_some((mate.slot, Help::Revive));
        }
        let open = |mate: &&Mate| {
            !mate.out
                && mate.fall.as_ref().is_some_and(|fall| fall.helper().is_none())
                && self.aid_gap(run, self.me, mate.slot) <= REACH
        };
        let nearest = self.mates.iter().filter(open).min_by(|a, b| apart(a.at(), me).total_cmp(&apart(b.at(), me)));
        nearest.map(|mate| (mate.slot, if self.last_stand() { Help::Carry } else { Help::Revive }))
    }

    /// A deliberate lift is independent of the shared revive count. Claim the patient now, before
    /// another commander's turn or a medic can start treatment. Never steal a rescue in progress.
    pub(in crate::squad) fn lift_here(&mut self, run: &mut Run) {
        let Some((slot, Help::Carry | Help::Revive)) = self.offers(run) else { return };
        let (id, gap) = (self.me, self.aid_gap(run, self.me, slot));
        if self.fall_mut(slot).is_some_and(|fall| fall.lift(id, gap)) {
            self.release(slot);
            self.spent[id as usize] = true;
            run.cancel_burst();
        }
    }

    /// A tap is a single event even if the press and release fall between two simulation ticks.
    pub(in crate::squad) fn lower_here(&mut self, run: &mut Run) {
        let Some((slot, Help::Lower)) = self.offers(run) else { return };
        let id = self.me;
        if self.fall_mut(slot).is_some_and(|fall| fall.lower(id)) {
            self.spent[id as usize] = true;
        }
    }
}
