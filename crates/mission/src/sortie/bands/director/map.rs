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
        for (seat, body) in run.standing() {
            if run.squad.as_ref().is_some_and(|party| party.is_away(seat)) {
                continue;
            }
            out.open("", "{");
            out.whole("seat", seat as u32);
            out.number("x", body.x);
            out.number("z", body.z);
            out.number("value", self.director.delay[seat]);
            out.close("}");
        }
        out.close("]");
        out.open("groups", "[");
        for (id, road) in world.roads.iter().enumerate() {
            let (at, to) = road.position(self.t);
            let near = run.nearest(at[0], at[1]) < 185.;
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
                let to = run.front.as_deref().and_then(|front| front.guard_route(foe)).unwrap_or(at);
                Group {
                    id: bands + self.bands.len() + foe.id as usize,
                    tier: "live",
                    at,
                    from: at,
                    to,
                    count: 1,
                    order: "bulwark",
                    alert: false,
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
                id: band.field.map_or(bands + id, |slot| slots + slot),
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
