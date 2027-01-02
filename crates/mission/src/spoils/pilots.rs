//! Pilots own their own searches, including when the sponsoring seat gives them orders.
//! A late player or Last Stand temporarily takes the controls, never the pilot's inventory.
use super::{Finds, TAKES};
use crate::haul::Supplies;
use crate::json::Value;
use crate::maths::hypot;
use crate::parts::Player;
use crate::run::Run;
use crate::soldier::Soldier;
use crate::squad::SEATS;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Pilot {
    seat: usize,
    progress: Option<(usize, f64, f64)>,
    issue: Supplies,
}

impl Finds {
    pub(crate) fn pilots(
        &mut self,
        raw: &Value,
        soldiers: &[Soldier],
        owners: &mut [usize],
        mut next: usize,
    ) -> Option<()> {
        let Some(rows) = raw.get("pilots") else { return Some(()) };
        let Value::Array(rows) = rows else { return None };
        if rows.len() != owners.len() || rows.len() > SEATS {
            return None;
        }
        for (pad, row) in rows.iter().enumerate() {
            if *row == Value::Null {
                continue;
            }
            if !matches!(row, Value::Object(_)) {
                return None;
            }
            soldiers.get(pad)?.role?;
            if owners[pad] != pad {
                owners[pad] = next;
                next += 1;
            }
            self.pilots[pad] = Some(Pilot { seat: owners[pad], progress: None, issue: Supplies::read(row) });
        }
        Some(())
    }

    pub(crate) fn issue(&self, pad: usize) -> Option<Supplies> {
        self.pilots[pad].map(|pilot| pilot.issue)
    }

    /// Whether a pack has a free cell.
    pub(crate) fn has_room(&self, pad: usize) -> bool {
        !self.packs[pad].full()
    }

    /// The nearest source they have not searched within `far` metres of a place, with where they stand at it: on the
    /// ground or this floor, and only while their pack has room for more.
    pub(crate) fn seek(
        &self,
        run: &Run,
        body: &Player,
        pad: usize,
        ([x, z], far): ([f64; 2], f64),
        skips: impl Fn(usize) -> bool,
    ) -> Option<(usize, [f64; 3])> {
        let (pilot, land) = (self.pilots[pad].filter(|_| self.has_room(pad))?, run.land.as_ref()?);
        let about = Player { x, z, ..*body };
        self.in_range(&about, far)
            .filter(|id| self.available(*id) && !skips(*id) && self.seats[pilot.seat].get(*id).is_none())
            .filter_map(|id| {
                let find = &self.all[id];
                let locked = find.cache == Some("vault") && self.seals != Some(3);
                if locked || hypot(&[find.x - x, find.z - z]) > far {
                    return None;
                }
                let y = match find.fixed {
                    Some(part) => find.exposed(land, part).then_some(part.y)?,
                    None => run.soil(find.x, find.z),
                };
                let rise = (y - body.motion.height).abs();
                let walks = rise < 1. || y < land.height(find.x, find.z) + crate::land::STEP;
                walks.then_some((hypot(&[find.x - body.x, find.z - body.z]) + rise * 3., id, [find.x, y, find.z]))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)))
            .map(|(_, id, at)| (id, at))
    }

    /// Spend a spare only after exhausting the original issue.
    pub(crate) fn spare_patch(&mut self, pad: usize) -> Option<u32> {
        self.consume(self.pilots[pad]?.seat, pad, "medkit", None)
    }

    /// The same exposure, reach, locks, opening time, stock, grid and stack rules as a
    /// human search. Interrupted work expires. A full pack leaves the remainder behind.
    pub(crate) fn gather(&mut self, run: &Run, body: &Player, pad: usize, look: bool, dt: f64) {
        let Some(mut pilot) = self.pilots[pad] else { return };
        let Pilot { seat, progress, .. } = pilot;
        if !look && progress.is_none() {
            return;
        }
        let Some(id) = self.near_from(run, body, seat, true) else {
            pilot.progress = None;
            self.pilots[pad] = Some(pilot);
            return;
        };
        let elapsed =
            progress.filter(|&(at, _, last)| at == id && run.t - last < 1.5 * dt).map_or(dt, |(_, age, _)| age + dt);
        pilot.progress = (elapsed < TAKES).then_some((id, elapsed, run.t));
        self.pilots[pad] = Some(pilot);
        if elapsed < TAKES {
            return;
        }
        self.open_source(run, body, pad, seat, id);
        let search = &mut self.seats[seat];
        if search.open.take() != Some((pad, id)) {
            return;
        }
        let Ok(index) = search.index(id) else { return };
        self.take_fitting(pad, seat, index, run.t, None);
    }

    pub(super) fn write_pilots(&self, out: &mut crate::json::Writer<'_>) {
        for (pad, pilot) in self.pilots.iter().enumerate() {
            if let Some((id, age, last)) = pilot.and_then(|one| one.progress) {
                out.whole("pilot", pad as u32);
                out.whole("search", id as u32);
                out.number("age", age);
                out.number("last", last);
            }
        }
    }
}
