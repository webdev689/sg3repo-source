use super::{Cast, Enemy, Writer};
use crate::state::point;

impl Enemy {
    pub(crate) fn write_intent(&self, out: &mut Writer<'_>, now: f64) {
        let intent = &self.intent;
        if let Some(cast) = &intent.cast
            && self.hp > 0.
        {
            cast.write(out, now);
        }
        if intent.disabled != 0 {
            out.whole("limbs", u32::from(intent.disabled));
        }
        if intent.protected > now {
            out.number("guardedUntil", intent.protected);
        }
        if intent.rallied > now {
            out.number("ralliedUntil", intent.rallied);
        }
        if intent.next != 0. || intent.protected != 0. || intent.rallied != 0. {
            out.unseen(|w| {
                w.number("decide", intent.next);
                w.number("exposed", intent.exposed);
                w.whole("watch", intent.watch);
                w.whole("attempt", intent.attempt);
                w.number("protected", intent.protected);
                w.number("rallied", intent.rallied);
                w.flag("follow", intent.follow);
                if let Some(action) = intent.last {
                    w.text("lastMove", action.name());
                }
                for &(action, ready) in &intent.cooldowns {
                    w.number(action.name(), ready);
                }
            });
        }
    }
}
impl Cast {
    fn write(&self, out: &mut Writer<'_>, now: f64) {
        let spec = self.action.spec();
        out.open("assault", "{");
        out.text("move", self.action.name());
        out.whole("victim", if self.field { u32::MAX } else { self.victim });
        out.number("born", self.born);
        out.number("age", now - self.born);
        out.number("wind", spec.wind);
        out.number("active", spec.active);
        out.number("end", self.end());
        out.whole("beat", u32::from(self.beat));
        out.whole("hits", u32::from(self.hits()));
        out.flag("hit", self.hit);
        out.flag("held", self.held);
        if let Some(triggered) = self.triggered {
            out.number("triggeredAt", triggered);
        }
        point(out, "origin", self.origin);
        point(out, "target", self.target);
        point(out, "path", self.path);
        out.number("radius", spec.radius);
        out.open("lanes", "[");
        for &lane in &self.lanes {
            point(out, "", lane);
        }
        out.close("]");
        out.unseen(|w| {
            w.whole("recipient", self.victim);
            for &id in &self.remains {
                w.whole("remains", id);
            }
            w.flag("field", self.field);
            w.flag("spent", self.spent);
            w.whole("disabled", u32::from(self.wounds));
            w.number("health", self.health);
            w.number("floor", self.floor);
        });
        out.close("}");
    }
}
