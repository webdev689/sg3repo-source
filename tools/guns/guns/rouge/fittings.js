const part = (key, seat) => ({ file: 'guns/rouge/' + key + '.glsl', seat });
module.exports = {
  ...require('../../kit/crimson-sights.js').sniper,
  long: part('long', 'under'),
  laser: part('laser', 'laser'),
  silencer: part('silencer', 'muzzle'),
  brake: part('brake', 'muzzle'),
};
