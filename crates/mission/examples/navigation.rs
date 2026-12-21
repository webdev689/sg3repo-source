//! Offline inspection of the mission's navigation fields. Run from the checkout with a staged STARGRIM_REFERENCE:
//! cargo run --release -p mission --example navigation -- ../Stargrim-Navigation.html
//! A view shows a bounded survey of the ground floor. The only actors are independent probes of the routes.
//! Its browser follows the successors emitted by Rust. It never estimates a walkable cell or chooses a neighbour.

use mission::foes::mesh::{self, Apron, Body, Vessel, Wreck};
use mission::json::{Text, Writer};
use mission::navigation::planning::check_stage;
use mission::navigation::{Bounds, Cell, Collider, Flow, Stream, Terrain, TileMap, Travel};
use mission::{Command, Input, Options, Profile, Run, Step};
use std::io::Write;
use std::process::Stdio;

const SIDE: usize = 32;
const BODIES: [(Body, &str); 6] = [
    (Body::Skitterling, "Skitterling"),
    (Body::Husk, "Husk"),
    (Body::Soldier, "Rifleman"),
    (Body::Civilian, "Civilian"),
    (Body::Bulwark, "Bulwark"),
    (Body::Panther, "Panther"),
];

struct Site<'a> {
    name: &'a str,
    bounds: Bounds,
    start: [f64; 2],
    targets: [[f64; 2]; 2],
    labels: [&'a str; 2],
}

enum Source<'a> {
    Fixed(&'a dyn Terrain, &'a [Collider]),
    Yard(&'a Run),
}

struct Variant<'a> {
    name: &'a str,
    details: &'a str,
    source: Source<'a>,
    zone: Option<(Bounds, u16)>,
}

fn point(out: &mut Writer<'_>, key: &str, coords: impl IntoIterator<Item = f64>) {
    out.open(key, "[");
    for coord in coords {
        out.number("", coord);
    }
    out.close("]");
}

fn footprint(collider: &Collider) -> Bounds {
    let (min_x, min_y, max_x, max_y) = match collider {
        Collider::Block(block) | Collider::Trunk(block) => (block.min_x, block.min_y, block.max_x, block.max_y),
        Collider::Ramp(ramp) => (ramp.min_x, ramp.min_y, ramp.max_x, ramp.max_y),
    };
    Bounds { min_x, min_y, max_x, max_y }
}

fn rectangle(out: &mut Writer<'_>, key: &str, bounds: Bounds) {
    point(out, key, [bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y]);
}

fn run(step: Step) -> Run {
    let options = Options { assist: false, story: false, steady: false };
    let mut session = Run::new(Profile::new_file(), None, options, 1847);
    session.start(step);
    session
}

fn survey() -> String {
    let mut text = Text::default();
    let out = &mut Writer::new(&mut text);
    out.open("", "[");
    let mut wreck = run(Step::Breach);
    let closed = mesh::colliders(&wreck);
    wreck.breach_at = Some(wreck.t);
    let breached = mesh::colliders(&wreck);
    wreck.turbine_at = Some(wreck.t);
    wreck.t += 2.;
    let open = mesh::colliders(&wreck);
    let gallery = |min_y| Bounds { min_y, max_y: min_y + 29., ..mesh::BOUNDS };
    Site {
        name: "Turbine gallery",
        bounds: gallery(182.5),
        start: [-24., 196.],
        targets: wreck.route.sites(wreck.step).expect("power buses"),
        labels: ["West bus", "East bus"],
    }
    .record(
        out,
        &[
            Variant {
                name: "Sealed",
                details: "The demolition plate isolates the west bus. The bridge is retracted.",
                source: Source::Fixed(&Wreck, &closed),
                zone: None,
            },
            Variant {
                name: "Breach",
                details: "The plate is gone. The east ledge still requires climbing clearance.",
                source: Source::Fixed(&Wreck, &breached),
                zone: None,
            },
            Variant {
                name: "Bridge",
                details: "The turbine deck spans the well. The fixed safety screens remain.",
                source: Source::Fixed(&Wreck, &open),
                zone: None,
            },
        ],
    );
    let archive = run(Step::Survivors);
    let recorders = mesh::colliders(&archive);
    Site {
        name: "Archive",
        bounds: gallery(55.5),
        start: [-11.5, 65.9],
        targets: archive.route.sites(archive.step).expect("recorders"),
        labels: ["West recorder", "East recorder"],
    }
    .record(
        out,
        &[
            Variant {
                name: "Clear",
                details: "Survey both recorder sites among the archive partitions.",
                source: Source::Fixed(&Wreck, &recorders),
                zone: None,
            },
            Variant {
                name: "Danger",
                details: "Test zone with six times the travel cost. The geometry stays intact.",
                source: Source::Fixed(&Wreck, &recorders),
                zone: Some((Bounds { min_x: -5., max_x: 5., min_y: 64.5, max_y: 69. }, 6)),
            },
        ],
    );
    let field = run(Step::Pad);
    let mut impact = run(Step::Pad);
    impact.host.clear();
    impact.player.pitch = 0.;
    impact.player.x = 16.;
    impact.player.z = -90.;
    impact.command(Command::SelectStrike);
    impact.tick(&Input::default());
    impact.command(Command::Ordnance);
    for _ in 0..144 {
        impact.tick(&Input::default());
    }
    assert!(Apron(&impact).height_at(16., -110.) < -0.5);
    Site {
        name: "Relay yard",
        bounds: mesh::APRON_BOUNDS,
        start: [0., -94.],
        targets: field.route.sites(field.step).expect("ground relays"),
        labels: ["West relay", "East relay"],
    }
    .record(
        out,
        &[
            Variant {
                name: "Clear",
                details: "The field has two relay sites. Compare footing past the salvage panels.",
                source: Source::Yard(&field),
                zone: None,
            },
            Variant {
                name: "Strike",
                details: "An orbital strike excavates the yard and destroys salvage panels.",
                source: Source::Yard(&impact),
                zone: None,
            },
            Variant {
                name: "Exclusion",
                details: "After the strike, a test exclusion closes the middle of the yard.",
                source: Source::Yard(&impact),
                zone: Some((Bounds { min_x: -20., max_x: 20., min_y: -119., max_y: -102. }, 0)),
            },
        ],
    );
    Site {
        name: "Vessel",
        bounds: mesh::VESSEL_BOUNDS,
        start: [0., -6.15],
        targets: [[0., -14.], [0., 15.]],
        labels: ["Aft probe", "Forward probe"],
    }
    .record(
        out,
        &[
            Variant {
                name: "Clear",
                details: "Deck fixtures and door trim constrain the path to the forward rail.",
                source: Source::Fixed(&Vessel, &[]),
                zone: None,
            },
            Variant {
                name: "Lockdown",
                details: "A test exclusion cuts the central passage. Try the aft probe.",
                source: Source::Fixed(&Vessel, &[]),
                zone: Some((Bounds { min_x: -2., max_x: 4., min_y: -1., max_y: 1. }, 0)),
            },
        ],
    );
    out.close("]");
    text.0
}

impl Site<'_> {
    fn record(&self, out: &mut Writer<'_>, variants: &[Variant<'_>]) {
        out.open("", "{");
        out.text("name", self.name);
        point(out, "start", self.start);
        rectangle(out, "extent", self.bounds);
        out.open("targets", "[");
        for (name, target) in self.labels.iter().zip(self.targets) {
            out.open("", "{");
            out.text("name", name);
            point(out, "point", target);
            out.close("}");
        }
        out.close("]");
        out.open("bodies", "[");
        for (body, name) in BODIES {
            let profile = body.agent();
            let map = TileMap::new(self.bounds, profile, SIDE).expect("valid map");
            out.open("", "{");
            out.text("name", name);
            out.number("radius", profile.radius);
            out.number("height", profile.height);
            out.number("step", profile.climb);
            out.number("pace", profile.walk_pace);
            out.number("scale", profile.cell_size);
            out.number("tile", SIDE as f64);
            out.number("w", map.width() as f64);
            out.number("h", map.height() as f64);
            out.number("total", map.len() as f64);
            out.open("variants", "[");
            let mut stream = Stream::new(map);
            stream.focus(self.bounds);
            let mut yard = mesh::ApronChanges::default();
            for variant in variants {
                let apron;
                let walls;
                let (ground, colliders): (&dyn Terrain, &[Collider]) = match variant.source {
                    Source::Fixed(terrain, solids) => {
                        stream.sync(solids);
                        (terrain, solids)
                    }
                    Source::Yard(run) => {
                        yard.sync(run, &mut stream);
                        apron = Apron(run);
                        walls = mesh::apron_colliders(run);
                        (&apron, &walls)
                    }
                };
                self.variant(out, &mut stream, variant, ground, colliders);
            }
            out.close("]");
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }

    fn variant(
        &self,
        out: &mut Writer<'_>,
        stream: &mut Stream,
        variant: &Variant<'_>,
        ground: &dyn Terrain,
        colliders: &[Collider],
    ) {
        let feet = |[x, y]: [f64; 2]| [x, y, ground.height_at(x, y)];
        out.open("", "{");
        out.text("name", variant.name);
        out.text("details", variant.details);
        out.open("dirty", "[");
        for index in 0..stream.map().len() {
            if stream.map().tile(index).is_none() {
                out.number("", index as f64);
            }
        }
        out.close("]");
        let count = stream.pending();
        assert_eq!(stream.advance(ground, count), count);
        assert_eq!(stream.failed(), 0);
        let map = stream.map();
        let mut travel = Travel::default();
        if let Some((area, cost)) = variant.zone {
            travel.zone(area, -100., 100., cost);
            rectangle(out, "zone", area);
            out.whole("factor", cost.into());
        }
        out.open("walls", "[");
        for bounds in colliders.iter().map(footprint) {
            if bounds.max_y > self.bounds.min_y && bounds.min_y < self.bounds.max_y {
                rectangle(out, "", bounds);
            }
        }
        out.close("]");
        let mesh = mission::navigation::NavMesh::new(map);
        out.open("faces", "[");
        for face in mesh.polygons() {
            rectangle(out, "", face.bounds);
        }
        out.close("]");
        let size = map.agent().cell_size;
        let mut cells = Vec::new();
        out.open("surface", "[");
        for y in 0..map.height() {
            for x in 0..map.width() {
                let east = self.bounds.min_x + (x as f64 + 0.5) * size;
                let south = self.bounds.min_y + (y as f64 + 0.5) * size;
                let cell = map.cell(feet([east, south]));
                cells.push(cell);
                if let Some(place) = cell {
                    out.number("", libm::round(map.centre(place).expect("walkable")[2] * 100.));
                } else if ground.stands_at(east, south) {
                    out.number("", -9999.);
                } else {
                    out.null("");
                }
            }
        }
        out.close("]");
        out.open("fields", "[");
        for target in self.targets {
            Self::field(out, map, &travel, &cells, feet(self.start), feet(target));
        }
        out.close("]");
        out.close("}");
    }

    fn field(
        out: &mut Writer<'_>,
        map: &TileMap,
        travel: &Travel,
        cells: &[Option<Cell>],
        start: [f64; 3],
        goal: [f64; 3],
    ) {
        let issues = check_stage(map, travel, &[start], goal);
        let end = map.cell(goal);
        let search = end.and_then(|point| Flow::to(map, point, travel));
        out.open("", "{");
        out.text(
            "report",
            issues.first().map_or("Clear", |issue| match issue {
                mission::navigation::planning::Issue::NoRoute { .. } => "Disconnected",
                mission::navigation::planning::Issue::Blocked(_) => "Excluded",
                mission::navigation::planning::Issue::Unplaced(_) => "No clearance",
                mission::navigation::planning::Issue::NoSpawns => "No start",
            }),
        );
        let reachable = map.cell(start).and_then(|at| search.as_ref().and_then(|flow| flow.cost(map, at)));
        assert_eq!(issues.is_empty(), reachable.is_some(), "survey must match stage validation");
        let mut arrows = String::with_capacity(cells.len());
        out.open("cost", "[");
        for cell in cells {
            let entry =
                cell.and_then(|at| search.as_ref().and_then(|flow| flow.cost(map, at).map(|cost| (at, flow, cost))));
            if let Some((at, flow, cost)) = entry {
                out.whole("", u32::try_from(cost).expect("survey cost fits"));
                let next = flow.next(map, at).unwrap_or(at);
                let dx = next.x as isize - at.x as isize;
                let dy = next.y as isize - at.y as isize;
                assert!(dx.abs() <= 1 && dy.abs() <= 1);
                assert_eq!(cells[next.y * map.width() + next.x], Some(next), "a survey can only show one level");
                assert_eq!(cost == 0, at == next);
                assert!(at == next || flow.cost(map, next).is_some_and(|lower| lower < cost));
                arrows.push((b'0' + ((dy + 1) * 3 + dx + 1) as u8) as char);
            } else {
                arrows.push('-');
                out.null("");
            }
        }
        out.close("]");
        out.text("arrows", &arrows);
        out.close("}");
    }
}

// Bake the approved page's typography, license texts, wordmark and panel finishes into the report if staged.
// No CDN, external scripts, runtime fetches or build dependencies beyond the workspace's Node.
const ASSEMBLE: &str = r#"
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { ART } from './client/src/platform/art.ts';
import { pauseStyle } from './client/src/page/pauseStyle.ts';
import { starfarerSurface } from './client/src/page/starfarerSurface.ts';
const root = process.env.STARGRIM_REFERENCE;
function asset(key) {
  const [path, hash] = ART[key];
  const bytes = readFileSync(join(root, path));
  if (createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('Mismatched asset ' + key);
  return bytes;
}
const shell = readFileSync('crates/mission/examples/navigation/view.html','utf8');
const css = readFileSync('crates/mission/examples/navigation/map.css','utf8');
let style = pauseStyle.split('#pause .pSymbol')[0] + starfarerSurface.split('#pause:has')[0];
if (!style.includes('--plate:') || !style.includes('--gold:')) throw Error('Check pause surface styles');
let brand = 'STARGRIM';
if (root) {
  for (const [font, key] of [['DM','dm-mono'], ['Space','space-grotesk'], ['Barlow','barlow']]) {
    const file = asset('fonts/'+key).toString('base64');
    const license = asset('fonts/'+key+'-licence').toString('utf8');
    style += '/*'+license+'*/@font-face{font-family:'+font+';src:url(data:font/woff2;base64,'+file+')}';
  }
  brand = '<img alt="Stargrim" src="data:image/png;base64,'+asset('pause/logo').toString('base64')+'">';
}
const capture = gzipSync(readFileSync(0), { level: 7 }).toString('base64');
process.stdout.write(shell.replace('/* SHELL */',()=>style + css).replace('<!-- BRAND -->',()=>brand)
  .replace('DATA_PAYLOAD',()=>capture));
"#;

fn main() -> std::io::Result<()> {
    let output = std::env::args_os().nth(1).expect("pass an output HTML path outside the checkout");
    let capture = survey();
    let mut child = std::process::Command::new("node")
        .args(["--input-type=module", "-e", ASSEMBLE])
        .current_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../.."))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()?;
    child.stdin.take().expect("input pipe").write_all(capture.as_bytes())?;
    let page = child.wait_with_output()?;
    assert!(page.status.success(), "could not assemble the survey");
    std::fs::write(output, page.stdout)
}
