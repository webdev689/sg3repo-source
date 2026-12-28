// Native Armory R5 light patterns, registered to the same point as the ADS kick.
// Marshal projects just the lit inserts of its original blade and rear notch.
function projectSidearm(layer, model) {
  const [cx, cy] = CARMINE_MARK;
  const pixels = [];
  function point(x, y, colour) {
    const i = (cy + y) * layer.image.width + cx + x;
    pixels.push(i);
    layer.image.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, 255], i * 4);
  }
  const pair = (x, y, colour) => {
    point(-x, y, colour);
    point(x, y, colour);
  };
  switch (model) {
    case 'marshal':
      point(0, 0, 0xff7362);
      point(0, 1, 0xff7362);
      point(0, 2, 0xe34548);
      point(0, 3, 0x782235);
      pair(6, 2, 0xe3e3df);
      pair(7, 2, 0xe3e3df);
      break;
    case 'carmine':
      for (const side of [-1, 1]) {
        pair(1, 4 * side, 0xafd2df);
        pair(2, 4 * side, 0xafd2df);
        pair(3, 3 * side, 0xafd2df);
        pair(4, 2 * side, 0xe6fcff);
        pair(4, side, 0xafd2df);
        point(0, side, 0xa92938);
      }
      pair(4, 0, 0xafd2df);
      pair(1, 0, 0xa92938);
      point(0, 0, 0xffa279);
      break;
    case 'undertow':
      pair(5, -4, 0x75d9ff);
      pair(4, -4, 0x2ea3ff);
      pair(3, -4, 0x2ea3ff);
      pair(6, -3, 0x2ea3ff);
      pair(7, -2, 0x75d9ff);
      for (const y of [-1, 0]) {
        pair(8, y, 0x1177cf);
        pair(7, y, 0xbceeff);
      }
      pair(5, 0, 0x2ea3ff);
      pair(4, 0, 0xbceeff);
      pair(7, 1, 0x2ea3ff);
      pair(6, 2, 0x2ea3ff);
      point(0, -1, 0xe49e37);
      pair(1, 0, 0xa96a23);
      point(0, 1, 0xa96a23);
      point(0, 0, 0xffe392);
      break;
    case 'equinox':
      pair(8, -3, 0x69edb6);
      pair(7, -2, 0x20bc89);
      pair(6, -1, 0x69edb6);
      pair(7, 0, 0x17755c);
      pair(6, 0, 0xc4ffdb);
      pair(4, 0, 0x69edb6);
      pair(6, 1, 0x69edb6);
      pair(5, 2, 0x17755c);
      pair(4, 2, 0x69edb6);
      pair(3, 2, 0x20bc89);
      point(0, -1, 0xc49758);
      pair(1, 0, 0xc49758);
      pair(1, 1, 0x957043);
      point(0, 0, 0xffe392);
      break;
    default:
      throw Error('Missing projected sight for ' + model);
  }
  // The mission packs these pixels separately from the receiver, like a fitted lens.
  layer.projection = pixels;
  if (layer.plain) layer.plain.set(layer.image.data);
  return layer;
}
