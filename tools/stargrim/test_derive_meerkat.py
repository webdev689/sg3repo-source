"""The Meerkat's model runs on the Panther workshop's solids and packs every moving part, the same bytes each time."""

import json
from pathlib import Path
import struct
import tempfile
import unittest

if __package__:
    from . import derive_meerkat as meerkat
else:
    import derive_meerkat as meerkat

# The workshop's own module without its solids' shapes: each is one face where the solid stands.
WORKSHOP = """
const zip=(a,b,f)=>a.map((v,i)=>f(v,b[i])),add=(a,b)=>zip(a,b,(x,y)=>x+y),sub=(a,b)=>zip(a,b,(x,y)=>x-y)
const mul=(a,n)=>a.map(v=>v*n),dot=(a,b)=>zip(a,b,(x,y)=>x*y).reduce((x,y)=>x+y)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>mul(a,1/(Math.hypot(...a)||1))
const normal=p=>unit(p.slice(2).map((q,i)=>cross(sub(p[i+1],p[0]),sub(q,p[0]))).reduce(add))
function createScene(assets){
  const scene={groups:[]}
  const submit=(p,m,uv,side)=>{
    if(!assets.tiles[m])throw Error('Unknown material '+m)
    scene.groups.at(-1).faces.push({p,m,uv,side})
  }
  const at=(x,y,z,m,uv=null,side=1)=>submit([[x,y,z],[x+.02,y,z],[x+.02,y+.02,z]],m,uv,side)
  const corners=[[0,1],[1,1],[1,0]]
  const zone=()=>({submit,
    group:(name,slot)=>scene.groups.push({name,slot,faces:[]}),
    box:(x,y,z,w,h,d,m)=>at(x,y,z,m),bevel:(x,y,z,w,h,d,c,m)=>at(x,y,z,m),
    cyl:(x,y,z,r,l,m)=>at(x,y,z,m),beam:(a,b,r,m)=>at(...a,m),
    panel:(x,y,z,w,h,m)=>at(x,y,z,m,corners,0),
    text:(s,x,y,z,w,h,m)=>at(x,y,z,assets.letter(s,m),corners,0)})
  return {scene,zone}
}
module.exports={createScene,add,sub,mul,unit,cross,dot,normal}
"""
TILES = ("paint2 paint3 alloy steel dark black rubber tread cloth leather web mark orange red lens grid plate white "
         "amber tail mint scout scoutL").split()


class MeerkatTests(unittest.TestCase):
    def test_every_part_is_packed_in_order_from_the_vehicle_pack_alone(self):
        self.assertEqual(meerkat.PACKS, ("vehicle",))
        with tempfile.TemporaryDirectory() as root:
            workshop = Path(root) / "vehicle/vehicle"
            for folder in ("src", "build"):
                (workshop / folder).mkdir(parents=True)
            (workshop / "src/geometry.cjs").write_text(WORKSHOP)
            uv = {name: [i / 32, 0, 1 / 32, 1 / 8] for i, name in enumerate(TILES)}
            (workshop / "build/Panther.json").write_text(json.dumps({"width": 1024, "height": 1024, "uv": uv}))
            result = meerkat.derive(Path(root))
            self.assertEqual(result, meerkat.derive(Path(root)))
        self.assertEqual(set(result), {"exterior.bin"})
        data = result["exterior.bin"]
        mark, count, *lengths = struct.unpack_from("<4s19I", data)
        self.assertEqual(mark, b"MKT1")
        self.assertTrue(all(length and length % 3 == 0 for length in lengths))
        self.assertEqual(len(data), 80 + count * 14 + 2 * sum(lengths))
        indices = struct.unpack_from(f"<{sum(lengths)}H", data, 80 + count * 14)
        self.assertEqual(set(indices), set(range(count)))
        rows = [struct.unpack_from("<3h2H4B", data, 80 + i * 14) for i in range(count)]
        # The shoe comes back from where it is modelled, and one wheel a side stands amidships.
        starts = [sum(lengths[:i]) for i in range(len(lengths))]
        part = {name: [rows[i] for i in indices[starts[at]:starts[at] + lengths[at]]]
                for name, at in (("wheelL", 2), ("wheelR", 3), ("link", 8))}
        self.assertTrue(all(abs(row[0]) < 3000 for row in part["link"]))
        for name, side in (("wheelL", -1), ("wheelR", 1)):
            self.assertTrue(all(row[0] * side > 0 and abs(row[2]) < 3000 for row in part[name]))
        # A lamp keeps its own full light, and both stencils are cut from the rows below the sheet's last tile.
        self.assertTrue(all(row[5:8] == (128, 128, 128) for row in rows if row[8]))
        self.assertEqual({row[8] for row in rows}, {0, 1})
        self.assertGreaterEqual(sum(row[4] > 997 / 1024 * 65535 for row in rows), 6)


if __name__ == "__main__":
    unittest.main()
