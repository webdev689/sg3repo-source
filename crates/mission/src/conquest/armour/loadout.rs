//! The fitting belongs to the order. Blocked landing pads never draw from the combat RNG.
use super::{Armour, Conquest, Crew, Frame, Run, Side, Vehicle};
use crate::vehicle::arms::Arms;
use crate::vehicle::seats::Chair;

pub(crate) fn variant(frame: Frame, serial: u32) -> Arms {
    let choices: &[Arms] = match frame {
        Frame::Panther => &[Arms::Roof, Arms::Rack],
        Frame::Meerkat => &[Arms::Cannon, Arms::Autocannon, Arms::Launcher],
        Frame::Mastiff => &[Arms::Machine, Arms::Repeater, Arms::Siege, Arms::Salvo],
    };
    choices[serial as usize % choices.len()]
}

impl Armour {
    pub(in crate::conquest) fn set_roster(&mut self, seed: u32) {
        self.column.seed = seed;
    }
}

impl Conquest {
    pub(super) fn count_landing(&mut self, side: Side, frame: Frame) {
        self.armour.column.landed[side as usize][frame as usize] += 1;
    }

    pub(super) fn next_arms(&self, run: &Run, side: Side, frame: Frame) -> Arms {
        let incoming = self.armour.falls.iter().filter(|fall| fall.side == side && fall.arms.frame() == frame);
        if frame == Frame::Panther {
            // Keep an armed escort. A second hull can carry supplies while the escort is available.
            let active = self
                .armour
                .crews
                .iter()
                .filter(|crew| crew.side == side && crew.abandoned.is_none())
                .filter_map(|crew| run.vehicle(crew.id))
                .filter(|car| car.intact() && car.rounds()[0] > 0);
            let mut escort = false;
            for arms in active.filter_map(Vehicle::arms).chain(incoming.map(|fall| fall.arms)) {
                match arms {
                    Arms::Rack => return Arms::Roof,
                    Arms::Roof => escort = true,
                    _ => {}
                }
            }
            return variant(frame, u32::from(escort && self.theater.enabled));
        }
        let column = &self.armour.column;
        let count = column.landed[side as usize][frame as usize] + incoming.count() as u32;
        // Most battles have only one tank per side. Offset opposing rosters and rotate even the first wave.
        let serial = column.seed.wrapping_add(side as u32).wrapping_add(count);
        variant(frame, serial)
    }
}

impl Crew {
    /// Field crews keep running gear off the hull. Use the same seat bits as a called vehicle.
    pub(super) fn seats(&self, run: &Run, car: &Vehicle) -> u32 {
        if !car.intact() {
            return 0;
        }
        // A captured Panther can resume autonomous orders after its commander
        // leaves. The original crew's bailout flag stays set to prevent a second
        // dismount, even when the new side has taken over the controls.
        let commanded = run.gunners_pad(car.id).is_some();
        let autonomous = !self.out
            || (car.running && !commanded && self.abandoned.is_none() && self.empty.is_none() && run.t >= self.handoff);
        let mut seats = 0;
        if autonomous || commanded {
            seats |= 1 << Chair::Wheel as u32;
            if car.frame == Frame::Panther && !car.racked() && autonomous {
                seats |= 1 << Chair::Gun as u32;
            }
        }
        if car.frame == Frame::Panther {
            for (_, id, chair) in run.riders() {
                if id == car.id {
                    seats |= 1 << chair as u32;
                }
            }
        }
        seats
    }
}
