"""Bake native R5 third-person actors using the same depth and socket format as field.bin."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import zlib

if __package__:
    from .derive_field import garments
else:
    from derive_field import garments

RIG_SHA256 = '4eff7450c61d58a1506bbc00ee5a1fecb3f3c5fb1a07125aab4c28be471e8eaf'
GUNS = (
    'Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Carmine',
    'Horizon', 'Firmament', 'Oracle', 'Warden', 'Undertow',
    'Furrow', 'Thresher', 'Solstice', 'Sickle', 'Equinox',
    'Sentry', 'Barrage', 'Longwatch', 'Breacher', 'Marshal',
)


def program(html: bytes) -> bytes:
    scripts = html.split(b'<script data-runtime>', 3)
    source = scripts[2].partition(b'</script>')[0] if len(scripts) > 2 else b''
    if sha256(source).hexdigest() != RIG_SHA256:
        raise ValueError('Expected the published Armory R5 gunThird renderer')
    source = source.split(b'let sprite=null,pen=null,pixels=null', 1)[0]
    # Project the custom head into the original depth stack, just as in derive_field.
    # Passes 2 and 5 supply the bare plate and the exposed skin contrast.
    source = source.replace(b"sprite(hp,headAngle,[39,57,12,25]", b"sprite(hp,headAngle,[40,56,11,25]")
    source = source.replace(b"const shell=data.hat", b"return tone===4?pack(x,y,255):0;const shell=data.hat")
    source = source.replace(
        b"if(abs(ang)>.055||scaleY<.95){",
        b"if(material!==HEAD&&(abs(ang)>.055||scaleY<.95)){",
    )
    # Access Sprint and the continuous aim blend that the demo buttons skip.
    source = source.replace(b'const action=f>=0?', b"if(f<=-2)return render('Sprint',-2-f,d,0,0,0,fill);const action=f>=0?")
    source = source.replace(b'const action=shot?', b"if(f<=-2)return draw('Sprint',-2-f,d,0,0,0,false,sight);const action=shot?")
    ready = b'const a=Math.max(0,Math.min(1,fx.aim??0)),dir=fx.dir??2'
    sprint = b"if(fx.sprint!=null)return actor(fx)('Sprint',fx.sprint,fx.dir,0,0,0,false,fx.sight);"
    source = source.replace(ready, sprint + ready)
    source = source.replace(b'const aim=+!!fx.aim', b'const aim=fx.aim??0')
    source = source.replace(b'aim,gait,vent,shot,hip}', b'aim,gait,vent,shot,hip:fx.hip??hip,sprint:fx.sprint}')
    source = source.replace(
        b'(f,dir,step,h,aim,moving,reload,feed||fluid,sight)',
        b'(fx.sprint==null?f:-2-fx.sprint,dir,step,fx.hip??h,aim,moving,reload,feed||fluid,sight)',
    )
    # The demo cache doesn't distinguish Sprint or the intermediate aim poses.
    start = source.index(b'const poses=new Map()')
    end = source.index(b'const bulletKey=', start)
    source = source[:start] + b'function reuse(key,draw){return draw()}\n' + source[end:]
    encoder = Path(__file__).with_name('field.cjs.in').read_bytes()
    adapter = Path(__file__).with_name('actor_armory.cjs.in').read_bytes()
    # Retain the 1.84 palette encoder and socket validation. Only the number of
    # starting strides and the sample passed to the R5 gait adapter differ.
    encoder = encoder[encoder.index(b'const frames ='):]
    encoder = encoder.replace(b'start, ms, moving, pose', b'start, ms, moving, pose, strides')
    encoder = encoder.replace(b'(moving ? 12 : 0)', b'strides')
    encoder = encoder.replace(b'pose(i, step >= 0)', b'pose(i, step)')
    return garments(source) + b'\n' + adapter + b'\n' + encoder + b'\n})();\n'


def keys():
    for gun in GUNS:
        count = 3
        if gun in ('Oracle', 'Solstice', 'Longwatch'):
            count = 4
        elif gun in ('Carmine', 'Undertow', 'Equinox'):
            count = 1
        elif gun == 'Marshal':
            count = 2
        for i in range(count):
            yield f'{gun}/{i}'


def weapon(script: bytes, name: str) -> bytes:
    cmd = [
        'node', '--permission', '--max-old-space-size=112', '--max-semi-space-size=4',
        '--input-type=commonjs', '-', name,
    ]
    raw = subprocess.check_output(cmd, input=script)
    return zlib.compress(raw, 9)


def pack(chunks: dict[str, bytes]) -> bytes:
    index = json.dumps({key: len(chunk) for key, chunk in chunks.items()}, separators=(',', ':')).encode()
    if len(index) > 2048:
        raise ValueError('Actor index overflow')
    return index.ljust(2048) + b''.join(chunks.values())


def files(html: bytes) -> dict[str, bytes]:
    script = program(html)
    with ThreadPoolExecutor(max_workers=3) as pool:
        data = dict(zip(keys(), pool.map(lambda key: weapon(script, key), keys()), strict=True))
    return {'actors.bin': pack(data)}
