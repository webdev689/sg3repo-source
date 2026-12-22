//! Fly the opening on the same sticks and commands available to the recruit.
use super::{Command, Held, Pilot, clip};
use crate::rescue::{HALE, Phase, SHELTER};

impl Pilot {
    fn rescue(&mut self) -> Held {
        let mut held = Held::default();
        match self.run.rescue.map(|rescue| rescue.phase()) {
            Some(Phase::Find) if self.run.near(HALE.0, HALE.1) > 1.25 => {
                held = self.drive(HALE.0, HALE.1, false);
            }
            Some(Phase::Carry) if self.run.near(SHELTER.0, SHELTER.1) > 0.85 => {
                let dist = self.run.near(SHELTER.0, SHELTER.1);
                held.x = (SHELTER.0 - self.run.player.x) / dist;
                held.z = (self.run.player.z - SHELTER.1) / dist;
            }
            Some(Phase::Find | Phase::Carry) => self.command(Command::Use),
            Some(Phase::Aid | Phase::Revive) => held.interact = true,
            _ => {}
        }
        held
    }

    pub(super) fn search(&mut self) -> Held {
        if self.run.rescuing() {
            return self.rescue();
        }
        let me = self.run.player;
        if me.z > 429.9 {
            // Clear the crash seat before cutting back into the aisle.
            return self.drive(-1.4, 429., false);
        }
        if me.z > 305.6 {
            return self.march();
        }
        if self.run.rack_closed() {
            // Settle opposite the cracked seam. Wait here for the actual explosion.
            let held = self.approach(304., 0., -0.18);
            if (me.z - 304.).abs() < 0.05
                && me.yaw.abs() < 0.01
                && (me.pitch + 0.18).abs() < 0.01
                && self.run.can_frag()
            {
                self.command(Command::Frag);
            }
            return held;
        }
        // Keep the vent crossing in view while sidestepping to the second mount on the left.
        let mut held = self.approach(296.2, 0., -0.055);
        if let Some(arrived) = self.run.scout_at {
            held.x = clip(-1.96 - me.x);
            if self.run.t - arrived >= 5.6 && self.run.near(-1.96, 296.2) < 0.2 {
                self.command(Command::Use);
                self.first = self.run.gun;
            }
        }
        held
    }
}
