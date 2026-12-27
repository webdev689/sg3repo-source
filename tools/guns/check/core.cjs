// core.cjs : the page's own hand and guns, for checks that need no browser
const fs = require('fs'),
  R = __dirname + '/../page/',
  read = (f) => fs.readFileSync(R + f, 'utf8');
const files = [
    'src/view.js',
    'src/skeleton.js',
    'src/gun.js',
    'src/hand.js',
    'src/grip.js',
    'guns/poses.js',
    'src/moves.js',
  ].map(read),
  guns = fs
    .readdirSync(R + 'guns')
    .filter((f) => /^[a-z0-9]+\.js$/.test(f) && !/^(poses|catalog)\./.test(f))
    .map((f) => read('guns/' + f));
module.exports = new Function(
  'module',
  [...files, ...guns].join('\n;') +
    ';return{regrip,GRIP,ELBOW,holdsOf,skeleton,sense,solids,V,FINGERS,girth,SHAPE,GRASP,MAGHOLD,carmineGrips,braceOf,HAND,GUNS:globalThis.GUNS,T,F,stand,seen}',
)();
// The pistols' two sets of contact points are wrist-relative and the right hand is drawn in a mirror.
// Put both in receiver space, as in handAt, so checks can compare them to one another and to the grip.
module.exports.contacts = ({ pose, at, size, right }, finger) => {
  const unit = size * module.exports.HAND;
  return pose.contacts[finger].map(([x, y, z]) => [
    (right ? -1 : 1) * (at[0] + x * unit),
    at[1] - y * unit,
    at[2] - z * unit,
  ]);
};
