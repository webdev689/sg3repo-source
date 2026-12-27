"""The three ordnance weapons drawn on a soldier: what the two renderers' own drawing of the Gatling is changed for."""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Both renderers carry the same drawing of the Gatling. Each of these is in both, once.
DRAWING = (
    ("function held(w,h,d,shoulder,p,drift,steel){",
     "function held(w,h,d,shoulder,p,drift,steel){\n steel=ORDNANCE.paint(steel)\n"),
    # The rig solves the Gatling's 35 pixels, turned as he turns. These are shorter, by the same part from every side.
    (" const k=L>=31?0:L>=24?1:L>=18?2:L>=12?3:4,lip",
     " const L=round(TURN*ORDNANCE.long/35),k=TURN>=31?0:TURN>=24?1:TURN>=18?2:TURN>=12?3:4,lip"),
    ("const X=i=>x0+dir*i,Y=i=>y0+offset(i)",
     "const X=i=>x0+dir*i,Y=i=>y0+offset(i)-round(LOOK*ORDNANCE.long*i/max(L,1))"),
    (" strip(short[k],0,-7)\n", " ORDNANCE.show(d,dir,L,TURN,p.loaded,X,Y,Z,dot)\n"),
    (" if(k<3){\n  for(let i=0;i<(k===2?2:3);i++){", " if(false){\n  for(let i=0;i<(k===2?2:3);i++){"),
    ("const dc=round(min(9,4+L*.142)),grip=round(min(15,4+L*.33))", "const [dc,grip]=ORDNANCE.seat(L)"),
    ("  const drumCel=drum[min(3,k)],hx", "  const drumCel=ORDNANCE.load(min(3,k),true),hx"),
    ("  dot(cx,cy,p.loaded||p.fresh?7:1,cz)\n  if(p.loaded||p.fresh)dot(cx+dir,cy+2,5,cz)\n", ""),
    (" if(k<4){\n  strip(ribKey", " if(false){\n  strip(ribKey"),
    (" }else if(d===0){\n  stamp(front", " }else if(false){\n  stamp(front"),
    ("  const cel=drum[shape],half", "  const cel=ORDNANCE.load(shape,p.loaded||p.fresh),half"),
    ("  if(r.turn||f>=13&&f<=57){", "  if(false){"),
    ("  dot(dx,dy,p.fresh&&f<=55?8:p.loaded||p.fresh?7:1,z)\n  if(p.loaded||p.fresh)dot(dx+dir,dy+2,5,z)\n", ""),
    # He holds it by its near rim, not through its middle, so it shows past his fist all the way to his belt and back.
    ("const handX=dx+dir*(1.35+r.roll*.65),handY=dy+2+r.roll*.6",
     "const out=pinch*min(1,2-2*r.belt),near=[0,-5,-6,-4.5,0,-4.5,-6,-5][d]*out,"
     "handX=dx+dir*(1.35+r.roll*.65+near),handY=dy+2+r.roll*.6-(d%4?5:7)*out"),
    ("  if(p.f>=53&&p.f<=57){", "  if(false){"),
    # The near end of the barrel, after its muzzle and its hub.
    ("anchor:[[tipX,tipY],hub]", "anchor:[[tipX,tipY],hub,[X(0),Y(0)]]"),
)
# How far round he is turned, standing and moving, and the gun slung on his back.
STANDING = (
    (" const L=d%4===0&&aim>0&&!p.live", " const TURN=d%4===0&&aim>0&&!p.live"),
)
MOVING = (
    (" const L=d%4===0&&aim>0\n", " const TURN=d%4===0&&aim>0\n"),
    ("function mounted(w,h,anchor,steel){\n",
     "function mounted(w,h,anchor,steel){\n const own=plate(w,h,ORDNANCE.paint(steel),{})\n"
     " ORDNANCE.mount(anchor,own.dot)\n return own\n"),
)


def swap(source, changes):
    """`source` with each text of `changes`, which it holds once, put in the place of the other."""
    for old, new in changes:
        if source.count(old) != 1:
            raise ValueError(f"Expected this once in the soldier's renderer: {old[:80]!r}")
        source = source.replace(old, new)
    return source


def cels():
    return (HERE / "ordnance_cels.cjs.in").read_text(encoding="utf-8")


def gatling(source, turned):
    """`source` with the Gatling's drawing in the place of the renderer's, and its fire as it was."""
    return (cels() + "\n" + swap(source.decode(), (*DRAWING, *turned))).encode()
