//! Juniper is a private three-post Conquest deployment. Its manifest specifies which hulls
//! are arriving and where. Crew orders, targeting, movement, armour and casualties remain
//! the ordinary mission tick. This adapter is absent from the shipped mission and room.
use super::{Fall, Frame, LANDS, Side};
use crate::faction::Impact;
use crate::json::{Text, Writer};
use crate::operation::Operation;
use crate::tables::Gun;
use crate::{Held, Input, Run};
use alloc::string::String;
use core::f64::consts::PI;

impl Run {
    /// Only called on the first tick of a freshly deployed review mission.
    fn survey_armour(&mut self) {
        let Some(Operation::Conquest(fight)) = self.operation.as_deref_mut() else { return };
        let roster = &mut fight.armour;
        // This supply column fields Panthers and Meerkats only. Keep the contested motor pool.
        roster.walkers = [true; 2];
        roster.escorts = [true; 2];
        roster.tanks = [true; 2];
        for (side, frame, x, z, at) in [
            (Side::Ours, Frame::Panther, -2.7, -8., -LANDS),
            (Side::Theirs, Frame::Panther, 2.7, -46., -LANDS),
            (Side::Theirs, Frame::Meerkat, -1.6, -58., 7.),
            (Side::Ours, Frame::Meerkat, 1.6, 14., 19.),
        ] {
            let yaw = if side == Side::Ours { 0. } else { PI };
            roster.falls.push(Fall { arms: frame.standard(), side, spot: [x, z], yaw, at });
        }
        self.gun = Some(Gun::Dorset);
        self.issue_primary(Gun::Dorset);
    }

    /// The survey owns the patrol pose. The mission owns every shot, hit, weapon cadence and reload.
    pub fn survey_fight(&mut self, x: f64, z: f64, yaw: f64, pitch: f64, fire: bool, ticks: u32) {
        let input =
            Input { held: Held { fire, ..Held::default() }, look: Some((yaw, pitch)), acts: alloc::vec::Vec::new() };
        for _ in 0..ticks.min(12) {
            if self.t == 0. {
                self.survey_armour();
            }
            let ground = self.floor(x, z);
            let me = &mut self.player;
            (me.x, me.z, me.y, me.motion.height) = (x, z, ground + 1.61, ground);
            self.tick(&input);
        }
    }

    /// A compact, read-only projection for the lighting study. Keep exact solver ray endpoints.
    #[must_use]
    pub fn survey_snapshot(&self) -> String {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        out.number("time", self.t);
        out.number("hp", self.player.hp);
        out.whole("kills", self.kills);
        out.flag("dead", self.dead);
        out.whole("ammo", self.rounds(Gun::Dorset).unwrap_or(0));
        out.text("action", self.action.name());
        out.number("act", self.act);
        if let Some(trace) = &self.trace {
            out.list(
                "trace",
                &[trace.x, trace.y, trace.z, trace.born, f64::from(trace.impact), f64::from(trace.organic)],
            );
        }
        if let Some(Operation::Conquest(fight)) = self.operation.as_deref() {
            out.open("troops", "[");
            for side in Side::BOTH {
                for actor in if side == Side::Ours { &fight.friends } else { &self.host } {
                    if actor.t < 0. {
                        continue;
                    }
                    let Some(gun) = actor.rifle else { continue };
                    let impact = match gun.impact {
                        Some(Impact::Body) => 2.,
                        Some(Impact::Surface) => 1.,
                        None => 0.,
                    };
                    out.list(
                        "",
                        &[
                            f64::from(actor.id),
                            f64::from(side == Side::Theirs),
                            actor.x,
                            actor.z,
                            actor.hp,
                            actor.full,
                            gun.facing,
                            gun.heading,
                            gun.step,
                            gun.fired.unwrap_or(-1.),
                            actor.field_hit.unwrap_or(-1.),
                            gun.launch[0],
                            gun.launch[1],
                            gun.launch[2],
                            gun.tracer[0],
                            gun.tracer[1],
                            gun.tracer[2],
                            impact,
                            actor.age,
                        ],
                    );
                }
            }
            out.close("]");
            out.open("hulls", "[");
            for car in &self.vehicles {
                let gun = car.turret;
                let [x, y, z] = car.muzzle();
                out.list(
                    "",
                    &[
                        f64::from(car.id),
                        f64::from(car.hostile),
                        car.x,
                        car.z,
                        car.hp,
                        car.full,
                        car.yaw,
                        gun.yaw,
                        (car.motion.travel[0] + car.motion.travel[1]) * 0.5,
                        gun.fired.unwrap_or(-1.),
                        car.struck.unwrap_or(-1.),
                        x,
                        y,
                        z,
                        gun.mark[0],
                        gun.mark[1],
                        gun.mark[2],
                        gun.pitch,
                        car.wrecked.unwrap_or(-1.),
                        car.motion.speed,
                        f64::from(car.frame == Frame::Meerkat),
                    ],
                );
            }
            out.close("]");
            out.open("shells", "[");
            for shell in &fight.armour.shells {
                shell.write(&mut out);
            }
            out.close("]");
        }
        out.close("}");
        text.0
    }
}
