// Range is strictly less than the site's radius. The fixed uplink loses
// progress outside its circle, the moving carrier brakes and retains it.
import type { Site } from '../run.ts';
export function recorder(site: Site, distance: number) {
  const mobile = site.x > 0;
  const percent = Math.min(100, Math.floor(site.progress * 100)) + '%';
  if (site.linked) return 'Complete';
  if (distance < site.radius) return 'Copying  ' + percent;
  if (site.progress > 0) return (mobile ? 'Paused  ' : 'Losing sync  ') + percent;
  return mobile ? 'Follow the carrier' : 'Climb to the recorder';
}
