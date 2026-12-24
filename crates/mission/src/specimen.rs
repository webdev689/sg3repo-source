//! First contact in the specimen gallery. A Flicker is a Husk for wounds,
//! kill credit and drops, with a distinct combat clock and voice.
use crate::Run;
use crate::flicker::Flicker;
use crate::parts::{Enemy, Stain};
use crate::rank::Rank;
use crate::tables::Kind;

impl Enemy {
    pub(crate) fn phased(&self) -> bool {
        self.flicker.as_ref().is_some_and(Flicker::invulnerable)
    }
}

impl Run {
    pub(crate) fn stage_specimen(&mut self) {
        let index = self.spawn(Kind::Husk, 11., 143., 0.);
        let foe = &mut self.host[index];
        foe.flicker = Some(Flicker::new(foe.id ^ 0xa831_f5b3, true));
        self.promote(index, Rank::Minor);
    }

    pub(crate) fn specimen_contact(&mut self) {
        let Some(foe) = self.host.iter().find(|foe| foe.flicker.is_some() && foe.hp > 0.) else {
            return;
        };
        if foe.hp == foe.full {
            self.enemy_sound("flickerIdle", foe.x, foe.z);
        }
        if self.note.as_ref().is_none_or(|note| note.tag.is_none() && self.t >= note.end) {
            self.venn("Flicker! Sidestep when the line goes solid.", 4.);
        }
    }

    /// A lethal hit must preserve the windup for the crystal shatter.
    pub(crate) fn lattice_hit(&mut self, index: usize, damage: f64, at: [f64; 3]) {
        let foe = &mut self.host[index];
        let before = foe.hp;
        foe.hurt = 0.16;
        if let Some(flicker) = &mut foe.flicker {
            foe.hp -= damage * flicker.multiplier() + if flicker.rupture(foe.rank) { 0.4 } else { 0. };
            if foe.hp > 0. {
                let cue = if flicker.hit(foe.rank) { "flickerStun" } else { "flickerHurt" };
                let (x, z) = (foe.x, foe.z);
                self.enemy_sound(cue, x, z);
            }
        } else {
            foe.hp -= damage;
        }
        self.report_damage(index, before, at, None);
    }

    pub(crate) fn lattice_down(&mut self, index: usize) {
        let foe = &mut self.host[index];
        let (kind, size, x, z, lift) = (foe.kind, foe.size(), foe.x, foe.z, foe.lift);
        let cue = if let Some(flicker) = &mut foe.flicker {
            flicker.die();
            "flickerDeath"
        } else if kind == Kind::Skitter {
            "skitterDown"
        } else if kind == Kind::Nest {
            "rupture"
        } else {
            "down"
        };
        self.enemy_sound(cue, x, z);
        self.stain(
            x,
            z,
            Stain::Ichor,
            match kind {
                Kind::Nest => 2.2,
                Kind::Husk => 1.02,
                _ => 0.58,
            },
        );
        self.burst([x, lift + size * 0.38, z], "#b43827", if kind == Kind::Nest { 40 } else { 14 }, 3.0);
    }
}
