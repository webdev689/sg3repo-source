//! Armory points at the two edges of combat. The simulation keeps its own health units.

use crate::maths::max;
use crate::parts::Enemy;
use crate::tables::Kind;
use crate::{Event, Run};

/// The armory's points in one point of an enemy's health, whatever its rank.
fn points(foe: &Enemy) -> f64 {
    match foe.kind {
        Kind::Skitter => 24.,
        Kind::Bulwark => 950. / foe.base(),
        Kind::Husk | Kind::Nest => 20.,
        Kind::Soldier => 100. / 3.,
    }
}

pub(crate) fn mission_damage(foe: &Enemy, damage: f64) -> f64 {
    damage / points(foe)
}

impl Run {
    /// Report the actual loss after mitigation and cap it at the remaining health.
    /// Only player contacts call this, never the shared death or cleanup paths.
    pub(crate) fn report_damage(&mut self, index: usize, before: f64, at: [f64; 3], organ: Option<usize>) {
        let foe = &self.host[index];
        let loss = before - max(0., foe.hp);
        if loss <= 0. || foe.full <= 0. || self.mates_doing() {
            return;
        }
        let result = if foe.hp <= 0. {
            "kill"
        } else if let Some(part) = organ {
            if foe.parts[part] == 0. { "break" } else { "weak" }
        } else {
            "hit"
        };
        let amount = loss * points(foe);
        let [x, y, z] = at;
        self.events.push(Event::Damage { id: foe.id, born: self.t, x, y, z, amount, result });
    }
}
