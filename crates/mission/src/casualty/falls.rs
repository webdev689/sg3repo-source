//! Which way a soldier goes down. The wound offers the falls that suit it, and the least recently seen of them is
//! played, in its least recently seen take: a field of bodies never drops the same way twice running.

/// The falls, the four slow ones last, under their names in the art.
const NAMES: [&str; 16] = [
    "chest", "gut", "back", "neck", "head", "arm", "elbow", "leg", "knee", "cross", "blast", "gib", "reach", "crawl",
    "clutch", "sky",
];
/// A slow fall is drawn in one take, each of the others in this many.
const TAKES: usize = 3;

const fn takes(fall: usize) -> usize {
    if fall < 12 { TAKES } else { 1 }
}

/// A fall as it is played: which, in which take, and whether the picture is turned left for right.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Fall {
    pub name: &'static str,
    pub take: u32,
    pub mirror: bool,
}

/// When each fall was last played in each take and hand, counted in falls; 0 is never.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Falls {
    played: [[u32; 2 * TAKES]; NAMES.len()],
    count: u32,
}

impl Falls {
    /// The next of `suited` for soldier `id`, who only breaks ties between those not seen yet.
    pub(crate) fn next(&mut self, suited: &[&'static str], id: u32) -> Fall {
        let id = id as usize;
        let (fall, name) = suited
            .iter()
            .enumerate()
            .filter_map(|(i, name)| NAMES.iter().position(|known| known == name).map(|fall| (i, fall, *name)))
            .min_by_key(|&(i, fall, _)| (self.played[fall].iter().max().copied(), (i + id) % suited.len()))
            .map_or((0, NAMES[0]), |(_, fall, name)| (fall, name));
        let views = 2 * takes(fall);
        let view =
            (0..views).min_by_key(|&view| (self.played[fall][view], (view + id / suited.len()) % views)).unwrap_or(0);
        self.count += 1;
        self.played[fall][view] = self.count;
        Fall { name, take: (view / 2) as u32, mirror: view % 2 == 1 }
    }
}
