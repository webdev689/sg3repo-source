//! What a mind remembers, and what a night's rest makes of it.

use crate::{Came, MOST_SCENES, Mind, Nature, Scene, Surprise};
use alloc::vec::Vec;
use core::mem::take;

/// How many nights a memory goes on teaching, how much of a lesson it still is, and how fast it fades.
const NIGHTS: u32 = 3;
const HEED: f64 = 0.5;
const FADES: f64 = 0.85;

impl Mind {
    /// Keeps a moment that surprised it, if it was stranger than the faintest it has.
    pub(crate) fn keep(&mut self, when: u32, cues: &[u16], act: u16, came: &Came, Surprise { size, turn }: Surprise) {
        let mark = roots::sqrt(size) * turn.abs();
        let full = self.scenes.len() >= MOST_SCENES;
        let faintest = (0..self.scenes.len()).min_by(|&a, &b| self.scenes[a].mark.total_cmp(&self.scenes[b].mark));
        if full && faintest.is_none_or(|at| self.scenes[at].mark >= mark) {
            return;
        }
        if let Some(at) = faintest.filter(|_| full) {
            self.scenes.remove(at);
        }
        self.scenes.push(Scene { when, act, cues: cues.to_vec(), came: *came, turn, mark, nights: 0 });
    }

    /// A night's rest: it goes over what it remembers, the faintest first, and makes more of it while it is fresh. Then
    /// it lets the memory fade, its mood ease, and the ideas that said nothing go.
    pub fn rest(&mut self, nature: &Nature) {
        let mut scenes = take(&mut self.scenes);
        let mut order: Vec<usize> = (0..scenes.len()).collect();
        order.sort_by(|&a, &b| scenes[a].mark.total_cmp(&scenes[b].mark));
        for scene in order.into_iter().map(|at| &scenes[at]).filter(|scene| scene.nights < NIGHTS) {
            self.change(nature, &scene.cues, scene.act, &scene.came, HEED);
        }
        for scene in &mut scenes {
            (scene.mark, scene.nights) = (scene.mark * FADES, scene.nights.saturating_add(1));
        }
        self.scenes = scenes;
        self.mood *= 0.5;
        self.tidy(nature);
    }
}
