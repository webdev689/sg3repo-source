//! Heat and blast on the faces visible at the instant of impact. A row that gives way
//! still shields the next one from this hit. Candidate order is the region's registration order.
use super::{Field, Part};
use crate::destruction::blast_force;
use crate::maths::{hypot, max};
use alloc::vec::Vec;

impl Field {
    fn exposed(&self, id: usize, part: Part, from: [f64; 3]) -> bool {
        // Stop just before the shared edge of touching pieces.
        self.nearest(from, part.to_surface(from), 1. - 1e-7).is_none_or(|(other, _)| other == id)
    }

    /// Heat on loose fittings and cover, at most one hit per part each fifth of a second.
    pub(crate) fn melt(&mut self, at: [f64; 3], reach: f64, now: f64) -> Vec<([f64; 3], bool)> {
        let mut hits = Vec::new();
        for (id, part) in self.near(at[0], at[2], reach) {
            if part.kind.breaks() && now - part.state.at >= 0.19 && part.gap(at) < reach && self.exposed(id, part, at) {
                let line = part.to_surface(at);
                hits.push((id, core::array::from_fn(|i| at[i] + line[i])));
            }
        }
        for &(id, hit) in &hits {
            self.strike(id, 1, now, [0., 0.], hit);
        }
        if !hits.is_empty() {
            self.rest_rails(now);
        }
        hits.into_iter().map(|(id, hit)| (hit, !self.stands(id))).collect()
    }

    /// Fuel is stuck to a specific surface. Multiple burning patches share its heat clock.
    pub(crate) fn burn(&mut self, id: usize, at: [f64; 3], now: f64) -> Option<bool> {
        let part = self.parts[id];
        if !part.kind.breaks() || !self.stands(id) || now - part.state.at < 0.49 {
            return None;
        }
        self.strike(id, 1, now, [0., 0.], at);
        if !self.stands(id) {
            self.rest_rails(now);
        }
        Some(!self.stands(id))
    }

    /// A direct hit already has its own force, even where the shock wave would be weaker.
    pub(super) fn pressure(
        &mut self,
        hit: [f64; 3],
        source: [f64; 3],
        radius: f64,
        direct: Option<usize>,
        at: f64,
    ) -> Vec<usize> {
        let mut exposed = Vec::new();
        for (id, part) in self.near(hit[0], hit[2], radius + 1e-7) {
            if !part.kind.breaks() || direct == Some(id) {
                continue;
            }
            let gap = part.gap(hit);
            if gap > radius || !self.exposed(id, part, source) {
                continue;
            }
            let line: [f64; 3] = core::array::from_fn(|i| part.centre[i] - source[i]);
            let norm = max(0.01, hypot(&line));
            exposed.push((id, blast_force(gap, radius), [line[0] / norm, line[2] / norm]));
        }
        for &(id, force, towards) in &exposed {
            self.strike(id, force, at, towards, hit);
        }
        exposed.into_iter().map(|(id, ..)| id).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::Field;
    use crate::destruction::field::Kind;

    #[test]
    fn heat_does_not_pass_through_a_wall_or_pay_again_for_the_same_patch() {
        let mut field = Field::default();
        for z in [0., 1.] {
            assert!(field.register([0., 1., z], [2., 2., 0.4], 0., Kind::Bay));
        }
        let at = [0., 1., -0.5];
        for step in 0..4 {
            let now = f64::from(step);
            assert_eq!(field.melt(at, 3., now).len(), 1);
            assert!(field.burn(0, at, now).is_none());
            assert_eq!(field.parts[1].state.hp, 4);
        }
        assert!(!field.stands(0));
        assert_eq!(field.burn(1, at, 4.), Some(false));
        assert_eq!(field.burn(1, at, 4.1), None);
        assert_eq!(field.parts[1].state.hp, 3);
    }

    #[test]
    fn a_predicted_round_only_reports_the_contact() {
        let mut field = Field::default();
        assert!(field.register([0., 1., 0.], [2., 2., 0.4], 0., Kind::Bay));
        let whole = field.clone();
        let from = [0., 1., -3.];
        let way = [0., 0., 6.];
        assert!(field.shoot(from, way, 1., 0, 0.4).is_some());
        assert_eq!(field, whole);
        field.shoot(from, way, 1., 1, 0.4).unwrap();
        assert_eq!(field.parts[0].state.dz, 1.);
        assert_eq!(field.parts[0].state.hp, 3);
    }
}
