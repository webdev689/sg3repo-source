//! What a grab costs, and how much less a braced ledge costs. Nothing changes its reach, so assistance cannot bypass a
//! closed door.
use crate::run::Run;

impl Run {
    // Only resolve assistance after a real grip has been found. The
    // prompt, a manual grab and the catch in flight share this price.
    fn grip_price(&self, destination: [f64; 3]) -> f64 {
        if self.braced_at(destination) || self.braced_at([self.player.x, self.feet(), self.player.z]) {
            5.
        } else {
            12.
        }
    }

    pub(super) fn available_grab(&self, destination: [f64; 3]) -> Option<f64> {
        let price = self.grip_price(destination);
        (self.player.stam >= price).then_some(price)
    }
}
