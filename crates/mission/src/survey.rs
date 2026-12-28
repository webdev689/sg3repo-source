//! Controls for the Operations survey. It keeps a private run on a moving patch of a region. Only the soldier and
//! their Panther advance, using the same tick, traversal, suspension, controls and seats as a deployed squad.
use crate::json::{Text, Writer};
use crate::land::Land;
use crate::stage::Stage;
use crate::tick::DT;
use crate::traversal::Motion;
use crate::vehicle::arms::Arms;
use crate::vehicle::crash::Ground;
use crate::vehicle::roam::Roam;
use crate::vehicle::seats::Chair;
use crate::vehicle::{Frame, Vehicle};
use crate::{Command, Held, Options, Profile, Run};
use alloc::string::String;

impl Run {
    /// The survey has no squad, campaign, expenditure or objectives.
    #[must_use]
    pub fn survey(land: Land, x: f64, z: f64) -> Self {
        let mut run = Self::new(Profile::new_file(), None, Options::default(), 1);
        run.stage = Stage { play: true, outside: true, ..Stage::default() };
        run.stand_on(land);
        run.survey_stand(x, z, run.floor(x, z));
        run
    }

    fn survey_stand(&mut self, x: f64, z: f64, feet: f64) {
        let me = &mut self.player;
        (me.x, me.y, me.z) = (x, feet + 1.61, z);
        (me.vx, me.vz) = (0., 0.);
        me.motion = Motion::standing(feet);
    }

    /// Place a called Panther only where the wheels have a way out and the driver can stand at the door.
    pub fn survey_panther(&mut self, x: f64, z: f64, yaw: f64) -> bool {
        if self.riding() || !Frame::Panther.gets_away(self, [x, z], yaw) {
            return false;
        }
        let mut car = Vehicle::new(1, Frame::Panther, None, [x, self.floor(x, z), z], yaw);
        car.roam = Some(Roam::new(Arms::Roof, 0));
        let ground = Ground::about(self, &car);
        car.rest(&ground);
        if ground.bump(&car, None).is_some() {
            return false;
        }
        let Some([by, feet, on]) = self.safe_exit(&car, Chair::Wheel) else { return false };
        self.vehicles.clear();
        self.vehicles.push(car);
        self.survey_stand(by, on, feet);
        self.survey_door();
        self.riding()
    }

    /// A single survey press requests a full use of the ordinary vehicle door.
    fn survey_door(&mut self) {
        if self.riding()
            && self.vehicles.first().is_some_and(|car| !car.stands_by() || self.safe_exit(car, Chair::Wheel).is_none())
        {
            return;
        }
        self.work_door(true, 1.);
        self.work_door(false, DT);
    }

    /// A frame can contain several ticks. A press applies once, and the driver's orbit is then carried by the hull.
    pub fn survey_motion(&mut self, held: &Held, look: [f64; 2], buttons: u32, ticks: u32) {
        (self.player.yaw, self.player.pitch) = (look[0], look[1]);
        self.options.steady = buttons & 128 != 0;
        if buttons & 4 != 0 {
            self.survey_door();
        } else if self.riding() {
            if buttons & 8 != 0 {
                self.vehicle_command(Command::Reload);
            }
        } else if buttons & 3 != 0 {
            self.request_traversal(if buttons & 1 != 0 { Command::Jump } else { Command::Crouch });
        }
        for _ in 0..ticks.min(12) {
            self.t += DT;
            self.motion(DT, held);
            self.events.clear();
            self.works.noises.clear();
        }
    }

    /// The same motion clip and vehicle pose the game's cameras and models receive. Leave the whole land out.
    #[must_use]
    pub fn survey_view(&self) -> String {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        let me = &self.player;
        out.open("", "{");
        out.number("t", self.t);
        out.number("walk", self.walk);
        out.flag("sprint", self.sprint);
        out.flag("driving", self.riding());
        out.number("stamina", me.stam / self.soldier.max_stamina());
        out.open("p", "{");
        for (key, value) in [
            ("x", me.x),
            ("y", me.y),
            ("z", me.z),
            ("yaw", me.yaw),
            ("pitch", me.pitch),
            ("bob", me.bob),
            ("vx", me.vx),
            ("vz", me.vz),
        ] {
            out.number(key, value);
        }
        me.motion.write(1, &mut out);
        out.close("}");
        self.write_door(&mut out);
        self.write_vehicles(&mut out);
        out.close("}");
        text.0
    }
}
