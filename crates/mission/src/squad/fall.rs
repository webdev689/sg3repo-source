//! One of the squad going down, and whether that is the end of the mission: it is once nobody of the squad is on their
//! feet, unless an army fights beside them and a revive is left for one of its soldiers to bring somebody back with.

use super::{Mate, Squad};
use crate::Event;
use crate::parts::{Action, Player};
use crate::run::Run;
use alloc::vec::Vec;
use rules::recovery::Recovery;

impl Squad {
    /// Whether somebody could still bring one of them back with none of them on their feet.
    const fn saved(&self) -> bool {
        self.backed && !self.last_stand()
    }
}

impl Run {
    /// A squadmate goes down on recoverable ground and lets go of whoever they were helping.
    pub(super) fn drop_mate(&mut self, at: usize) {
        let Some((slot, [x, z])) = self.with_squad(|squad, run| {
            let slot = squad.mates[at].slot;
            squad.recover_inside(run, slot);
            let mate = &mut squad.mates[at];
            mate.fall = Some(Recovery::down());
            (mate.focus, mate.evacuate) = (None, false);
            (mate.errand, mate.action, mate.act, mate.aim) = (None, Action::Idle, 0., 0.);
            (mate.body.vx, mate.body.vz, mate.sprint) = (0., 0., false);
            let place = mate.at();
            squad.say(run.t, slot, "down");
            (slot, place)
        }) else {
            return;
        };
        self.count_fall(slot);
        self.enemy_sound("down", x, z);
        if self.soldiers().iter().all(|(_, up)| !up) && !self.squad.as_ref().is_some_and(|squad| squad.saved()) {
            self.wipe();
        }
    }

    /// The player's soldier is hurt to nothing: they go down, and with nobody left on their feet the mission is over.
    pub(crate) fn drop_player(&mut self) {
        self.recover_inside();
        self.blade = crate::blade::Blade::default();
        let t = self.t;
        match self.squad.as_mut().filter(|squad| squad.saved() || squad.mates.iter().any(Mate::up)) {
            Some(squad) => {
                squad.down = Some(Recovery::down());
                squad.say(t, squad.me, "down");
                self.cancel_burst();
                self.patch = None;
                self.put_by();
                self.service.owed = false;
                self.disarm();
                self.pose(Action::Idle);
                (self.player.vx, self.player.vz, self.sprint, self.aim) = (0., 0., false, 0.);
                self.lay_down();
            }
            None => {
                self.pose(Action::Idle);
                self.wipe();
            }
        }
        if let Some(slot) = self.squad.as_ref().map(|squad| squad.me) {
            self.count_fall(slot);
        }
    }

    /// Whether an army fights beside the squad from here on.
    pub(crate) fn back(&mut self, backed: bool) {
        if let Some(squad) = &mut self.squad {
            squad.backed = backed;
        }
    }

    /// Whoever of the squad is on the ground with nobody of it on them or on their way, while a revive is left.
    pub(crate) fn untended(&self) -> Vec<(u32, [f64; 2])> {
        let Some(squad) = self.squad.as_ref().filter(|squad| !squad.last_stand()) else { return Vec::new() };
        squad.untended(self)
    }

    /// One of the squad where they stand or lie.
    pub(crate) fn body(&self, slot: u32) -> Option<&Player> {
        let squad = self.squad.as_ref()?;
        if slot == squad.me { Some(&self.player) } else { squad.mate(slot).map(|mate| &mate.body) }
    }

    fn wipe(&mut self) {
        self.dead = true;
        self.events.push(Event::Defeat);
    }
}
