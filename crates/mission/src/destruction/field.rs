//! A region owns its panels independently of the current mission order. Submit
//! the generated geometry once in stable order. A run holds its mission's on its
//! land. A single-user survey owns a separate instance in the mission Wasm.
use super::{BLAST_RADIUS, Bounds, GRENADE, Panel, Pit, SMASH_RADIUS, SOUND, blast_force, dig, failed};
use crate::maths::{clamp, hypot, max, min};
use alloc::{collections::BTreeMap, sync::Arc, vec::Vec};

pub mod building;
mod snapshot;
mod stair;
use building::Building;

/// Each part keeps its compact u16 spatial index. A full city includes every storey and the damaged states.
pub(crate) const MAX_PARTS: u16 = u16::MAX;

/// Parts are looked up by squares this wide, in metres.
const SQUARE: f64 = 16.;
/// What a part's reach is held over by, metres, far past what any sum rounds off.
const SLACK: f64 = 0.01;
fn square(at: f64) -> i32 {
    libm::floor(at / SQUARE) as i32
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Shell,
    Bay,
    Rail,
    /// A mission's gate. Its bars stop bodies and not rounds, and only the mission shuts, opens or breaks it.
    Gate,
    /// A sealed door blocks paths and rounds until the mission opens it for good.
    Bulkhead,
    /// A nest, which stops bodies as a gate's bars do. Its creature takes the rounds, and a way goes round it.
    Nest,
    /// One solid of a building, which comes down with the rest of it.
    Piece,
    /// The deck of a road's bridge, which bodies stand on and pass under.
    Deck,
}
impl Kind {
    /// Whether it breaks by itself, wherever it is hit.
    const fn breaks(self) -> bool {
        matches!(self, Self::Bay | Self::Rail)
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Shot,
    Blast,
    Ram,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Part {
    centre: [f64; 3],
    axis: [f64; 2],
    bounds: Bounds,
    kind: Kind,
    /// How far from its centre a corner is, seen from above, and `SLACK` over.
    wide: f64,
    stair: i8,
    state: Panel,
}
impl Part {
    /// Whether it may meet a disc of radius `pad` that goes from one corner of a box to another, seen from above. It
    /// is never wrong that a part does not, and most of those over a square of the ground do not.
    fn may_meet(&self, [low, high]: [[f64; 2]; 2], pad: f64) -> bool {
        let (far, [x, _, z]) = (self.wide + pad, self.centre);
        x + far >= low[0] && x - far <= high[0] && z + far >= low[1] && z - far <= high[1]
    }
    fn rotate(self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        let [cos, sin] = self.axis;
        [x * cos - z * sin, y, z * cos + x * sin]
    }
    fn local(self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        self.rotate([x - self.centre[0], y - self.centre[1] + self.bounds.high * 0.5, z - self.centre[2]])
    }
    pub(crate) fn gate(self) -> bool {
        self.kind == Kind::Gate
    }
    pub(crate) fn deck(self) -> bool {
        self.kind == Kind::Deck
    }
    pub(crate) fn base(self) -> f64 {
        self.centre[1] - self.bounds.high * 0.5
    }
    pub(crate) fn top(self) -> f64 {
        self.centre[1] + self.bounds.high * 0.5
    }
    /// Whether a body `high` metres tall with its soles at `feet` meets it, once it is over its footprint.
    pub(crate) fn spans(self, feet: f64, high: f64) -> bool {
        feet < self.top() && feet + high > self.base()
    }
    /// Half its extent from its centre to a corner, seen from above.
    pub(crate) fn reach(self) -> f64 {
        hypot(&[self.bounds.wx, self.bounds.wz])
    }
    /// Its box about its own centre, as high as its top stands above zero, with that centre and its axis.
    pub(crate) fn face(self) -> (Bounds, [f64; 2], [f64; 2]) {
        (Bounds { high: self.top(), ..self.bounds }, [self.centre[0], self.centre[2]], self.axis)
    }
    /// The speed at which a vehicle breaks it, square on, and what that costs the vehicle, metres a second: a rail, or
    /// a crate, a block or a wall by its size.
    pub(crate) fn strength(self) -> [f64; 2] {
        let Bounds { wx, wz, high, .. } = self.bounds;
        match self.kind {
            Kind::Shell | Kind::Gate | Kind::Nest | Kind::Piece | Kind::Deck | Kind::Bulkhead => [f64::INFINITY, 0.],
            Kind::Rail => [7.5, 2.65],
            Kind::Bay if high < 1.4 && max(wx, wz) < 0.9 => [5.6, 1.7],
            Kind::Bay if high < 2.4 => [8.5, 3.1],
            Kind::Bay => [13.6, 5.3],
        }
    }
    /// How many blows it has taken.
    pub(crate) fn struck(self) -> f64 {
        f64::from(SOUND.hp - self.state.hp)
    }
    /// Whether it stands, and within `reach` of a point.
    fn stands_by(&self, x: f64, z: f64, reach: f64) -> bool {
        self.state.hp > 0 && self.may_meet([[x, z]; 2], reach) && self.over(x, z, reach)
    }
    /// Whether a disc of radius `pad` about a point meets its footprint.
    pub(crate) fn over(self, x: f64, z: f64, pad: f64) -> bool {
        let [x, _, z] = self.local([x, 0., z]);
        let (a, b) = (max(0., x.abs() - self.bounds.wx), max(0., z.abs() - self.bounds.wz));
        a * a + b * b < pad * pad || a == 0. && b == 0.
    }
    /// Where along a line, seen from above, a disc of radius `pad` meets its footprint: the first and last of it, from
    /// nought to one. A disc that starts up against it may leave, or go along it.
    fn swept(self, from: [f64; 2], to: [f64; 2], pad: f64) -> Option<[f64; 2]> {
        let ([x, _, z], [tx, _, tz]) = (self.local([from[0], 0., from[1]]), self.local([to[0], 0., to[1]]));
        let ([dx, dz], Bounds { wx, wz, .. }) = ([tx - x, tz - z], self.bounds);
        let gap = |x: f64, z: f64| hypot(&[max(0., x.abs() - wx), max(0., z.abs() - wz)]);
        let start = gap(x, z);
        let pad = if start > 0. { min(pad, start - 1e-9) } else { pad };
        // Over a box as much wider as the disc is, whose corners the disc rounds.
        let over = |wx: f64, wz: f64| {
            let mut span = [0., 1.];
            for (at, way, half) in [(x, dx, wx), (z, dz, wz)] {
                if way.abs() < 1e-9 {
                    if at.abs() >= half {
                        return None;
                    }
                    continue;
                }
                let (a, b) = ((-half - at) / way, (half - at) / way);
                span = [max(span[0], min(a, b)), min(span[1], max(a, b))];
            }
            (span[0] < span[1]).then_some(span)
        };
        let span = over(wx + pad, wz + pad)?;
        let length = dx * dx + dz * dz;
        let rounds = |sx: f64, sz: f64| {
            let t = clamp(((sx - x) * dx + (sz - z) * dz) / length, 0., 1.);
            hypot(&[x + dx * t - sx, z + dz * t - sz]) < pad
        };
        let corner = || [(wx, wz), (-wx, wz), (wx, -wz), (-wx, -wz)].into_iter().any(|(sx, sz)| rounds(sx, sz));
        (over(wx + pad, wz).is_some() || over(wx, wz + pad).is_some() || corner()).then_some(span)
    }
    /// A grenade off its sides, its top or, where it hangs over open ground, its underside.
    fn bounce(self, at: &mut [f64; 3], speed: &mut [f64; 3]) -> f64 {
        let (mut here, mut way) = (self.local(*at), self.rotate(*speed));
        let [x, y, z] = here;
        if self.stair != 0 {
            return self.bounce_stair(at, speed, here);
        }
        let side = min(self.bounds.wx - x.abs(), self.bounds.wz - z.abs()) + GRENADE;
        if y <= -GRENADE || side <= 0. {
            return 0.;
        }
        let impact = if way[1] > 0. && y + GRENADE < min(side, self.bounds.high - y) {
            let impact = way[1];
            here[1] = -GRENADE;
            way[1] *= -0.48;
            impact
        } else {
            self.bounds.bounce(&mut here, &mut way)
        };
        let [cos, sin] = self.axis;
        *at = [
            self.centre[0] + here[0] * cos + here[2] * sin,
            self.base() + here[1],
            self.centre[2] + here[2] * cos - here[0] * sin,
        ];
        *speed = [way[0] * cos + way[2] * sin, way[1], way[2] * cos - way[0] * sin];
        impact
    }
    fn hit(self, from: [f64; 3], dir: [f64; 3], end: f64) -> Option<f64> {
        if self.state.hp == 0 || matches!(self.kind, Kind::Gate | Kind::Nest) {
            return None;
        }
        if self.stair != 0 {
            return self.hit_stair(self.local(from), self.rotate(dir), end);
        }
        self.bounds.intercept(self.local(from), self.rotate(dir), end)
    }
    // Pressure reaches the nearest exposed point. A centre ray alone can
    // pass through the next panel in a flush row and shield its outer post.
    fn to_surface(self, from: [f64; 3]) -> [f64; 3] {
        let [x, y, z] = self.local(from);
        let [cos, sin] = self.axis;
        let dx = clamp(x, -self.bounds.wx, self.bounds.wx) - x;
        let dz = clamp(z, -self.bounds.wz, self.bounds.wz) - z;
        [dx * cos + dz * sin, clamp(y, 0., self.bounds.high) - y, dz * cos - dx * sin]
    }
    fn gap(self, point: [f64; 3]) -> f64 {
        let [x, y, z] = self.local(point);
        hypot(&[
            max(0., x.abs() - self.bounds.wx),
            if self.stair != 0 { self.stair_gap(y, z) } else { max(0., max(-y, y - self.bounds.high)) },
            max(0., z.abs() - self.bounds.wz),
        ])
    }
    fn strike(&mut self, force: u8, at: f64, dir: [f64; 2], y: f64) {
        if (self.kind.breaks() || matches!(self.kind, Kind::Gate | Kind::Nest)) && self.state.hp > 0 {
            self.state.strike(force, at, dir, y - self.centre[1] + self.bounds.high * 0.5, self.bounds.high);
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Field {
    // Predictions clone the mission when the room acknowledges a turn. Share static geometry, and
    // copy the parts only when a gate, blast or impact actually changes them.
    parts: Arc<Vec<Part>>,
    flights: Arc<Vec<u16>>,
    fragile: Arc<Vec<u16>>,
    /// The parts over each square of ground, in the order they were registered.
    squares: Arc<BTreeMap<(i32, i32), Vec<u16>>>,
    /// The parts broken so far, in the order they broke, with those a building put up or down as it fell.
    broken: Vec<u16>,
    buildings: Vec<Building>,
    pits: Vec<Pit>,
    /// The first of each row of four rails.
    rows: Arc<Vec<usize>>,
    contact: Option<(usize, [f64; 3])>,
}
impl Field {
    /// Rails are registered in consecutive rows of four, bearings first and last.
    pub fn register(&mut self, centre: [f64; 3], size: [f64; 3], yaw: f64, kind: Kind) -> bool {
        self.shape(centre, size, yaw, kind, 0)
    }
    /// A flight rises along local +z (1) or -z (-1). Its box spans the elevations of the two landings.
    pub fn shape(&mut self, centre: [f64; 3], size: [f64; 3], yaw: f64, kind: Kind, stair: i8) -> bool {
        if !(-1..=1).contains(&stair)
            || (stair != 0 && (!matches!(kind, Kind::Shell | Kind::Piece) || size[1] > 1.5 * size[2]))
        {
            return false;
        }
        if !centre.iter().all(|n| n.is_finite() && n.abs() < 10000.)
            || !yaw.is_finite()
            || !size.iter().all(|n| (0.1..=256.).contains(n))
            || self.parts.len() >= usize::from(MAX_PARTS)
        {
            return false;
        }
        let [width, high, depth] = size;
        if kind == Kind::Rail && self.rows.last().is_none_or(|i| self.parts.len() >= i + 4) {
            Arc::make_mut(&mut self.rows).push(self.parts.len());
        }
        let part = Part {
            centre,
            axis: [libm::cos(yaw), libm::sin(yaw)],
            kind,
            stair,
            wide: hypot(&[width * 0.5, depth * 0.5]) + SLACK,
            bounds: Bounds { x: 0., z: 0., wx: width * 0.5, wz: depth * 0.5, high },
            state: SOUND,
        };
        let ([x, _, z], id) = (centre, self.parts.len() as u16);
        let [cos, sin] = part.axis.map(f64::abs);
        let dx = (width * cos + depth * sin) * 0.5 + 1e-6;
        let dz = (width * sin + depth * cos) * 0.5 + 1e-6;
        let squares = Arc::make_mut(&mut self.squares);
        for column in square(x - dx)..=square(x + dx) {
            for row in square(z - dz)..=square(z + dz) {
                squares.entry((column, row)).or_default().push(id);
            }
        }
        if stair != 0 {
            Arc::make_mut(&mut self.flights).push(id);
        }
        if kind.breaks() {
            Arc::make_mut(&mut self.fragile).push(id);
        }
        Arc::make_mut(&mut self.parts).push(part);
        true
    }
    /// The parts that stand within `reach` of a point, seen from above. One over two squares comes twice.
    pub(crate) fn around(&self, x: f64, z: f64, reach: f64) -> impl Iterator<Item = Part> + '_ {
        self.band(x, z, reach, f64::NEG_INFINITY, f64::INFINITY)
    }
    /// Cull overhead storeys and the floors below before rotating into the part's frame.
    pub(crate) fn band(&self, x: f64, z: f64, reach: f64, low: f64, high: f64) -> impl Iterator<Item = Part> + '_ {
        (square(x - reach)..=square(x + reach))
            .flat_map(move |column| (square(z - reach)..=square(z + reach)).map(move |row| (column, row)))
            .filter_map(|at| self.squares.get(&at))
            .flatten()
            .map(|&id| &self.parts[usize::from(id)])
            .filter(move |part| {
                part.state.hp > 0
                    && part.centre[1] + part.bounds.high * 0.5 >= low
                    && part.centre[1] - part.bounds.high * 0.5 <= high + 0.2
                    && part.stands_by(x, z, reach)
            })
            .copied()
    }
    /// The parts that stand within `reach` of a point, each once, with its number.
    pub(crate) fn near(&self, x: f64, z: f64, reach: f64) -> Vec<(usize, Part)> {
        let columns = square(x - reach)..=square(x + reach);
        let rows = square(z - reach)..=square(z + reach);
        let at = columns.flat_map(|column| rows.clone().map(move |row| (column, row)));
        let mut ids: Vec<u16> = at.filter_map(|at| self.squares.get(&at)).flatten().copied().collect();
        ids.sort_unstable();
        ids.dedup();
        let part = |id: u16| (usize::from(id), &self.parts[usize::from(id)]);
        let by = ids.into_iter().map(part).filter(|(_, part)| part.stands_by(x, z, reach));
        by.map(|(id, part)| (id, *part)).collect()
    }
    /// A vehicle drives through a part it has the speed to break. That part goes, and what stands by it is shaken.
    pub(crate) fn ram(&mut self, id: usize, hit: [f64; 3], dir: [f64; 2], at: f64) {
        self.contact = Some((id, hit));
        let source = [hit[0] - dir[0] * 0.025, hit[1], hit[2] - dir[1] * 0.025];
        self.pressure(hit, source, SMASH_RADIUS, Some(id), at);
        self.strike(id, 4, at, dir, hit[1]);
        self.rest_rails(at);
    }
    /// The footprints of the parts broken since there were `count`, each by its centre and reach.
    pub(crate) fn broken_pane(&self, count: usize) -> Option<[f64; 2]> {
        self.broken.iter().skip(count).rev().find_map(|&id| {
            let pane = self.parts[usize::from(id)];
            (pane.kind == Kind::Bay && (pane.bounds.high - 4.59).abs() < 0.005)
                .then_some([pane.centre[0], pane.centre[2]])
        })
    }
    pub(crate) fn broken_since(&self, count: usize) -> impl Iterator<Item = [f64; 3]> + '_ {
        self.broken.iter().skip(count).map(|&id| {
            let part = self.parts[usize::from(id)];
            [part.centre[0], part.centre[2], part.reach()]
        })
    }
    /// The footprints of the bridges' decks, each by its centre and reach.
    pub(crate) fn decks(&self) -> impl Iterator<Item = [f64; 3]> + '_ {
        let decks = self.parts.iter().filter(|part| part.deck());
        decks.map(|part| [part.centre[0], part.centre[2], part.reach()])
    }
    /// Expedition cover. Never ram an objective door, post or supporting deck.
    pub(crate) fn sacrificial(&self, id: usize) -> bool {
        self.parts.get(id).is_some_and(|part| part.kind == Kind::Bay && part.state.hp > 0)
    }
    pub(crate) fn count(&self) -> usize {
        self.parts.len()
    }
    /// Lets a gate's bars down, or up.
    pub(crate) fn bar(&mut self, id: usize, shut: bool) {
        let hp = if shut { SOUND.hp } else { 0 };
        if self.parts[id].state.hp != hp {
            Arc::make_mut(&mut self.parts)[id].state.hp = hp;
        }
    }
    /// Opens a sealed door or takes a nest away for good.
    pub(crate) fn raze(&mut self, id: usize) {
        Arc::make_mut(&mut self.parts)[id].state.hp = 0;
        self.broken.push(id as u16);
    }
    pub(crate) fn broken(&self) -> usize {
        self.broken.len()
    }
    /// A grenade's sweep against every part it touches: the hardest knock it took.
    pub(crate) fn bounce(&self, at: &mut [f64; 3], speed: &mut [f64; 3]) -> f64 {
        let [x, _, z] = *at;
        self.around(x, z, GRENADE).map(|part| part.bounce(at, speed)).fold(0., max)
    }
    /// The parts over the squares within `pad` metres of a line, seen from above. One over two squares comes twice.
    fn along(&self, [x, z]: [f64; 2], [dx, dz]: [f64; 2], limit: f64, pad: f64) -> impl Iterator<Item = usize> + '_ {
        let columns = square(min(x, x + dx * limit) - pad)..=square(max(x, x + dx * limit) + pad);
        let rows = move |column: i32| {
            // The stretch of the line over this column of squares, and the rows it crosses there.
            let (mut start, mut stop) = (0., limit);
            if dx.abs() > 1e-9 {
                let (left, right) = (f64::from(column) * SQUARE - pad, f64::from(column + 1) * SQUARE + pad);
                let (a, b) = ((left - x) / dx, (right - x) / dx);
                (start, stop) = (max(0., min(a, b)), min(limit, max(a, b)));
            }
            let (a, b) = (z + dz * start, z + dz * stop);
            square(min(a, b) - 0.01 - pad)..=square(max(a, b) + 0.01 + pad)
        };
        let squares = columns.flat_map(move |column| rows(column).map(move |row| (column, row)));
        squares.filter_map(|at| self.squares.get(&at)).flatten().map(|&id| usize::from(id))
    }
    /// The first solid blocking an approach. Its oriented bounds let a wide
    /// creature find a corner without searching the entire neighbourhood.
    pub(crate) fn obstruction(&self, eye: [f64; 3], ray: [f64; 3]) -> Option<Part> {
        self.nearest(eye, ray, 1.).map(|(id, _)| self.parts[id])
    }
    #[must_use]
    pub fn nearest(&self, from: [f64; 3], dir: [f64; 3], mut end: f64) -> Option<(usize, f64)> {
        let mut hit: Option<(usize, f64)> = None;
        for id in self.along([from[0], from[2]], [dir[0], dir[2]], end, 0.) {
            let part = &self.parts[id];
            let last = from[1] + dir[1] * end;
            if part.centre[1] + part.bounds.high * 0.5 < min(from[1], last)
                || part.centre[1] - part.bounds.high * 0.5 - 0.16 > max(from[1], last)
            {
                continue;
            }
            // Parts that meet the ray at one point go to the last registered, whichever square comes first.
            if let Some(t) = self.parts[id].hit(from, dir, end)
                && hit.is_none_or(|(other, best)| t < best || id > other)
            {
                end = t;
                hit = Some((id, t));
            }
        }
        hit
    }
    /// Whether a body of radius `pad` and `high` metres tall can go from one point to another with nothing in its way
    /// but a gate, its soles as high as `feet` says so far along.
    pub(crate) fn clear(&self, from: [f64; 2], to: [f64; 2], pad: f64, high: f64, feet: impl Fn(f64) -> f64) -> bool {
        let corners = [core::array::from_fn(|i| min(from[i], to[i])), core::array::from_fn(|i| max(from[i], to[i]))];
        self.along(from, [to[0] - from[0], to[1] - from[1]], 1., pad).all(|id| {
            let part = self.parts[id];
            let meets = |[a, b]: [f64; 2]| {
                let t = (a + b) * 0.5;
                part.spans_at(from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), feet(t), high)
            };
            !part.may_meet(corners, pad)
                || part.state.hp == 0
                || part.gate()
                || !part.swept(from, to, pad).is_some_and(meets)
        })
    }
    /// A capsule's horizontal disc against the same oriented boxes used for firing.
    #[must_use]
    pub fn blocked(&self, feet: [f64; 3], radius: f64, high: f64) -> bool {
        let [x, y, z] = feet;
        self.band(x, z, radius, y, y + high).any(|part| part.spans_at(x, z, y, high))
    }
    /// Limit the ray to the first soil, pavement or water intersection supplied
    /// by the region. A direct hit on a shell never drills through to the rear.
    pub fn fire(&mut self, from: [f64; 3], dir: [f64; 3], end: f64, action: Action, at: f64, excavate: bool) -> bool {
        if !from.into_iter().chain(dir).chain([end, at]).all(f64::is_finite)
            || !(0.001..=2500.).contains(&end)
            || (hypot(&dir) - 1.).abs() > 0.0001
        {
            return false;
        }
        let first = self.nearest(from, dir, end);
        let length = first.map_or(end, |(_, t)| t);
        let hit = core::array::from_fn(|i| from[i] + dir[i] * length);
        let [x, y, z] = hit;
        if let Some((id, _)) = first {
            if !self.parts[id].kind.breaks() {
                return false;
            }
        } else if action != Action::Blast || !excavate {
            return false;
        }
        self.contact = first.map(|(id, _)| (id, hit));
        if action != Action::Shot {
            let radius = if action == Action::Blast { BLAST_RADIUS } else { SMASH_RADIUS };
            let source = core::array::from_fn(|i| hit[i] - dir[i] * 0.025);
            self.pressure(hit, source, radius, first.map(|(id, _)| id), at);
            if first.is_none() && excavate && action == Action::Blast {
                dig(&mut self.pits, x, z, 0., 1.);
            }
        }
        if let Some((id, _)) = first {
            let force = if action == Action::Shot { 1 } else { 4 };
            self.strike(id, force, at, [dir[0], dir[2]], y);
        }
        self.rest_rails(at);
        true
    }
    /// A round that meets a breakable part first: where, and whether it broke. A shell or nothing is none of its.
    pub(crate) fn shoot(
        &mut self,
        from: [f64; 3],
        dir: [f64; 3],
        end: f64,
        force: u8,
        at: f64,
    ) -> Option<([f64; 3], bool)> {
        let (id, length) = self.nearest(from, dir, end)?;
        if !self.parts[id].kind.breaks() {
            return None;
        }
        let hit = core::array::from_fn(|i| from[i] + dir[i] * length);
        self.contact = Some((id, hit));
        self.strike(id, force, at, [dir[0], dir[2]], hit[1]);
        let broke = self.parts[id].state.hp == 0;
        self.rest_rails(at);
        Some((hit, broke))
    }
    /// A blast in the open. The nearest point of each part it reached, and whether that part broke.
    pub(crate) fn blast(&mut self, source: [f64; 3], radius: f64, at: f64) -> Vec<([f64; 3], bool)> {
        let struck = self.pressure(source, source, radius, None, at);
        self.rest_rails(at);
        let met = |id: usize| {
            let (part, [x, y, z]) = (self.parts[id], source);
            let [dx, dy, dz] = part.to_surface(source);
            ([x + dx, y + dy, z + dz], part.state.hp == 0)
        };
        struck.into_iter().map(met).collect()
    }
    /// Whether a part still stands.
    pub(crate) fn stands(&self, id: usize) -> bool {
        self.parts[id].state.hp > 0
    }
    /// Which way the face of a part nearest a point on it looks.
    pub(crate) fn facing(&self, id: usize, at: [f64; 3]) -> [f64; 3] {
        let part = self.parts[id];
        let [x, y, z] = part.local(at);
        if part.stair != 0 {
            return part.stair_normal(y, z);
        }
        let gaps = [part.bounds.wx - x.abs(), min(y, part.bounds.high - y), part.bounds.wz - z.abs()];
        if gaps[1] <= gaps[0] && gaps[1] <= gaps[2] {
            return [0., if y * 2. > part.bounds.high { 1. } else { -1. }, 0.];
        }
        let [cos, sin] = part.axis;
        let (a, b) =
            if gaps[0] <= gaps[2] { (if x < 0. { -1. } else { 1. }, 0.) } else { (0., if z < 0. { -1. } else { 1. }) };
        [a * cos + b * sin, 0., b * cos - a * sin]
    }
    /// What a part is made of, as a hit on it looks and sounds.
    pub(crate) fn stuff(&self, id: usize) -> &'static str {
        match self.parts[id].kind {
            Kind::Piece if self.metal(id) => "metal",
            Kind::Shell | Kind::Piece | Kind::Deck => "wall",
            Kind::Bay => "crate",
            Kind::Rail | Kind::Gate | Kind::Nest | Kind::Bulkhead => "metal",
        }
    }
    /// Heat on everything breakable within reach of a point: a quarter of a panel's strength each fifth of a second.
    pub(crate) fn melt(&mut self, at: [f64; 3], reach: f64, now: f64) -> Vec<([f64; 3], bool)> {
        let near = |part: &Part| part.kind.breaks() && part.gap(at) < reach;
        let ids: Vec<usize> = self
            .fragile
            .iter()
            .map(|&id| usize::from(id))
            .filter(|&id| self.stands(id) && near(&self.parts[id]) && now - self.parts[id].state.at >= 0.19)
            .collect();
        for &id in &ids {
            self.strike(id, 1, now, [0., 0.], at[1]);
        }
        self.rest_rails(now);
        ids.into_iter().map(|id| (at, !self.stands(id))).collect()
    }
    /// Decide exposure before mutating neighbours. A surviving wall between a hit and a second row screens that row
    /// from the blast. `direct` is the part already struck.
    fn pressure(&mut self, hit: [f64; 3], source: [f64; 3], radius: f64, direct: Option<usize>, at: f64) -> Vec<usize> {
        let mut exposed = Vec::new();
        for id in self.fragile.iter().map(|&id| usize::from(id)) {
            let part = self.parts[id];
            if !part.kind.breaks() || part.state.hp == 0 || direct == Some(id) {
                continue;
            }
            let gap = part.gap(hit);
            if gap > radius {
                continue;
            }
            let line: [f64; 3] = core::array::from_fn(|i| part.centre[i] - source[i]);
            // Stop just before the shared edge of touching pieces.
            if self.nearest(source, part.to_surface(source), 1. - 1e-7).is_some_and(|(other, _)| other != id) {
                continue;
            }
            let norm = max(0.01, hypot(&line));
            exposed.push((id, blast_force(gap, radius), [line[0] / norm, line[2] / norm]));
        }
        for &(id, force, towards) in &exposed {
            self.strike(id, force, at, towards, hit[1]);
        }
        exposed.into_iter().map(|(id, ..)| id).collect()
    }
    fn strike(&mut self, id: usize, force: u8, at: f64, dir: [f64; 2], y: f64) {
        let stood = self.parts[id].state.hp > 0;
        Arc::make_mut(&mut self.parts)[id].strike(force, at, dir, y);
        if stood && self.parts[id].state.hp == 0 {
            self.broken.push(id as u16);
        }
    }
    /// A row of rails falls once both its bearings have.
    fn rest_rails(&mut self, at: f64) {
        for row in 0..self.rows.len() {
            let i = self.rows[row];
            if i + 3 < self.parts.len()
                && self.parts[i..i + 4].iter().all(|part| part.kind == Kind::Rail)
                && failed(self.parts[i].state, self.parts[i + 3].state)
            {
                for id in [i + 1, i + 2] {
                    self.strike(id, 4, at, [0., 0.], self.parts[id].base() + 0.25);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests;
