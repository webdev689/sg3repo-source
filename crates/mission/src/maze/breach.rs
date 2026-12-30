//! The two welds have different axes, clocks and checkpoint rules, but the same physical cut.
use super::{PLATE, SEAL, Structure, Wall};
use crate::Run;
use crate::destruction::opening::Opening;
use crate::frag::RADIUS;
use crate::json::Writer;
use crate::maths::{max, min};
use crate::parts::Frag;

pub(crate) const CENTRE: u32 = 0x4280;

fn cut(plate: Wall, code: u32) -> Opening {
    Opening::cut(max(plate.w, plate.depth), plate.high, code, plate.z as u32, true)
}

impl Run {
    pub(crate) fn restore_cuts(&mut self) {
        let [rack, west] = self.profile.intro.as_ref().map_or([CENTRE; 2], |intro| intro.cuts);
        self.cuts = [cut(SEAL, rack), cut(PLATE, west)];
    }

    pub(super) fn shear(&mut self, wall: Wall, frag: &Frag) -> f64 {
        let rack = wall.w > wall.depth;
        let offset = if rack { frag.x - wall.x } else { frag.z - wall.z };
        let code = Opening::impact(offset, frag.y, max(wall.w, wall.depth), wall.high, self.t);
        let index = usize::from(!rack);
        if let Some(intro) = &mut self.profile.intro {
            intro.cuts[index] = code;
        }
        let hole = cut(wall, code);
        self.cuts[index] = hole;
        (hole.left + hole.right) * 0.5
    }

    // Both high and floor-level remains are written to the client. Only the legs obstruct a walking body.
    pub(super) fn weld_pieces(&self, upper: bool) -> impl Iterator<Item = (Wall, f64)> {
        let rack = (self.has_rack() && !self.rack_closed()).then_some((&SEAL, &self.cuts[0]));
        let west = self.breach_at.map(|_| (&PLATE, &self.cuts[1]));
        let pieces = rack.into_iter().chain(west).flat_map(move |(wall, cut)| {
            let indices = if upper { 2..5 } else { 0..2 };
            indices.map(move |index| {
                let [lo, hi, foot] = cut.piece(index, max(wall.w, wall.depth));
                let mut piece = Wall { kind: Structure::Hull, ..*wall };
                if wall.w > wall.depth {
                    piece.x += (lo + hi) * 0.5;
                    piece.w = hi - lo;
                } else {
                    piece.z += (lo + hi) * 0.5;
                    piece.depth = hi - lo;
                }
                (piece, foot)
            })
        });
        crate::destruction::Contacts(pieces)
    }

    pub(super) fn write_remains(&self, out: &mut Writer<'_>) {
        for (piece, base) in self.weld_pieces(false).chain(self.weld_pieces(true)) {
            out.open("", "{");
            out.text("kind", "hull");
            out.flag("fracture", true);
            out.number("x", piece.x);
            out.number("z", piece.z);
            out.number("w", piece.w);
            out.number("d", piece.depth);
            out.number("base", base);
            out.number("high", piece.high);
            out.number("broken", -1.);
            out.close("}");
        }
    }

    pub(crate) fn lintel(&self, x: f64, z: f64, pad: f64) -> f64 {
        if (z - SEAL.z).abs() > SEAL.depth * 0.5 + pad && (z - PLATE.z).abs() > PLATE.depth * 0.5 + pad {
            return f64::INFINITY;
        }
        self.weld_pieces(true)
            .filter_map(|(wall, base)| {
                ((x - wall.x).abs() <= wall.w * 0.5 + pad && (z - wall.z).abs() <= wall.depth * 0.5 + pad)
                    .then_some(base)
            })
            .fold(f64::INFINITY, min)
    }

    pub(super) fn lintel_hit(&self, from: [f64; 3], dir: [f64; 3], end: f64, pad: f64) -> Option<f64> {
        let mut nearest = None;
        for (wall, base) in self.weld_pieces(true) {
            let mut bounds = wall.bounds();
            bounds.wx += pad;
            bounds.wz += pad;
            bounds.high -= base - 2. * pad;
            let local = [from[0], from[1] - base + pad, from[2]];
            if let Some(hit) = bounds.intercept(local, dir, nearest.unwrap_or(end)) {
                nearest = Some(hit);
            }
        }
        nearest
    }

    pub(super) fn bounce_lintel(&self, at: &mut [f64; 3], speed: &mut [f64; 3]) -> f64 {
        // Reflect the vertical axis so the underside behaves exactly like a panel top.
        let mut impulse = 0.;
        for (wall, base) in self.weld_pieces(true) {
            let mut bounds = wall.bounds();
            if at[1] < base - RADIUS || at[1] > wall.high + RADIUS {
                continue;
            }
            bounds.high -= base;
            at[1] = wall.high - at[1];
            speed[1] = -speed[1];
            impulse = max(impulse, bounds.bounce(at, speed));
            at[1] = wall.high - at[1];
            speed[1] = -speed[1];
        }
        impulse
    }
}

pub(crate) fn original() -> [Opening; 2] {
    [cut(SEAL, CENTRE), cut(PLATE, CENTRE)]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::Intro;
    use crate::{Options, Profile, Step};

    fn room() -> Run {
        let mut file = Profile::new_file();
        file.intro = Some(Intro::new(23));
        file.rescue_done = true;
        let mut run = Run::new(file, None, Options::default(), 17);
        run.start(Step::Search);
        run
    }

    #[test]
    fn an_off_centre_blast_keeps_a_clear_route_but_blocks_the_shoulders_and_crown() {
        let mut run = room();
        run.rack_at = Some(1.);
        for offset in [-3.4, -1., 0., 1., 3.4] {
            let code = Opening::impact(offset, 0.1, SEAL.w, SEAL.high, 2.5);
            run.cuts[0] = cut(SEAL, code);
            let hole = run.cuts[0];
            assert!(hole.left < -0.9 && hole.right > 0.9);
            assert_eq!(run.wall_at(0., 300., 0.45), 0.);
            assert!(run.wall_at(hole.right + 0.05, 300., 0.) > 4.);
            assert!(run.wall_at(hole.left - 0.05, 300., 0.) > 4.);
            let ray = |x, y| run.wall_hit([x, y, 301.], [0., 0., -1.], 1.5);
            assert_eq!(ray(0., 1.7), None);
            assert!(ray(hole.left - 0.05, 1.7).is_some());
            assert!(ray(hole.right + 0.05, 1.7).is_some());
            let middle = (hole.left + hole.right) * 0.5;
            assert!(ray(middle, 3.95).is_some());
            let cap = run.lintel(middle, 300., 0.);
            assert!((2.32..4.).contains(&cap));
            let mut at = [middle, cap - RADIUS * 0.4, 300.];
            let mut speed = [0., 6., 0.];
            assert_eq!(run.bounce_lintel(&mut at, &mut speed), 6.);
            assert!(at[1] < cap && speed[1] < 0.);
            run.player.x = middle;
            run.player.z = 300.;
            run.player.y = 1.6;
            assert!(run.hand_clearance([middle, 4., 300.], 0.08)[1] < cap);
        }
    }

    #[test]
    fn plate_and_rack_do_not_share_a_cut_or_overwrite_the_next_checkpoint() {
        let mut run = room();
        run.rack_at = Some(0.);
        run.breach_at = Some(1.);
        let cuts = [Opening::impact(-2., 1., 6.8, 4.83, 9.), Opening::impact(1., 0.1, 5.2, 4.83, 28.)];
        run.profile.intro.as_mut().unwrap().cuts = cuts;
        run.restore_cuts();
        let before = run.cuts;
        assert!(before[0].left + before[0].right < 0.);
        assert!(before[1].left + before[1].right > 0.);
        assert!(run.wall_hit([-19., 1.5, 196.], [-1., 0., 0.], 4.).is_none());
        assert!(run.wall_hit([-19., 1.5, 193.5], [-1., 0., 0.], 4.).is_some());
        assert!(run.wall_hit([-19., 4., 196.], [-1., 0., 0.], 4.).is_some());
        run.start(Step::Survivors);
        assert_eq!(run.cuts, before);
        assert!(run.breach_at.is_some());
        assert_eq!(run.weld_pieces(false).count(), 4);
        assert_eq!(run.weld_pieces(true).count(), 6);
    }
}
