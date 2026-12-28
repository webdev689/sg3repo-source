//! Count the defenders of this approach, including companions, and the enemies already engaging
//! them. A commander fighting elsewhere does not give this room a four-soldier wave.
use super::{Beat, Exit, Expedition, Point, Rank, Run, apart, visible};
use crate::sortie::level::LEVELS;
use crate::tables::Kind;

#[derive(Default, Clone, Copy, Debug)]
pub(super) struct Pressure {
    extra: u32,
    threats: u32,
    flankers: u32,
    heavy: bool,
}

impl Pressure {
    pub(super) fn at(run: &Run, from: Point) -> Self {
        let nearby = |at| apart(from, at) < 18. && visible(run, from, at);
        let origin = [from[0], run.floor(from[0], from[1]) + 1., from[1]];
        let present = run
            .afoot()
            .into_iter()
            .filter(|&(_, eye)| {
                apart(from, [eye[0], eye[2]]) < 18.
                    && run.land.as_ref().is_some_and(|land| land.sees(&run.damage, origin, eye))
            })
            .count();
        let mut pressure = Self { extra: present.saturating_sub(1) as u32, ..Self::default() };
        for foe in &run.host {
            if foe.hp <= 0. || !nearby([foe.x, foe.z]) {
                continue;
            }
            pressure.threats += if foe.rank == Rank::Boss { 5 } else { 1 };
            pressure.flankers += u32::from(foe.flicker.is_some());
            pressure.heavy |= foe.rank >= Rank::Major;
        }
        pressure
    }

    fn ranged_slot(&self, level: usize) -> bool {
        self.flankers < 1 + u32::from(self.extra == 3 && level >= 3)
    }

    // An elite takes one heavy place. A station scout may also claim
    // a beam, but only if that place is still free at contact.
    pub(super) fn reserve_elite(&mut self, job: &Expedition) -> Option<bool> {
        if self.heavy {
            return None;
        }
        let beam = job.site == 2 && self.ranged_slot(job.level);
        self.heavy = true;
        self.flankers += u32::from(beam);
        Some(beam)
    }

    pub(super) fn count(self, level: usize, beat: Beat, phase: Exit) -> u32 {
        let tier = LEVELS[level];
        let patrol = tier.patrol();
        let difficulty = level as u32;
        let target = match beat {
            Beat::Probe => patrol / 2 + difficulty + self.extra,
            Beat::Intercept => 1 + difficulty / 2 + self.extra,
            Beat::Relay => patrol + difficulty + self.extra,
            Beat::Roll => patrol + difficulty + 2 * self.extra,
            // A boss replaces the old miniboss and most of its pack. Its escort
            // should leave a player room to read the first lock and move aside.
            Beat::Recorder => 2 + difficulty + self.extra,
            Beat::Guardian => return 1,
            Beat::Rally => 1 + u32::from(self.extra > 0) + difficulty / 2,
            Beat::Extraction => patrol + self.extra + if phase == Exit::Closing { tier.clutch } else { 0 },
        };
        // Delay a crowded extraction, and thin a fresh order when the last wave is still alive.
        // The recorder itself always gets a slot if there is space in the mission.
        let room = (tier.pack + 1 + 2 * self.extra).saturating_sub(self.threats);
        target.min(room).max(u32::from(beat.boss()))
    }

    pub(super) fn interval(self, level: usize, closing: bool) -> f64 {
        let wait = [15., 13.5, 12., 11., 10.][level] - 0.5 * f64::from(self.extra);
        if closing { wait * 0.7 } else { wait }
    }

    /// Read ranks from the mission tables. The wreck has former crew among each advance,
    /// the mine sends a skitterling rush at the noisy relay, and the derelict has ranged cover.
    /// A second Flicker requires a full fire team on the highest two difficulties.
    pub(super) fn recruit(&mut self, job: &mut Expedition, beat: Beat, n: u32) -> (Kind, Rank, bool) {
        let tier = LEVELS[job.level];
        let draw = job.random.draw();
        let (base, rank) = tier.recruit(n, draw);
        let contract = job.incident.contract;
        let active = if contract.phase > 0 { contract.kind } else { 0 };
        // A machine attracts a different guard detail from a quiet survey.
        // Never add to the announced count or issue an extra heavy place.
        let rush = beat == Beat::Relay && (job.site == 1 || matches!(active, 2 | 3));
        let ranged = match beat {
            Beat::Recorder => job.level >= 2 || self.extra > 0,
            Beat::Extraction => job.level >= 3,
            Beat::Roll => job.site == 2 || job.level >= 2 && matches!(active, 5 | 6),
            Beat::Relay => active == 4 && job.level >= 2,
            Beat::Intercept => job.level >= 3 && self.extra > 0,
            _ => false,
        };
        if !rush
            && self.ranged_slot(job.level)
            && (n == 1 && ranged || n >= 3 && job.random.draw() < tier.flickers * if job.site == 2 { 3. } else { 1. })
        {
            self.flankers += 1;
            return (Kind::Husk, Rank::Minor, true);
        }

        let kind = match (beat, job.guardian, job.site) {
            (Beat::Recorder, 0, _) => Kind::Skitter,
            (Beat::Recorder, 1, _) if n.is_multiple_of(2) => Kind::Husk,
            (Beat::Recorder, 2, _) => Kind::Husk,
            (Beat::Recorder, _, _) => base,
            // Each shaft warning promises a real first drop. Heavier bodies follow on foot.
            (_, _, 1) if n == 0 => Kind::Skitter,
            (Beat::Intercept, _, _) if n == 0 => Kind::Husk,
            (Beat::Intercept, _, _) => Kind::Skitter,
            (Beat::Relay, _, _) if rush => Kind::Skitter,
            (Beat::Roll | Beat::Extraction, _, _) if matches!(active, 1 | 7) && n.is_multiple_of(2) => Kind::Husk,
            (Beat::Roll | Beat::Extraction, _, _) if matches!(active, 3 | 8) && n % 3 != 2 => Kind::Skitter,
            (_, _, 0) if n.is_multiple_of(3) => Kind::Husk,
            (_, _, 1) if rush || (beat == Beat::Probe && n < 4) => Kind::Skitter,
            (Beat::Roll | Beat::Extraction, _, 2) if n == 0 => Kind::Husk,
            _ => base,
        };
        let rank = match rank {
            _ if beat == Beat::Recorder && job.level == 0 => Rank::Lesser,
            Rank::Major if self.heavy || kind != Kind::Husk || beat.boss() => Rank::Minor,
            Rank::Major => {
                self.heavy = true;
                Rank::Major
            }
            _ => rank,
        };
        (kind, rank, false)
    }
}
