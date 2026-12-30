//! The run as the page reads it: its state as JSON under the reference's own names (`step`, `p.x`, `host[i].status`,
//! `hitKind`, ...), and a fingerprint of the same and of what no page reads (`Writer::unseen`), every number to the
//! bit, so the room and the page can tell they agree. One writer serves both.

use crate::json::{Fingerprint, Text, Writer};
use crate::parts::{Enemy, Frag, GrenadeKind, Mark, Pod, Thrown, Volley};
use crate::run::Run;
use alloc::string::String;
use alloc::vec::Vec;

/// A number that may not be there, as `null` when it is not.
fn maybe(out: &mut Writer<'_>, key: &str, value: Option<f64>) {
    match value {
        Some(value) => out.number(key, value),
        None => out.null(key),
    }
}

/// `[x, y, z]`.
pub(crate) fn point(out: &mut Writer<'_>, key: &str, at: [f64; 3]) {
    out.open(key, "[");
    for value in at {
        out.number("", value);
    }
    out.close("]");
}

/// A volley's fields, inside an object already open.
fn volley(out: &mut Writer<'_>, volley: &Volley) {
    out.open("tracks", "[");
    for track in &volley.tracks {
        out.open("", "[");
        for spot in track {
            out.open("", "{");
            out.number("x", spot.x);
            out.number("z", spot.z);
            out.close("}");
        }
        out.close("]");
    }
    out.close("]");
    out.whole("phase", volley.phase);
    out.number("radius", volley.radius);
    out.number("power", volley.power);
    out.number("start", volley.start);
    out.number("finish", volley.finish);
}

pub(crate) fn enemy(out: &mut Writer<'_>, foe: &Enemy, sunk: f64, now: f64) {
    out.open("", "{");
    out.text("kind", foe.kind.name());
    foe.write_intent(out, now);
    // Only Expedition hunters report their pursuit state.
    if let Some(spoor) = foe.spoor {
        spoor.write(out, foe);
    }
    if foe.form != 0 {
        out.text("form", crate::rank::guardian_name(foe.form));
    }
    if let Some(gait) = foe.gait {
        out.number("bearing", gait.bearing);
        out.number("stride", gait.stride);
        out.number("travel", gait.travel);
    }
    if let Some(flicker) = &foe.flicker {
        flicker.write(out);
    }
    out.number("x", foe.x);
    out.number("z", foe.z);
    out.whole("id", foe.id);
    if let Some(at) = foe.stagger {
        out.unseen(|out| out.number("stagger", at));
    }
    if let Some(id) = foe.claw_hull {
        out.unseen(|out| out.whole("clawHull", id));
    }
    if let Some(id) = foe.crushed_by {
        out.unseen(|out| out.whole("crushedBy", id));
    }
    out.number("t", foe.t);
    out.number("appearance", foe.appearance);
    if let Some(contact) = foe.contact {
        out.text("contact", contact.name());
        let stumble = contact.stumble(foe.t);
        if stumble > 0. && foe.hp > 0. {
            out.number("stumble", stumble);
        }
    }
    if foe.lift != 0. {
        out.number("lift", foe.lift);
    }
    if let Some(climb) = foe.climb {
        climb.write(out);
    }
    if sunk > 0. {
        out.number("sunk", sunk);
    }
    out.text("rank", foe.rank.name());
    out.number("hp", foe.hp);
    out.number("full", foe.full);
    out.text("status", foe.status.name());
    out.number("age", foe.age);
    if foe.march.is_some_and(|march| march.tends()) {
        out.flag("tends", true);
    }
    out.number("hurt", foe.hurt);
    out.number("cool", foe.cool);
    out.whole("mask", foe.mask);
    out.open("parts", "[");
    for part in foe.parts {
        out.number("", part);
    }
    out.close("]");
    out.unseen(|out| out.whole("round", foe.round));
    out.flag("wind", foe.wind);
    out.flag("dealt", foe.dealt);
    match &foe.volley {
        Some(locked) => {
            out.open("volley", "{");
            volley(out, locked);
            out.close("}");
        }
        None => out.null("volley"),
    }
    match &foe.echo {
        Some(echo) => {
            out.open("echo", "[");
            for recent in echo {
                match recent {
                    Some(recent) => {
                        out.open("", "{");
                        out.number("was", recent.was);
                        out.number("born", recent.born);
                        out.close("}");
                    }
                    None => out.null(""),
                }
            }
            out.close("]");
        }
        None => out.null("echo"),
    }
    maybe(out, "shattered", foe.shattered);
    out.unseen(|out| maybe(out, "lastBreak", foe.last_break.map(f64::from)));
    maybe(out, "downAt", foe.down_at);
    out.unseen(|out| maybe(out, "killAt", foe.kill_at));
    maybe(out, "broodId", foe.brood_id.map(f64::from));
    out.unseen(|out| out.flag("severed", foe.severed));
    if let Some(direction) = foe.blade_cut {
        out.text("bladeCut", direction);
    }
    #[allow(clippy::cast_precision_loss, reason = "a shoulder, 0 or 1")]
    maybe(out, "firstBreak", foe.first_break.map(|j| j as f64));
    match foe.rage {
        Some(rage) => {
            out.open("rage", "{");
            out.number("born", rage.born);
            out.number("end", rage.end);
            out.close("}");
        }
        None => out.null("rage"),
    }
    out.open("wounds", "[");
    for wound in &foe.wounds {
        out.open("", "{");
        #[allow(clippy::cast_precision_loss, reason = "a shoulder, 0 or 1")]
        out.number("j", wound.j as f64);
        for (key, value) in [("x", wound.x), ("y", wound.y), ("z", wound.z), ("yaw", wound.yaw), ("born", wound.born)] {
            out.number(key, value);
        }
        out.unseen(|out| {
            out.number("next", wound.next);
            out.whole("n", wound.n);
        });
        out.close("}");
    }
    out.close("]");
    out.open("drops", "[");
    for drop in &foe.drops {
        out.open("", "{");
        for (key, value) in [
            ("x", drop.x),
            ("y", drop.y),
            ("z", drop.z),
            ("vx", drop.vx),
            ("vy", drop.vy),
            ("vz", drop.vz),
            ("born", drop.born),
        ] {
            out.number(key, value);
        }
        out.flag("amber", drop.amber);
        out.number("flight", drop.flight);
        out.close("}");
    }
    out.close("]");
    maybe(out, "downYaw", foe.down_yaw);
    if let Some(id) = foe.scavenger {
        out.unseen(|out| out.whole("scavenger", id));
    }
    if let Some(rifle) = &foe.rifle {
        out.open("rifle", "{");
        rifle.write(foe, now, out);
        out.close("}");
    }
    if foe.kind == crate::tables::Kind::Soldier {
        foe.fallout.write(out);
    }
    foe.ordeal.write(out);
    out.close("}");
}

/// A brood pod, under the reference's names.
fn pod(out: &mut Writer<'_>, pod: &Pod) {
    out.open("", "{");
    out.whole("id", pod.id);
    out.text("kind", "pod");
    for (key, value) in [("x", pod.x), ("z", pod.z), ("fromX", pod.from_x), ("fromZ", pod.from_z), ("born", pod.born)] {
        out.number(key, value);
    }
    out.number("hatch", pod.hatch);
    maybe(out, "hatched", pod.hatched);
    maybe(out, "cancelled", pod.cancelled);
    out.flag("shot", pod.shot);
    out.close("}");
}

pub(crate) fn frag(out: &mut Writer<'_>, flying: &Frag) {
    out.open("frag", "{");
    if flying.grenade.kind != GrenadeKind::Frag {
        out.text("kind", flying.grenade.kind.name());
    }
    if flying.grenade.kind != GrenadeKind::Frag || flying.grenade.grade > 0 {
        out.whole("grade", flying.grenade.grade);
    }
    for (key, value) in
        [("x", flying.x), ("y", flying.y), ("z", flying.z), ("vx", flying.vx), ("vy", flying.vy), ("vz", flying.vz)]
    {
        out.number(key, value);
    }
    point(out, "origin", flying.origin);
    out.number("yaw", flying.yaw);
    out.number("pitch", flying.pitch);
    out.number("age", flying.age);
    out.number("born", flying.born);
    out.open("hits", "[");
    for hit in &flying.hits {
        out.open("", "{");
        for (key, value) in
            [("x", hit.x), ("y", hit.y), ("z", hit.z), ("age", hit.age), ("born", hit.born), ("impulse", hit.impulse)]
        {
            out.number(key, value);
        }
        out.close("}");
    }
    out.close("]");
    out.whole("ticks", flying.ticks);
    out.flag("out", flying.out);
    out.number("seed", flying.seed);
    out.close("}");
}

impl Thrown {
    /// A beacon in the air, or lying where it fell.
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("thrown", "{");
        point(out, "origin", self.origin);
        for (key, value) in [
            ("fromX", self.from_x),
            ("fromZ", self.from_z),
            ("x", self.x),
            ("z", self.z),
            ("yaw", self.yaw),
            ("pitch", self.pitch),
            ("reach", self.reach),
        ] {
            out.number(key, value);
        }
        out.close("}");
    }
}

impl Run {
    /// The run's state as JSON, under logic.js's names.
    #[must_use]
    pub fn state_json(&self) -> String {
        self.written(true)
    }

    /// The same for a page that keeps the `marks` it read last, which it leaves out where they are still the run's.
    /// All of them are compared, as a pool grows where it lies.
    #[must_use]
    pub fn state_after(&self, marks: &mut Vec<Mark>) -> String {
        let changed = *marks != self.marks;
        if changed {
            marks.clone_from(&self.marks);
        }
        self.written(changed)
    }

    fn written(&self, marks: bool) -> String {
        // Room for most of them at once, in place of growing to it again each tick.
        let mut text = Text(String::with_capacity(32 << 10));
        self.write(&mut Writer::new(&mut text), marks);
        text.0
    }

    /// A fingerprint of everything `state_json` writes and of what it leaves out, every number by its bits.
    #[must_use]
    pub fn fingerprint(&self) -> u64 {
        let mut print = Fingerprint::default();
        self.write(&mut Writer::new(&mut print), true);
        print.0
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, marks: bool) {
        out.open("", "{");
        out.text("step", self.step.name());
        self.write_rack(out);
        out.unseen(|out| {
            for &(slot, until) in &self.grip_grace {
                out.whole("graceSlot", slot);
                out.number("graceUntil", until);
            }
        });
        if let Some(land) = &self.land {
            land.write(out);
        }
        self.write_worlds(out);
        self.write_operation(out);
        self.write_squad(out);
        self.write_vehicles(out);
        self.write_gunner(out);
        self.write_door(out);
        self.write_tail(out);
        self.write_allies(out);
        if let Some(pursuit) = &self.pursuit {
            pursuit.write(out);
        }
        if self.tool.is_some() {
            out.flag("tool", true);
        }
        out.number("t", self.t);
        out.number("age", self.age);
        out.number("furthestZ", self.furthest_z);
        out.number("bridge", self.bridge());
        out.number("fallAt", self.fall_at.unwrap_or(-1.));
        out.number("scoutAge", self.scout_at.map_or(-1., |at| self.t - at));
        if let Some(rescue) = self.rescue {
            out.open("rescue", "{");
            out.text("phase", rescue.phase().name());
            out.number("age", rescue.age());
            out.close("}");
        }
        if self.contact_closed() {
            out.flag("contactClosed", true);
        }
        out.number("act", self.act);
        out.text("action", self.action.name());
        if self.squad.is_some() || self.soldier.melee != crate::blade::Melee::Honorblade || self.soldier.melee_tier != 0
        {
            out.text("melee", self.soldier.melee.name());
            if self.soldier.melee_tier != 0 {
                out.whole("meleeTier", self.soldier.melee_tier);
            }
        }
        self.write_hollow(out);
        self.blade.write(out, self.soldier.melee, self.t);
        self.write_utility(out);
        out.flag("paused", self.paused);
        out.flag("dead", self.dead);
        out.open("ammo", "{");
        for (gun, rounds) in &self.ammo {
            out.whole(gun.name(), *rounds);
        }
        out.close("}");
        match self.gun {
            Some(gun) => out.text("gun", gun.name()),
            None => out.null("gun"),
        }
        self.write_armory(out);
        let me = &self.player;
        out.open("p", "{");
        for (key, value) in [
            ("x", me.x),
            ("z", me.z),
            ("y", me.y),
            ("yaw", me.yaw),
            ("pitch", me.pitch),
            ("hp", me.hp),
            ("lag", me.lag),
            ("stam", me.stam),
            ("vx", me.vx),
            ("vz", me.vz),
            ("bob", me.bob),
        ] {
            out.number(key, value);
        }
        out.flag("tired", me.tired);
        me.motion.write(self.boost_rank().unwrap_or(1), out);
        self.write_ring(out, me);
        out.close("}");
        self.write_soldier(out);
        self.wells.write(out);
        out.open("host", "[");
        for foe in &self.host {
            enemy(out, foe, self.sunk(foe), self.t);
        }
        out.close("]");
        if !self.fletcher.is_empty() {
            out.open("fletcher", "[");
            for target in &self.fletcher {
                if let Some([x, z]) = target {
                    out.open("", "[");
                    out.number("", *x);
                    out.number("", *z);
                    out.close("]");
                } else {
                    out.null("");
                }
            }
            out.close("]");
        }
        out.open("brood", "[");
        for each in &self.brood {
            pod(out, each);
        }
        out.close("]");
        out.unseen(|out| {
            out.whole("broodCalls", self.brood_calls);
            out.whole("broodKills", self.brood_kills);
            out.whole("podsBroken", self.pods_broken);
            maybe(out, "seededAt", self.seeded_at);
        });
        match &self.note {
            Some(note) => {
                out.open("note", "{");
                out.text("who", &note.who);
                out.text("text", &note.text);
                out.number("end", note.end);
                out.number("born", note.born);
                out.close("}");
            }
            None => out.null("note"),
        }
        out.whole("wave", self.wave);
        self.route.write(self.step, out);
        out.number("shake", self.shake);
        out.number("hit", self.hit);
        out.number("hurt", self.hurt);
        out.text("hitKind", self.hit_kind.name());
        maybe(out, "from", self.from);
        if self.hurt > 0. {
            out.open("incoming", "[");
            for wound in self.incoming.iter().filter(|w| self.t - w.born < 0.65) {
                out.open("", "{");
                out.number("born", wound.born);
                out.number("bearing", wound.bearing);
                out.number("loss", wound.loss);
                out.close("}");
            }
            out.close("]");
        }
        out.unseen(|out| out.whole("n", self.n));
        if marks {
            out.open("marks", "[");
            for mark in &self.marks {
                out.open("", "{");
                out.number("x", mark.x);
                out.number("z", mark.z);
                out.text("type", mark.kind.name());
                out.number("radius", mark.radius);
                out.number("level", mark.level);
                out.number("seed", f64::from(mark.seed));
                out.number("born", mark.born);
                out.close("}");
            }
            out.close("]");
        }
        match self.discharge {
            Some(at) => {
                out.open("discharge", "{");
                out.number("x", at.x);
                out.number("y", at.y);
                out.number("z", at.z);
                out.number("born", at.born);
                out.close("}");
            }
            None => out.null("discharge"),
        }
        match &self.shock {
            Some(shock) => {
                out.open("shock", "{");
                volley(out, &shock.volley);
                out.number("born", shock.born);
                out.number("contactX", shock.contact_x);
                out.number("contactZ", shock.contact_z);
                out.unseen(|out| out.number("contactYaw", shock.contact_yaw));
                out.whole("contactMask", shock.contact_mask);
                out.open("clawHits", "[");
                for hit in shock.claw_hits {
                    out.open("", "[");
                    out.number("", hit[0]);
                    out.number("", hit[1]);
                    out.close("]");
                }
                out.close("]");
                out.close("}");
            }
            None => out.null("shock"),
        }
        match self.trace {
            Some(trace) => trace.write(out),
            None => out.null("trace"),
        }
        out.flag("sprint", self.sprint);
        out.text("ordnance", self.ordnance.name());
        self.write_support(out);
        self.write_works(out);
        match self.thrown {
            Some(thrown) => thrown.write(out),
            None => out.null("thrown"),
        }
        out.text("respawn", self.respawn.name());
        out.number("aim", self.aim);
        out.number("recoil", self.recoil);
        out.number("walk", self.walk);
        out.unseen(|out| out.number("stepTimer", self.step_timer));
        out.number("door", self.door);
        out.whole("kills", self.kills);
        self.loot.write(out);
        out.number("alarm", self.alarm);
        self.damage.write(out);
        self.write_walls(out);
        out.open("used", "{");
        for (id, at) in self.used.iter().enumerate() {
            if let Some(at) = at {
                out.number(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"][id], *at);
            }
        }
        out.close("}");
        out.number("repair", self.repair);
        maybe(out, "amount", self.amount);
        out.unseen(|out| {
            out.whole("chain", self.chain);
            out.number("lastKill", self.last_kill);
        });
        match &self.frag {
            Some(flying) => frag(out, flying),
            None => out.null("frag"),
        }
        out.whole("frags", self.frag_count());
        self.write_grenade(out);
        if let Some(ready) = self.grenade_lesson() {
            out.flag("canFrag", ready);
        }
        match self.entry {
            Some(look) => {
                out.open("entry", "{");
                out.number("yaw", look.yaw);
                out.number("pitch", look.pitch);
                out.close("}");
            }
            None => out.null("entry"),
        }
        self.profile.write_worn(out, "profile", self.boost_rank().is_some());
        out.open("options", "{");
        out.flag("assist", self.options.assist);
        out.flag("story", self.options.story);
        out.flag("steady", self.options.steady);
        out.close("}");
        match &self.saved {
            Some(saved) => saved.write(out, "saved"),
            None => out.null("saved"),
        }
        out.unseen(|out| {
            out.whole("random", self.random.state);
            out.whole("scatter", self.scatter.state);
        });
        out.close("}");
    }
}

impl crate::parts::Trace {
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("trace", "{");
        out.number("x", self.x);
        out.number("y", self.y);
        out.number("z", self.z);
        out.number("born", self.born);
        out.flag("beam", self.beam);
        out.text("kind", self.kind.name());
        out.flag("impact", self.impact);
        out.flag("organic", self.organic);
        out.close("}");
    }
}
