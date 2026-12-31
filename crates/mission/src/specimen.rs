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

    // Only the authored roof breach admits a flyer into the wreck. Leave
    // the archive patrol, drills and generated interiors alone.
    pub(crate) fn ossuary_contact(&mut self) {
        let index = self.hatch(Kind::Skitter, Rank::Minor, -18., 7., 0.);
        let deck = self.footing(-18., 7.);
        let foe = &mut self.host[index];
        foe.shrike = Some(crate::shrike::Shrike::new(0));
        foe.lift = deck + 6.2;
        foe.cool = 1.65;
        self.promote(index, Rank::Minor);
        if self.note.as_ref().is_none_or(|note| self.t >= note.end) {
            self.venn("Shrike overhead! Shoot while it charges or keep moving.", 3.2);
        }
    }

    pub(crate) fn specimen_contact(&mut self) {
        let Some(foe) = self.host.iter().find(|foe| foe.flicker.is_some() && foe.hp > 0.) else {
            return;
        };
        if foe.hp == foe.full {
            self.enemy_sound("flickerIdle", foe.x, foe.z);
        }
        if self.note.as_ref().is_none_or(|note| self.t >= note.end) {
            self.venn("Flicker up ahead. Watch where that beam stops.", 4.);
        }
    }

    /// A lethal hit must preserve the windup for the crystal shatter.
    pub(crate) fn lattice_hit(&mut self, index: usize, damage: f64, at: [f64; 3]) {
        let before = self.host[index].hp;
        self.host[index].field_hit = None;
        let foe = &mut self.host[index];
        if foe.kind == Kind::Husk && foe.flicker.is_none() && damage >= 0.8 {
            let tall = (at[1] - foe.lift) / foe.kind.size();
            let across = (at[0] - foe.x) * libm::cos(self.player.yaw) + (at[2] - foe.z) * libm::sin(self.player.yaw);
            if (0.38..0.81).contains(&tall) && across.abs() > 0.24 {
                foe.intent.disabled |= 1;
            }
            if (0.0..0.36).contains(&tall) {
                foe.intent.disabled |= 2;
            }
        }
        self.wound_lattice(index, damage);
        self.report_damage(index, before, at, None);
    }

    /// Army fire can interrupt a Flicker without earning a commander's damage credit.
    pub(crate) fn faction_hit(&mut self, index: usize, amount: f64) {
        let foe = &self.host[index];
        // A camp, a room nest or a boss remains the squad's responsibility.
        if !matches!(foe.kind, Kind::Husk | Kind::Skitter)
            || foe.hp <= 0.
            || foe.t < 0.
            || foe.phased()
            || foe.ordeal.gone.is_some()
            || amount <= 0.
        {
            return;
        }
        self.host[index].field_hit = Some(self.t);
        self.wound_lattice(index, amount);
        if self.host[index].hp <= 0. {
            let tally = (self.kills, self.chain, self.last_kill);
            self.fell(index);
            (self.kills, self.chain, self.last_kill) = tally;
        }
    }

    fn wound_lattice(&mut self, index: usize, damage: f64) {
        let foe = &mut self.host[index];
        let damage = if foe.intent.protected > self.t { damage * 0.55 } else { damage };
        foe.hurt = 0.16;
        if let Some(wing) = &mut foe.shrike {
            foe.hp -= damage;
            if foe.hp > 0. && wing.hit() {
                foe.status = crate::parts::Status::Idle;
                let at = (foe.x, foe.z);
                self.enemy_voice("shrikeStun", "flickerStun", at.0, at.1);
            }
        } else if let Some(flicker) = &mut foe.flicker {
            foe.hp -= damage * flicker.multiplier() + if flicker.rupture(foe.rank) { 0.4 } else { 0. };
            if foe.hp > 0. {
                let cue = if flicker.hit(foe.rank) { "flickerStun" } else { "flickerHurt" };
                let (x, z) = (foe.x, foe.z);
                self.enemy_sound(cue, x, z);
            }
        } else {
            foe.hp -= damage;
        }
    }

    pub(crate) fn lattice_down(&mut self, index: usize) {
        let foe = &mut self.host[index];
        let (kind, size, x, z, lift) = (foe.kind, foe.size(), foe.x, foe.z, foe.lift);
        if let Some(wing) = &mut foe.shrike {
            wing.die();
            self.enemy_voice("shrikeDown", "skitterDown", x, z);
            self.burst([x, lift + 0.43, z], "#b43827", 14, 3.);
            return;
        }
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
        // Mark.level carries the rise above the terrain, even for a page joining after
        // this body has left the roster. A collapsed floor must not paint the street below.
        if let (Some(land), Some(mark)) = (&self.land, self.marks.last_mut()) {
            let rise = lift - land.height(x, z);
            if rise > 0.05 {
                mark.level = rise;
            }
        }
        self.burst([x, lift + size * 0.38, z], "#b43827", if kind == Kind::Nest { 40 } else { 14 }, 3.0);
    }
}
