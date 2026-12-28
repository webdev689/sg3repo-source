//! Orders are derived from the chart. Only the authoritative room advances them.
//! A site action carries its own id so a held key cannot pay for a different task.
use super::{Exit, Expedition, Point, REACH, Run, Use, Writer, encounters::Beat};
use crate::maths::{hypot, max, min};

const OUTBREAK_GAPS: [f64; 5] = [52., 46., 40., 35., 30.];

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Contract {
    pub(super) kind: u8,
    pub(super) phase: u8,
    mask: u8,
    power: u8,
    survivor: bool,
    clock: f64,
    progress: f64,
    flood: f64,
    leak: Option<Point>,
    loss: f64,
    seen: usize,
    lower: [Option<Point>; 2],
    started: bool,
    hazard: u8,
}
impl Contract {
    pub(super) fn plan(seed: u32, panel: Option<Point>) -> Self {
        let kind = if seed < 109 || panel.is_none() {
            0
        } else {
            [1, 3, 4, 2, 2, 1, 5, 5, 6, 6, 8, 7, 7, 7, 8, 0, 0, 0][((seed - 109) % 18) as usize]
        };
        Self { kind, ..Self::default() }
    }
}
pub(super) const fn seconds(action: u8) -> f64 {
    match action {
        5 | 6 | 11 | 12 | 20 | 21 => 1.4,
        25 | 26 | 28 | 29 | 30 => 3.,
        32 => 4.,
        _ => 2.,
    }
}
fn at(out: &mut Writer<'_>, key: &str, [x, z]: Point) {
    out.open(key, "{");
    out.number("x", x);
    out.number("z", z);
    out.close("}");
}
type Task = (u8, Point);
fn distance(a: Point, b: Point) -> f64 {
    hypot(&[a[0] - b[0], a[1] - b[1]])
}

impl Expedition {
    // A shared list drives prompts, the wrist and objective projection. Side tasks
    // are only available after entry. No required point uses a guessed offset.
    fn tasks(&self) -> [Option<Task>; 3] {
        let order = self.incident.contract;
        let panel = self.incident.panel.unwrap_or(self.relay);
        let mut list = [None; 3];
        let mut push = |id, point| {
            if let Some(slot) = list.iter_mut().find(|spot| spot.is_none()) {
                *slot = Some((id, point));
            }
        };
        match (order.kind, order.phase) {
            (1, 0) => push(1, self.relay),
            (1, 1) => push(2, self.roll),
            (1, 2) => push(3, [self.roll[0] - 4. + 8. * order.progress, self.roll[1]]),
            (1, 3) => push(4, self.release),
            (2, 0) => {
                push(5, self.relay);
                push(6, panel);
            }
            (2, 1) => push(7, if order.mask == 1 { self.release } else { self.roll }),
            (2, 2) => push(8, self.recorder),
            (3, 0) => push(9, panel),
            (3, 1) => push(10, self.roll),
            (3, 2) => push(11, self.recorder),
            (4, 0) => {
                push(12, self.relay);
                push(13, panel);
            }
            (4, 1) => push(14, self.release),
            (4, 2) => push(15, self.roll),
            (5, 0..=2) => {
                for (i, spot) in [self.relay, panel, self.roll].into_iter().enumerate() {
                    if order.mask & (1 << i) == 0 {
                        push(16 + i as u8, spot);
                    }
                }
            }
            (5, 3) => push(19, self.recorder),
            (6, 0) => push(20, self.relay),
            (6, 1) => push(21, self.release),
            (6, 2) => push(22, self.recorder),
            (7, 0..=2) => {
                for (i, spot) in [self.roll, self.release, panel].into_iter().enumerate() {
                    if order.mask & (1 << i) == 0 {
                        push(23 + i as u8, spot);
                    }
                }
            }
            (7, 3) => push(26, self.relay),
            (8, 0) => push(27, self.relay),
            (8, 1..=2) => push(27 + order.phase, order.lower[usize::from(order.phase - 1)].unwrap_or(self.roll)),
            (8, 3) => push(30, self.recorder),
            _ => {}
        }
        list
    }
    fn rescue_point(&self) -> Option<Point> {
        let order = self.incident.contract;
        if order.survivor || order.phase == 0 || !matches!(self.exit.phase, Exit::Locked | Exit::Ready) {
            return None;
        }
        let spot = if order.kind == 6 { self.roll } else { self.incident.panel? };
        if self.tasks().into_iter().flatten().any(|(_, a)| a == spot) {
            return None;
        }
        Some(spot)
    }
    pub(super) fn contract_offer(&self, run: &Run) -> Option<u8> {
        let near = |spot| run.drop_range(spot, REACH) < REACH;
        let freight = || (self.powered && !self.shortcut && near(self.release)).then_some(33);
        // A teammate on the pad can call while the rest of the crew is still crossing freight.
        if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
            return freight();
        }
        if !matches!(self.exit.phase, Exit::Locked | Exit::Ready) {
            return None;
        }
        let order = self.incident.contract;
        for (id, spot) in self.tasks().into_iter().flatten() {
            if near(spot) {
                return (id != 3).then_some(id);
            }
        }
        if self.rescue_point().is_some_and(near) {
            return Some(32);
        }
        if order.loss > 0. && (near(self.relay) || near(self.release)) {
            return Some(31);
        }
        if order.phase > 0 && order.power == 0 && self.exit.phase == Exit::Locked {
            if near(self.relay) {
                return Some(12);
            }
            if self.incident.panel.is_some_and(near) {
                return Some(13);
            }
        }
        freight()
    }
    fn intake_on(&mut self, run: &mut Run) {
        if !self.powered {
            self.powered = true;
            self.incident.intake = true;
            self.doors[0].open(run);
        }
    }
    fn access_case(&mut self, run: &mut Run) {
        if !self.incident.copied {
            self.incident.copied = true;
            self.doors[1].open(run);
            self.warn(run, self.roll, Beat::Roll);
        }
    }
    fn energise(&mut self, run: &mut Run, action: u8) {
        if action == 12 {
            self.incident.contract.power = 1;
            self.pay_load(run, 35);
            run.leave_crate(self.relay);
        } else {
            self.incident.contract.power = 2;
            self.incident.isolated = true;
            self.exit.hasten(0.67);
        }
    }
    fn complete_site(&mut self, run: &mut Run) {
        self.access_case(run);
        if self.exit.phase == Exit::Locked {
            self.exit.unlock();
            if !self.incident.isolated && self.incident.trip.is_none() {
                self.incident.trip = Some(self.t);
            }
            self.start_return(run);
        }
    }
    pub(super) fn contract_act(&mut self, run: &mut Run, action: u8) {
        let prev = self.incident.contract;
        run.sound_at("lock", run.player.x, run.player.z);
        match action {
            31 => {
                self.incident.contract.loss = 0.;
                return;
            }
            32 => {
                self.incident.contract.survivor = true;
                self.exit.hasten(0.85);
                run.sound_at("supply", run.player.x, run.player.z);
                return;
            }
            33 => {
                self.freight(run);
                return;
            }
            12 | 13 => {
                self.energise(run, action);
                if prev.phase > 0 {
                    return;
                }
            }
            5 | 6 => self.incident.contract.mask = 1 << (action - 5),
            16..=18 => self.incident.contract.mask |= 1 << (action - 16),
            23..=25 => self.incident.contract.mask |= 1 << (action - 23),
            _ => {}
        }
        self.incident.contract.phase += 1;
        self.incident.contract.progress = 0.;
        self.intake_on(run);
        match action {
            1 | 5 | 6 | 9 | 12 | 13 | 20 | 27 => self.warn(run, [run.player.x, run.player.z], Beat::Relay),
            2 | 10 => {
                self.freight(run);
                self.incident.trip = Some(self.t);
                run.sound_at("alarm", self.roll[0], self.roll[1]);
                if action == 10 {
                    self.access_case(run);
                }
            }
            4 => {
                self.pay_load(run, 60);
                self.complete_site(run);
            }
            7 | 21 => self.access_case(run),
            8 | 11 | 15 | 19 | 22 | 26 => self.complete_site(run),
            14 => {
                self.incident.contract.loss = 0.;
                self.freight(run);
            }
            16..=18 | 23..=25 => {
                if self.incident.contract.mask == 7 {
                    self.access_case(run);
                }
            }
            28..=30 => {
                self.pay_load(run, 40 * u32::from(action - 27));
                if action == 28 {
                    self.complete_site(run);
                }
                if action > 28 {
                    self.warn(run, [run.player.x, run.player.z], Beat::Recorder);
                }
            }
            _ => {}
        }
    }
    fn pay_load(&mut self, run: &mut Run, count: u32) {
        if run.pack_pad().is_some_and(|pad| self.finds.pocket(run.seat, pad, count)) {
            run.sound_at("supply", run.player.x, run.player.z);
        } else {
            run.leave_crate([run.player.x, run.player.z]);
        }
    }
    pub(super) fn contract_tick(&mut self, run: &mut Run, dt: f64) {
        let mut order = self.incident.contract;
        if order.kind == 0 {
            return;
        }
        if !order.started {
            order.started = true;
            if matches!(order.kind, 5 | 7) {
                self.intake_on(run);
            }
        }
        if order.kind == 8 && order.phase > 0 && order.lower[0].is_none() {
            // Choose two real rooms in descending deck order. The sealed
            // recorder is excluded, as are all rooms behind its gate.
            let mut lows = [(f64::INFINITY, self.roll); 2];
            if let Some(land) = &run.land {
                let home = land.road([self.exit.x, self.exit.z], land.step * 1.5);
                for room in &self.rooms {
                    let [x, z] = room.at;
                    if [self.relay, self.recorder, [self.exit.x, self.exit.z]].contains(&room.at)
                        || Some(room.at) == self.incident.panel
                        || land.by_road(&home, room.at).is_infinite()
                    {
                        continue;
                    }
                    let h = land.height(x, z);
                    if h < lows[0].0 {
                        lows[1] = lows[0];
                        lows[0] = (h, room.at);
                    } else if h < lows[1].0 {
                        lows[1] = (h, room.at);
                    }
                }
            }
            order.lower = [Some(if lows[1].0.is_finite() { lows[1].1 } else { self.release }), Some(lows[0].1)];
        }
        if order.kind == 1 && order.phase == 2 {
            let target = [self.roll[0] - 4. + 8. * order.progress, self.roll[1]];
            if run.at_station(target, 4.5, None).is_some() {
                order.progress = min(order.progress + dt / 10., 1.);
                if order.progress >= 1. {
                    order.phase = 3;
                    run.sound_at("hatchDrag", self.roll[0], self.roll[1]);
                }
            }
        }
        if order.kind == 2 {
            let goal = if order.phase == 1 { 1. } else { 0. };
            order.flood += (goal - order.flood).clamp(-dt / 6., dt / 6.);
        }
        if order.kind == 7 && order.phase < 3 && order.hazard < 3 {
            order.clock += dt;
            let gap = OUTBREAK_GAPS[self.level];
            if order.clock >= gap {
                order.hazard += 1;
                order.clock -= gap;
                if order.mask & (1 << (order.hazard - 1)) == 0 {
                    self.warn(
                        run,
                        [self.roll, self.release, self.incident.panel.unwrap_or(self.relay)]
                            [usize::from(order.hazard - 1)],
                        Beat::Probe,
                    );
                    self.start_return(run);
                }
            }
        }
        if self.site == 2 {
            order.loss = max(order.loss - dt, 0.);
            if let Some(land) = &run.land {
                if let Some(spot) = land.field.broken_pane(order.seen) {
                    order.leak = Some(spot);
                    order.loss = 20.;
                }
                order.seen = land.field.broken();
            }
            if order.loss == 20.
                && let Some([x, z]) = order.leak
            {
                run.sound_at("ventEast", x, z);
            }
        }
        self.incident.contract = order;
    }
    pub(super) fn contract_footing(&self, at: Point, pace: f64) -> (f64, f64) {
        let order = self.incident.contract;
        if order.kind == 2 {
            let pool = if order.mask == 1 { self.roll } else { self.release };
            if distance(at, pool) < 10. {
                return (pace * (1. - 0.39 * order.flood), 0.);
            }
            if distance(at, self.relay) < 9. {
                return (pace * (0.65 + 0.35 * order.flood), 0.);
            }
        }
        if order.loss > 0.
            && let Some(spot) = order.leak
        {
            let wind = max(1. - distance(spot, at) / 15., 0.) * (order.loss / 20.);
            return (pace * (1. - 0.22 * wind), 1.6 * wind * (spot[0] - at[0]).clamp(-1., 1.));
        }
        (pace, 0.)
    }
    pub(super) fn write_contract(&self, out: &mut Writer<'_>, offer: Option<Use>, _run: &Run) {
        let order = self.incident.contract;
        if order.kind == 0 {
            return;
        }
        let home = (0, [self.exit.x, self.exit.z]);
        let tasks = self.tasks();
        let mut pending = tasks.into_iter().flatten();
        let first = pending.next().unwrap_or(home);
        let (main, other) = if self.exit.phase == Exit::Ready && first.0 != 0 {
            (home, Some(first))
        } else if self.exit.phase != Exit::Locked {
            (home, None)
        } else {
            (first, pending.next())
        };
        out.open("contract", "{");
        for (name, value) in [
            ("kind", order.kind),
            ("phase", order.phase),
            ("mask", order.mask),
            ("power", order.power),
            ("action", main.0),
            ("alternative", other.map_or(0, |a| a.0)),
            ("offered", if let Some(Use::Site(id)) = offer { id } else { 0 }),
            ("depth", if order.kind == 8 { order.phase.saturating_sub(1) } else { 0 }),
        ] {
            out.number(name, f64::from(value));
        }
        at(out, "objective", main.1);
        if let Some(task) = other {
            at(out, "other", task.1);
        }
        if let Some(spot) = self.rescue_point() {
            at(out, "rescue", spot);
        }
        if let Some(spot) = order.leak {
            at(out, "leak", spot);
        }
        out.flag("survivor", order.survivor);
        out.flag("completed", self.exit.phase != Exit::Locked);
        out.number("loss", order.loss);
        out.number("progress", order.progress);
        out.number("flood", order.flood);
        // A sealed opening keeps its slot in the schedule but cannot trigger an outbreak.
        let next = (order.hazard..3).find(|i| order.kind == 7 && order.mask & (1 << i) == 0);
        let clock = next.map_or(0., |i| OUTBREAK_GAPS[self.level] * f64::from(i + 1 - order.hazard) - order.clock);
        out.number("clock", max(clock, 0.));
        out.close("}");
    }
}
