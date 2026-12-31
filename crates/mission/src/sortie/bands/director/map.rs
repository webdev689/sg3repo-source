//! On-demand view for local diagnostics. This does not tick, drain events, or advance
//! any of the generators. No public build, save, game snapshot or room frame includes it.
use super::*;
use crate::json::Text;
use alloc::string::String;

struct Group {
    id: usize,
    tier: &'static str,
    at: Point,
    from: Point,
    to: Point,
    count: u32,
    order: &'static str,
    alert: bool,
}

impl Group {
    fn write(&self, out: &mut Writer<'_>) {
        if self.count == 0 {
            return;
        }
        out.open("", "{");
        out.whole("id", self.id as u32);
        out.text("tier", self.tier);
        out.text("order", self.order);
        out.number("x", self.at[0]);
        out.number("z", self.at[1]);
        out.number("fromX", self.from[0]);
        out.number("fromZ", self.from[1]);
        out.number("toX", self.to[0]);
        out.number("toZ", self.to[1]);
        out.whole("count", self.count);
        out.flag("alert", self.alert);
        out.close("}");
    }
}

impl Run {
    /// Developer build only. The operation's actual population including distant orders.
    #[must_use]
    pub fn director_json(&self) -> String {
        let Some(crate::operation::Operation::Sortie(field)) = self.operation.as_deref() else {
            return String::from("null");
        };
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        field.map(self, &mut out);
        out.close("}");
        text.0
    }
}

impl Sortie {
    fn map(&self, run: &Run, out: &mut Writer<'_>) {
        let world = &self.director.world;
        let limit = self.rules().most as u32;
        out.whole("active", limit.saturating_sub(self.room(run)));
        out.whole("limit", limit);
        out.open("regions", "[");
        for site in &world.regions {
            out.open("", "{");
            out.number("x", site.at[0]);
            out.number("z", site.at[1]);
            out.whole("strength", site.strength);
            out.whole("reserve", site.reserve);
            out.text("control", site.control.name());
            out.close("}");
        }
        out.close("]");
        out.open("pressure", "[");
        let party = run.field_party();
        for (seat, body) in party.iter().enumerate() {
            let Some([x, z]) = *body else { continue };
            out.open("", "{");
            out.whole("seat", seat as u32);
            out.number("x", x);
            out.number("z", z);
            out.number("value", self.director.delay[seat]);
            out.close("}");
        }
        out.close("]");
        out.open("groups", "[");
        for (id, road) in world.roads.iter().enumerate() {
            let (at, to) = road.position(self.t);
            let near = party.iter().flatten().any(|&body| apart(at, body) < 185.);
            Group {
                id,
                tier: if near { "distant" } else { "strategic" },
                at,
                from: road.origin,
                to,
                count: world.remaining[id],
                order: road.order,
                alert: false,
            }
            .write(out);
        }
        let slots = world.roads.len();
        for (id, route) in self.director.routes.iter().enumerate() {
            if route.survivors.is_empty() {
                continue;
            }
            let (at, to) = route.leg(self.t);
            Group {
                id: slots + id,
                tier: "distant",
                at,
                from: route.origin,
                to,
                count: route.survivors.len() as u32,
                order: route.order,
                alert: false,
            }
            .write(out);
        }
        // Band slots grow throughout the sortie. Put guardians in the odd offsets, separate
        // from the even band offsets, so a newly created band never renumbers a guardian.
        let bands = slots + MAX_ROUTES;
        let mut live = alloc::vec![(0,[0.;2]);self.bands.len()];
        for foe in run.host.iter().filter(|foe| foe.hp > 0. && foe.kind != Kind::Nest) {
            if let Some(roam) = foe.roam {
                let (count, at) = &mut live[roam.band];
                if *count == 0 {
                    *at = [foe.x, foe.z];
                }
                *count += 1;
            } else if foe.kind == Kind::Bulwark {
                let at = [foe.x, foe.z];
                // Show the primary locked lane through windup and impact. Once committed,
                // a moving soldier cannot redirect the blow or the displayed arrow.
                let locked = foe.wind || foe.status == Status::Attack;
                let mark = if locked {
                    foe.volley.as_ref().and_then(|order| order.tracks.first()).map(|[_, end]| [end.x, end.z])
                } else if foe.t >= 0. {
                    run.guard_mark(foe)
                } else {
                    None
                };
                let to = mark.or_else(|| run.front.as_deref()?.guard_route(foe)).unwrap_or(at);
                Group {
                    id: bands + 2 * foe.id as usize + 1,
                    tier: "live",
                    at,
                    from: at,
                    to,
                    count: 1,
                    order: "bulwark",
                    alert: locked || mark.is_some(),
                }
                .write(out);
            }
        }
        for (id, (count, at)) in live.into_iter().enumerate().filter(|(_, (n, _))| *n > 0) {
            let band = &self.bands[id];
            let route = band.field.map(|slot| &self.director.routes[slot]);
            let from = route.map_or(band.bound, |route| route.origin);
            let intel = self.intelligence.order_of(id, band, self.t);
            let alert = band.wary(self.t);
            let order = if !intel.is_empty() {
                intel
            } else if band.assault {
                "assault"
            } else if band.sent {
                "raid"
            } else if alert {
                "search"
            } else if band.crossing.is_some() {
                "crossing"
            } else if let Some(route) = route {
                if route.called { "extraction" } else { route.order }
            } else if id < self.reserved() {
                "garrison"
            } else {
                "patrol"
            };
            let to =
                self.intelligence.retreat(id).map_or(if alert { band.seen } else { band.bound }, |[x, _, z]| [x, z]);
            Group {
                id: band.field.map_or(bands + 2 * id, |slot| slots + slot),
                tier: "live",
                at,
                from,
                to,
                count,
                order,
                alert,
            }
            .write(out);
        }
        out.close("]");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::{Value, parse};
    use crate::parts::{Spot, Volley};
    use crate::sortie::bands::travel::tests::{at, field_run, with};

    fn guardian(run: &Run) -> Value {
        let map = parse(&run.director_json()).expect("snapshot");
        let Some(Value::Array(groups)) = map.get("groups") else { panic!("groups") };
        groups.iter().find(|group| group.get("order").and_then(Value::text) == Some("bulwark")).expect("sentry").clone()
    }

    #[test]
    fn the_same_guardian_keeps_its_id_as_the_operation_adds_bands() {
        let mut run = field_run(&[], 1);
        run.spawn(Kind::Bulwark, 0., 12., 0.);
        let before = guardian(&run);
        with(&mut run, |sortie, _| sortie.bands.push(Band::new([9., 18.])));
        assert_eq!(before.get("id"), guardian(&run).get("id"));
    }

    #[test]
    fn the_guardians_visible_target_yields_to_the_locked_strike_until_it_lands() {
        let mut run = field_run(&[], 1);
        at(&mut run, 0, [0., 20.]);
        let index = run.spawn(Kind::Bulwark, 0., 12., 0.);
        assert_eq!(run.guard_mark(&run.host[index]), Some([0., 20.]));
        let before = run.fingerprint();
        let seen = guardian(&run);
        assert_eq!(run.fingerprint(), before);
        assert_eq!(seen.get("alert"), Some(&Value::Bool(true)));
        assert_eq!(seen.get("toZ").and_then(Value::number), Some(20.));
        let foe = &mut run.host[index];
        foe.wind = true;
        foe.volley = Some(Volley {
            tracks: alloc::vec![[Spot { x: 0., z: 12. }, Spot { x: 0., z: 18. }]],
            phase: 0,
            radius: 1.,
            power: 18.,
            start: 0.,
            finish: 1.,
        });
        assert_eq!(guardian(&run).get("toZ").and_then(Value::number), Some(18.));
        run.host[index].wind = false;
        run.host[index].status = Status::Attack;
        assert_eq!(guardian(&run).get("toZ").and_then(Value::number), Some(18.));
    }

    #[test]
    fn each_company_page_lists_the_same_seats_in_order() {
        let mut run = field_run(&[], 4);
        let before = run.director_json();
        for seat in 1..4 {
            run.as_commander(seat, |run| assert_eq!(run.director_json(), before));
        }
    }
}
