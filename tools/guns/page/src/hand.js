// The hand the owner approved: where its first grip was solved, how its forearm runs, its skins, and its light.
const GRIP = {
  'at': [-0.0314, -0.0193, 0.2716],
  'pose': {
    'wrist': [0, 0, 0],
    'turn': [0.054, -0.283, 4.3596],
    'elbow': [2.3196, 0.3323],
    'bend': [
      [34.6101, 53.2098],
      [42.4376, 51.7398],
      [42.2062, 39.9384],
      [34.3982, 25.6899],
    ],
    'tip': 3.3985,
    'fan': -0.0656,
    'thumb': [17.3422, 22.1728, -15.8002],
    'shade': [-99, 0],
  },
  'from': [0.0945, -0.084, 0.25],
};
const ELBOW = [2.3196, 0.3323];
const SKINS = [
  '37241e4a2f275d3930704439824e4294594aa66453b97663cd8772e09982e9a68ef2b49afbc1a7fdd0b5fedfc4ffeed3',
  '291c13392518492e1d583722704529885331a06138b17043c3804dd48f58de9c62e9a86df3b579f7c489fbd49affe4ac',
  '2b1c113c25154d2e185e371c714123834b2a955531a46038b26b3fc17647cd8250da8f5ae69b64efac74f7bd85ffce97',
  '2519103320144026184d2d1c5e36216f402780492c8f54349e603cad6b44b6754abf7f51c78959d49a69e1ac7aedbe8b',
  '1b110a26150c31190f3b1e114a2514592c1868331b753b20834425904c2a98542fa05b35a7633bb47449c18558cd9668',
  '170e0a20120d28150f301912381c153f201847241b502b215a322763392d6b4235734c3d7b55468c6a599d7f6dad9481',
  '10131a171b23202731282f3a3139473b435147505f545e6d636e7e737f8e85919f97a3b1aab6c2bdc9d4d2dce5e6eef4',
];
// Same key for every complexion. The opposed hand mirrors its horizontal component in the rig.
const LOOKS = [
  2.6, 4.35, 7.1, 0.8, 0.5, 0.6, 1.8, 0.66, 0.86, 0.72, 0.3, 0.52, 0.38, 0.7, 5.55, 0.91, -0.55, -0.75, 0.56, 0.95, 0.7,
  1.9, 0.73, 0.78, 3.8, 2.1, 1.7, 0.54, 0.17, 9.53, 0.19, 0.8,
];
