//! The Bulwark's v3.3 sprite and clocks as the rules read them, held to the tables `check_enemies.py` holds to the
//! package: every cell's organs and middle hooks (`bulwark-poses.tsv`), each clip's frames, length and loop
//! (`enemy-clips.tsv`), and the encounter's clock and numbers (`bulwark-events.tsv`).

mod common;

use common::{PLAIN, Rig, event};
use mission::poses::{CELL, hooks_at, locate, points_at};
use mission::tables::{BRACE, CONTACT, LOCK, POINTS, RECOVER, RUPTURE, SHOULDER, SKULL, Step, WINDUP};

const POSES: &str = include_str!("../../../tools/stargrim/bulwark-poses.tsv");
const CLIPS: &str = include_str!("../../../tools/stargrim/enemy-clips.tsv");

/// A table's rows after its header, split at the tabs.
fn rows(table: &str) -> impl Iterator<Item = Vec<&str>> {
    table.lines().skip(1).map(|line| line.split('\t').collect())
}

/// A field of numbers separated by commas.
fn numbers(field: &str) -> Vec<f64> {
    field.split(',').map(|value| value.parse().expect("a number")).collect()
}

/// The Bulwark's clips: name, frames, length in seconds, and whether it loops.
fn clips() -> Vec<(String, usize, f64, bool)> {
    rows(CLIPS)
        .filter(|row| row[0] == "Bulwark")
        .map(|row| {
            let frames = row[2].parse().expect("frames");
            (row[1].to_owned(), frames, row[3].parse::<f64>().expect("ms") / 1000.0, row[4] == "1")
        })
        .collect()
}

#[test]
fn every_cell_shows_its_organs_and_hooks_where_the_table_has_them() {
    let clips = clips();
    let mut cells = 0;
    for row in rows(POSES) {
        let page = usize::from(row[0] == "bulwark-open");
        let index: usize = row[1].parse().expect("an index");
        let mask: u32 = row[2].parse().expect("a mask");
        let frame: f64 = row[4].parse().expect("a frame");
        let (_, count, duration, _) = clips.iter().find(|clip| clip.0 == row[3]).expect("a clip");
        // A quarter into the frame, as the package's own test samples it.
        #[allow(clippy::cast_precision_loss, reason = "a frame count")]
        let age = (frame + 0.25) * duration / *count as f64;
        assert_eq!(locate(row[3], age, mask), (page, index), "{row:?}");
        let points = points_at(row[3], age, mask);
        for (k, field) in row[5..8].iter().enumerate() {
            let [x, y] = numbers(field)[..] else { panic!("a site") };
            assert_eq!(points[k], [x / CELL[0], 1.0 - y / CELL[1], POINTS[k][2]], "{row:?}");
        }
        let hooks = hooks_at(row[3], age, mask);
        for (k, field) in row[8..10].iter().enumerate() {
            assert_eq!(hooks[k][..], numbers(field)[..2], "{row:?}");
        }
        cells += 1;
    }
    assert_eq!(cells, 792);
}

#[test]
fn each_clip_runs_its_frames_for_its_length_looping_or_holding() {
    let clips = clips();
    assert_eq!(clips.len(), 8);
    for (name, count, duration, looped) in clips {
        #[allow(clippy::cast_precision_loss, reason = "a frame count")]
        let frame = duration / count as f64;
        for mask in if name.starts_with("death") { vec![7] } else { vec![0, 1, 2, 3] } {
            let (page, base) = locate(&name, 0.0, mask);
            assert_eq!(locate(&name, duration - frame / 2.0, mask), (page, base + count - 1), "{name}");
            let after = if looped { base } else { base + count - 1 };
            assert_eq!(locate(&name, duration + frame / 2.0, mask), (page, after), "{name}");
            // Under zero, or no age at all, is the first frame.
            assert_eq!(locate(&name, -1.0, mask), (page, base));
            assert_eq!(locate(&name, f64::NAN, mask), (page, base));
        }
    }
    // The two endings lie on the two pages, after both variants of each.
    assert_eq!(locate("death", 0.0, 0), (0, 312));
    assert_eq!(locate("deathR", 0.0, 3), (1, 312));
}

#[test]
fn the_encounter_keeps_the_clock_and_numbers_of_the_table() {
    let ms = |seconds: f64| (seconds * 1000.0).round();
    assert_eq!(event("Stretch 800 ms")[0], ms(LOCK));
    assert_eq!(ms(WINDUP), 800.0);
    assert_eq!(event("Slam at frame 9")[0], ms(CONTACT));
    assert_eq!(ms(RECOVER), 1220.0);
    for (name, at) in [("rupture", RUPTURE), ("brace", BRACE), ("shoulder", SHOULDER), ("skull", SKULL)] {
        assert_eq!(event(name)[0], ms(at), "{name}");
    }
    for point in POINTS {
        assert!((point[2] * CELL[1] - event("Radius before assist")[0]).abs() < 1e-7);
    }
    // The strike lands on frame 9 of the attack, both middle hooks on the deck.
    let (page, base) = locate("attack", 0.0, 0);
    assert_eq!(locate("attack", CONTACT, 0), (page, base + 9));
    assert_eq!(event("Middle hooks"), [5.0, 8.0]);
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Vault);
    rig.enter(Step::Boss);
    // The export describes the original encounter. The campaign uses reinforced plates
    // on those exact sockets, while the hook/spine animation timings above stay authored.
    assert_eq!(event("Screen-left shoulder")[..], [6.0, 6.0, 9.0]);
    assert_eq!(rig.run.host[0].parts, [33.0, 33.0, 54.0]);
}
