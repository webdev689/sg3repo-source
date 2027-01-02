//! What a mission wants done, for the AI commanders who do it themselves. Each kind of mission lists its own from the
//! same state that offers E to a player, so nothing can be listed here that a player could not do there.

use crate::extraction::Phase as Exit;
use crate::operation::Operation;
use crate::run::Run;
use alloc::vec::Vec;

/// A place where a mission wants somebody.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Chore {
    pub(crate) at: [f64; 2],
    /// How much further off than it is they take it to be, metres: what can wait costs more.
    pub(crate) cost: f64,
    /// How far from its middle there is room to stand, metres: a machine is as wide as that.
    pub(crate) clear: f64,
    /// It wants a soldier beside it, not their hands.
    pub(crate) watch: bool,
}

impl Chore {
    pub(crate) const fn at(at: [f64; 2], cost: f64) -> Self {
        Self { at, cost, clear: 0., watch: false }
    }

    pub(crate) const fn machine(at: [f64; 2], cost: f64) -> Self {
        Self { clear: 2.4, ..Self::at(at, cost) }
    }

    pub(crate) const fn watch(at: [f64; 2], cost: f64) -> Self {
        Self { clear: 2.4, watch: true, ..Self::at(at, cost) }
    }
}

impl Operation {
    /// Everything that wants the hands of the commander at a seat, and what they could use themselves if they `need`.
    pub(crate) fn chores(&self, run: &Run, seat: usize, needs: bool) -> Vec<Chore> {
        let mut list = match self {
            Self::Hold(hold) => hold.chores(run),
            Self::Sortie(sortie) => sortie.chores(seat, needs),
            Self::Conquest(_) => Vec::new(),
            Self::Expedition(site) => site.chores(),
        };
        // Hands with a cell in them do nothing else, and nobody starts on the army's errands on the way out.
        if !self.laden(seat)
            && matches!(self.exit().phase, Exit::Locked | Exit::Ready)
            && let Some(front) = &run.front
        {
            list.extend(front.chores());
        }
        list
    }

    /// What only goes on while somebody stays by it, and how near.
    pub(crate) fn guard(&self) -> Option<([f64; 2], f64)> {
        match self {
            Self::Sortie(sortie) => sortie.guard(),
            Self::Expedition(site) => site.guard(),
            _ => None,
        }
    }

    /// Where they stand ready with nothing to do with their hands.
    pub(crate) fn post(&self, here: [f64; 2]) -> Option<[f64; 2]> {
        let exit = self.exit();
        if exit.phase != Exit::Locked {
            return Some([exit.x, exit.z]);
        }
        match self {
            Self::Conquest(battle) => battle.relief_post(here, f64::INFINITY),
            Self::Hold(hold) => Some(hold.core()),
            Self::Sortie(sortie) => sortie.squad_objective(here),
            Self::Expedition(site) => site.squad_objective(),
        }
    }

    /// How far the work has got: one is a task done, a post taken, or the way out called. Of a machine held, two is all
    /// of its health.
    pub(crate) fn progress(&self) -> f64 {
        let part = match self {
            Self::Hold(hold) => hold.progress(),
            Self::Sortie(sortie) => sortie.progress(),
            Self::Conquest(battle) => f64::from(battle.held_posts().count_ones()),
            Self::Expedition(site) => site.progress(),
        };
        part + match self.exit().phase {
            Exit::Locked => 0.,
            Exit::Ready => 1.,
            Exit::Arriving | Exit::Closing | Exit::Gone => 2.,
        }
    }

    /// How far from there they go for what lies about, metres.
    pub(crate) fn roams(&self) -> f64 {
        match self {
            Self::Hold(hold) if hold.assault() || hold.nears() => 14.,
            Self::Conquest(_) => 20.,
            Self::Expedition(_) => 30.,
            _ => 45.,
        }
    }

    /// Whether what E does where they stand is what they would do. Calling the way out is a decision of its own.
    pub(crate) fn wants(&self, run: &Run, calls: bool, needs: bool) -> bool {
        match self {
            Self::Hold(hold) => hold.wants(run, calls),
            Self::Sortie(sortie) => sortie.wants(run, calls, needs),
            Self::Conquest(battle) => calls && battle.calling(run),
            Self::Expedition(site) => site.wants(run, calls),
        }
    }

    pub(crate) const fn laden(&self, seat: usize) -> bool {
        matches!(self, Self::Sortie(sortie) if sortie.laden(seat))
    }

    /// Whether E must be let go at a seat before it does more.
    pub(crate) fn done(&self, seat: usize) -> bool {
        match self {
            Self::Hold(hold) => hold.hands[seat].done(),
            Self::Sortie(sortie) => sortie.hands[seat].done(),
            Self::Conquest(battle) => battle.hands[seat].done(),
            Self::Expedition(site) => site.hands[seat].done(),
        }
    }

    /// The hands of whoever the run is played from, on what E does where they stand.
    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        match self {
            Self::Hold(hold) => hold.work(run, held, dt),
            Self::Sortie(sortie) => sortie.work(run, held, dt),
            Self::Conquest(conquest) => conquest.work(run, held, dt),
            Self::Expedition(expedition) => expedition.work(run, held, dt),
        }
    }
}
