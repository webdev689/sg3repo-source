// core.cjs : the page's own hand and guns, for checks that need no browser
const fs = require('fs'),
  R = __dirname + '/../page/',
  read = (f) => fs.readFileSync(R + f, 'utf8');
const files = ['src/view.js', 'src/skeleton.js', 'src/gun.js', 'src/hand.js', 'guns/poses.js', 'src/moves.js'].map(
    read,
  ),
  guns = fs
    .readdirSync(R + 'guns')
    .filter((f) => !/-moves|^poses/.test(f))
    .map((f) => read('guns/' + f));
module.exports = new Function(
  [...files, ...guns].join('\n;') +
    ';return{regrip,GRIP,ELBOW,holdsOf,skeleton,sense,solids,V,FINGERS,girth,SHAPE,GRASP,GUNS:globalThis.GUNS,T,F,seen}',
)();
