//! Footing on terrain, hulls and breakable panels. Walking and leaving a vehicle
//! must consult the same support surfaces on uneven ground.
use super::RADIUS;
use crate::land::BODY;
use crate::maths::max;
use crate::run::Run;

const STANCE: [(f64, f64); 5] = [(0., 0.), (RADIUS, 0.), (-RADIUS, 0.), (0., RADIUS), (0., -RADIUS)];

impl Run {
    /// The protective footprint applies only to obstacles. The continuous deck below is
    /// sampled under the centre of the stance, so approaching a slope never counts as a lip.
    pub(crate) fn support(&self, x: f64, z: f64) -> f64 {
        self.support_from(x, z, self.player.motion.height)
    }

    /// What is under a body whose soles are at `feet`. Only a mission's own ground has solids to walk beneath.
    pub(crate) fn support_from(&self, x: f64, z: f64, feet: f64) -> f64 {
        if let Some(land) = &self.land {
            return max(land.top(x, z, RADIUS, feet + BODY), self.roof_at(x, z, RADIUS, feet));
        }
        let mut highest = self.wall_at(x, z, RADIUS);
        for (dx, dz) in STANCE {
            highest = max(highest, self.cover_at(x + dx, z + dz));
        }
        max(highest, self.hull_at(x, z, RADIUS, feet))
    }

    /// One boot can still rest on the lip while the centre of the stance is over open ground.
    pub(crate) fn supporting_panel(&self) -> Option<crate::destruction::Bounds> {
        let me = self.player;
        self.damage
            .rails()
            .filter(|panel| STANCE.iter().any(|&(dx, dz)| panel.contains(me.x + dx, me.z + dz)))
            .max_by(|a, b| a.high.total_cmp(&b.high))
    }

    /// Use the hull's actual elevation all the way across it, including over uneven ground.
    fn roof_at(&self, x: f64, z: f64, pad: f64, feet: f64) -> f64 {
        self.vehicles
            .iter()
            .filter(|car| !car.overhead([x, z], feet) && car.covers(x, z, pad))
            .map(|car| car.y + car.frame.size()[1])
            .fold(f64::NEG_INFINITY, max)
    }

    pub(crate) fn surface(&self, x: f64, z: f64, feet: f64) -> f64 {
        if let Some(land) = &self.land {
            return max(land.top(x, z, 0., feet + BODY), self.roof_at(x, z, 0., feet));
        }
        max(self.cover_at(x, z), self.wall_at(x, z, 0.))
    }
}
