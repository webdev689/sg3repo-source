const part = (key, seat) => ({ file: 'guns/sanguine/' + key + '.glsl', seat });
module.exports = {
  ...require('../../kit/crimson-sights.js').common,
  long: part('long', 'under'),
  laser: part('laser', 'laser'),
  silencer: part('silencer', 'muzzle'),
  brake: part('brake', 'muzzle'),
};
