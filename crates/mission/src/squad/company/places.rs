//! Where everyone on a mission is, for a page to draw them easing to a place its run had them elsewhere than.

use crate::run::Run;
use alloc::vec::Vec;

/// A soldier by pad, or an enemy by its id.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Whom {
    Soldier(u32),
    Foe(u32),
}

/// Where one of them is: east, up, south and the way they face, an enemy's always 0.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Place {
    pub whom: Whom,
    pub at: [f64; 4],
}

impl Run {
    /// Everyone there is.
    #[must_use]
    pub fn places(&self) -> Vec<Place> {
        let mut all = Vec::new();
        if let Some(squad) = &self.squad {
            let bodies = squad.mates.iter().map(|mate| (mate.slot, &mate.body)).chain([(squad.me, &self.player)]);
            all.extend(
                bodies.map(|(pad, body)| Place { whom: Whom::Soldier(pad), at: [body.x, body.y, body.z, body.yaw] }),
            );
        }
        all.extend(self.host.iter().map(|foe| Place { whom: Whom::Foe(foe.id), at: [foe.x, 0., foe.z, 0.] }));
        all
    }

    /// The run with some of them this far off where they are, while `read` lasts.
    pub fn eased<T>(&mut self, off: &[Place], read: impl FnOnce(&mut Self) -> T) -> T {
        let before = self.places();
        self.set(off, |at, by| at + by);
        let done = read(self);
        self.set(&before, |_, at| at);
        done
    }

    fn set(&mut self, places: &[Place], put: impl Fn(f64, f64) -> f64) {
        for &Place { whom, at: [x, y, z, yaw] } in places {
            let body = match whom {
                Whom::Foe(id) => {
                    if let Some(foe) = self.host.iter_mut().find(|foe| foe.id == id) {
                        (foe.x, foe.z) = (put(foe.x, x), put(foe.z, z));
                    }
                    continue;
                }
                Whom::Soldier(pad) => match &mut self.squad {
                    Some(squad) if squad.me != pad => squad.mates.iter_mut().find(|mate| mate.slot == pad),
                    _ => None,
                }
                .map_or(&mut self.player, |mate| &mut mate.body),
            };
            (body.x, body.y, body.z, body.yaw) = (put(body.x, x), put(body.y, y), put(body.z, z), put(body.yaw, yaw));
        }
    }
}
