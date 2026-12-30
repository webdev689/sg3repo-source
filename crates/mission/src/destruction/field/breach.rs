//! The original bay keeps its index, hit and navigation footprint. Only its surviving steel
//! is appended to the spatial index. It never gets a second loot, trigger or building identity.
use super::{Field, Kind, MAX_PARTS};
use crate::destruction::opening::Opening;
use crate::maths::{max, min};

impl Field {
    pub(super) fn fracture(&mut self, id: usize, hit: [f64; 3], time: f64) {
        let part = self.parts[id];
        if part.kind != Kind::Bay || self.parts.len() + 5 > usize::from(MAX_PARTS) {
            return;
        }
        let (wide, deep, tall) = (2. * part.bounds.wx, 2. * part.bounds.wz, part.bounds.high);
        let (width, thickness) = (max(wide, deep), min(wide, deep));
        // Full-height wall sections, blast screens and roll shutters. A pane or loose box shatters whole.
        if width < 4.8 || tall < 3.05 || !(0.25..=3.1).contains(&thickness) {
            return;
        }
        let [x, y, z] = part.local(hit);
        let flipped = deep > wide;
        let code = Opening::impact(if flipped { z } else { x }, y, width, tall, time);
        let opening = Opening::cut(width, tall, code, id as u32, false);
        let [cos, sin] = part.axis;
        let yaw = libm::atan2(sin, cos);
        let [cx, _, cz] = part.centre;
        let pieces = core::array::from_fn::<_, 5, _>(|index| {
            let [lo, hi, bottom] = opening.piece(index, width);
            let along = (lo + hi) / 2.;
            let (dx, dz, w, depth) =
                if flipped { (0., along, thickness, hi - lo) } else { (along, 0., hi - lo, thickness) };
            let centre = [cx + dx * cos + dz * sin, part.base() + (bottom + tall) / 2., cz + dz * cos - dx * sin];
            (centre, [w, tall - bottom, depth])
        });
        if pieces.iter().any(|(centre, _)| centre.iter().any(|axis| axis.abs() >= 10000.)) {
            return;
        }
        for (centre, size) in pieces {
            let added = self.register(centre, size, yaw, Kind::Shell);
            debug_assert!(added);
        }
        // A bay breaks once. Pay for ordering only on fracture, never on each snapshot.
        let slot = self.openings.partition_point(|&(key, _)| usize::from(key) < id);
        self.openings.insert(slot, (id as u16, opening));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::destruction::field::Action;

    #[test]
    fn snapshots_keep_each_opening_on_its_original_wall_after_out_of_order_hits() {
        use crate::json::{Value, parse};

        let mut field = Field::default();
        for x in [-10., 0., 10.] {
            assert!(field.register([x, 2., 0.], [6., 4., 1.], 0., Kind::Bay));
        }
        field.strike(2, 4, 1., [0., -1.], [11., 1., 0.5]);
        field.strike(1, 1, 2., [0., -1.], [0., 1., 0.5]);
        let earlier = field.clone();
        field.strike(0, 4, 3., [0., -1.], [-11., 1., 0.5]);
        let snapshot = parse(&field.state()).unwrap();
        let Some(Value::Array(parts)) = snapshot.get("parts") else { panic!("missing damaged walls") };
        assert_eq!(parts.len(), 3);
        assert!(parts[1].get("opening").is_none());
        for (id, opening) in &field.openings {
            let part = &parts[usize::from(*id)];
            let seed = part.get("opening").unwrap().get("seed").and_then(Value::number);
            assert_eq!(seed, Some(f64::from(opening.seed)));
        }
        assert_eq!(field.openings.len(), 2);
        assert_eq!(earlier.openings, field.openings[1..]);
    }

    #[test]
    fn the_shell_and_its_shot_and_movement_queries_change_together_on_either_axis() {
        for side in [true, false] {
            let mut field = Field::default();
            let size = if side { [1.3, 4.85, 7.75] } else { [7.75, 4.85, 1.3] };
            let local = |at, y, across| if side { [across, y, at] } else { [at, y, across] };
            let dir = local(0., 0., -1.);
            assert!(field.register([0., 2.425, 0.], size, 0., Kind::Bay));
            let old = field.clone();
            let from = local(1., 1.45, 3.);
            assert!(field.fire(from, dir, 8., Action::Blast, 0.95, false));
            assert_eq!(field.count(), 6);
            let hole = field.openings[0].1;
            let x = (hole.left + hole.right) * 0.5;
            let feet = local(x, 0., 0.);
            assert!(!field.blocked(feet, 0.42, 1.8));
            assert!(old.blocked(feet, 0.42, 1.8));
            assert!(field.nearest(from, dir, 5.).is_none());
            assert!(field.nearest(local(-3.8, 1.5, 3.), dir, 5.).is_some());
            assert!(field.nearest(local(x, 4., 3.), dir, 5.).is_some());
            let path = |at, h| {
                let [a, _, b] = local(at, 0., 2.);
                let [end_x, _, end_z] = local(at, 0., -2.);
                field.clear([a, b], [end_x, end_z], 0.4, h, |_| 0.)
            };
            assert!(path(x, 1.8) && !path(x, 4.2) && !path(-3.6, 1.8));
            assert!(field.state().contains("\"opening\""));
            assert_eq!(field.broken(), 1);
            assert!(old.openings.is_empty());
        }
    }
}
