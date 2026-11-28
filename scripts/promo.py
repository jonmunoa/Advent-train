"""Vídeos de promo de «La calle de los trenes» para TikTok, Reels o Shorts (1080×1920, 30 fps), uno para cada día hasta el 1 de diciembre.

Cada uno: la pareja paseando de noche con el rótulo de la cuenta atrás, el cristal de un escaparate, la cámara de cine dentro de la
maqueta con su tren y una tarjeta final. Solo se enseñan trenes, no las escenas de los días que aún no se han encendido (la del día 1 sí,
en el vídeo de «Hoy»). Fotograma a fotograma, sin depender de la velocidad del ordenador; música de caja de música de clips.py.

Uso:
  python scripts/promo.py                 # los cuatro
  python scripts/promo.py faltan-2        # uno
  python scripts/promo.py hoy --prueba    # cuatro fotogramas sueltos en clips/prueba-<nombre>.jpg, sin vídeo
Deja los vídeos en clips/ (no se sube al repositorio).
"""
import asyncio, pathlib, subprocess, sys, tempfile, wave
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tests')); sys.path.insert(0, str(ROOT / 'scripts'))
_a = sys.argv; sys.argv = [_a[0]]
import clips  # noqa: E402  (lee sys.argv al importarse)
sys.argv = _a
from harness import serve, chromium_args  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
FPS, OUT = clips.FPS, clips.OUT
PLAN = {
    'faltan-3': dict(dia=8, grande='Faltan 3 días', pequeno='para el primer escaparate', fin='Del 1 al 24 de diciembre'),
    'faltan-2': dict(dia=16, grande='Faltan 2 días', pequeno='para el primer escaparate', fin='Del 1 al 24 de diciembre'),
    'faltan-1': dict(dia=12, grande='Mañana', pequeno='se enciende el primer escaparate', fin='Mañana, 1 de diciembre'),
    'hoy': dict(dia=1, grande='Hoy', pequeno='se enciende el primer escaparate', fin='Hoy, 1 de diciembre', escena=True),
}
URL = 'tren-navidad.vercel.app'
CSS = clips.CSS + """
.hud,.top,.bar,.volver,#bTi,#nav,#cual,#ahora,#medir,#entra,#marcoL,#iTodos,#pvSheet,#diSheet,#tiSheet,#son,#cine i,[id^=b]{display:none!important}
#rot{top:9vh;font:400 74px/1 Yesteryear,cursive;text-shadow:0 3px 26px rgba(0,0,0,.85)}
#rot span{display:block;margin-top:14px;font:600 21px/1.3 Rubik,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#f0e6cc}
#fade{position:fixed;inset:0;z-index:30;background:#04060e;opacity:0;pointer-events:none}
#cie b{font-size:60px}#cie small{display:block;margin-top:34px;font:600 25px/1 Rubik,sans-serif;letter-spacing:.06em;color:#e0ad45}
#cie span{font-size:21px;letter-spacing:.12em;text-transform:uppercase}"""


async def frame(pg, ff, paso=True, rot=0, fade=0, cie=0):
    """avanza un fotograma de juego, pone la opacidad de los rótulos y manda el fotograma a ffmpeg"""
    await pg.evaluate(f"(async()=>{{{'__esc.step(1/30,1/30,true);' if paso else ''}const g=i=>document.getElementById(i).style;g('rot').opacity={rot:.3f};g('fade').opacity={fade:.3f};g('cie').opacity={cie:.3f};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}})()")
    if ff: ff.stdin.write(await pg.screenshot(type='jpeg', quality=93))


async def entra_cine(f, pg, seg, foto=None):
    """entra en la maqueta con un fundido a negro (al cruzar el cristal, la nieve de la maqueta corta las piernas de los dos) y graba seg segundos de cine"""
    for i in range(8): await f(fade=(i + 1) / 8)                      # primero a negro y, ya a oscuras, se pulsa «entrar»
    await pg.evaluate("document.getElementById('entra').click()"); await f(fade=1)
    await pg.evaluate("(()=>{for(let i=0;i<180;i++){__esc.step(1/30,1/30,true);if(i>15&&__esc.st==='dentro'&&!__esc.vista.flying)break}__esc.step(.3,1/30,true)})()"); await pg.wait_for_timeout(500)
    for i in range(10): await f(fade=1 - (i + 1) / 10)
    for i in range(int(FPS * seg)):
        await f()
        if foto and i == 150: await foto('cine')


async def graba(b, nombre, c, prueba):
    d = c['dia']; ctx = await b.new_context(viewport={'width': 540, 'height': 960}, device_scale_factor=2); pg = await ctx.new_page(); err = []
    pg.on('pageerror', lambda e: err.append(str(e)[:200]))
    await pg.goto(f'http://127.0.0.1:8842/escaparates.html?dia={d}', wait_until='commit'); await pg.wait_for_function('window.__esc&&__esc.listo', timeout=180000)
    await pg.add_style_tag(content=CSS)
    await pg.evaluate("window.__noAdapt=true;document.body.insertAdjacentHTML('beforeend','<div id=rot></div><div id=fade></div><div id=cie><div><b>La calle</b><i>de los trenes</i><span></span><small></small></div></div>');__esc.empezar();__esc.hold(true)")
    await pg.evaluate(f"document.getElementById('rot').innerHTML={(c['grande'] + '<span>' + c['pequeno'] + '</span>')!r};document.querySelector('#cie span').textContent={c['fin']!r};document.querySelector('#cie small').textContent={URL!r}")
    tmp = pathlib.Path(tempfile.mkdtemp()); vid = tmp / 'v.mp4'; wav = tmp / 'a.wav'; out = OUT / f'promo-{nombre}.mp4'
    ff = None if prueba else subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', str(vid)], stdin=subprocess.PIPE)
    n = 0; muestras = []

    async def f(**k):
        nonlocal n
        await frame(pg, ff, **k); n += 1

    async def foto(etq):
        if prueba: muestras.append(etq); await pg.screenshot(path=str(OUT / f'prueba-{nombre}-{etq}.jpg'), type='jpeg', quality=85)

    titulo = lambda i: min(1, i / 18) * min(1, max(0, (FPS * 3.9 - i) / 20))   # el rótulo entra en .6 s y sale a los 3,9 s
    if c.get('escena'):
        # como clips.py: hasta la puerta sin grabar y luego la escena entera
        await pg.evaluate("(()=>{for(let i=0;i<600&&__esc.st==='paseo'&&Math.abs(__esc.E.x-__esc.n*340)>80;i++)__esc.step(1/30)})()")
        while n < FPS * 60:
            await f(rot=titulo(n))
            if n == 40: await foto('escena')
            if n > 30 and await pg.evaluate("!['paseo','escena','llega'].includes(__esc.st)"): break
        for i in range(FPS * 2):                                      # la escena acaba con los dos ante el cristal
            await f()
            if await pg.evaluate("__esc.st==='mira'") and i > 20: break
        await entra_cine(f, pg, 6.5, foto)
        for i in range(int(FPS * .8)): await f(cie=(i + 1) / (FPS * .8))
        for i in range(int(FPS * 2.6)): await f(paso=False, cie=1)
    else:
        for i in range(int(FPS * 4.5)):                               # el paseo
            await f(rot=titulo(i))
            if i == 70: await foto('paseo')
        for i in range(9): await f(fade=(i + 1) / 9)                  # a negro y, sin grabar, hasta el cristal
        await pg.evaluate("(()=>{for(let i=0;i<900&&__esc.st==='paseo';i++)__esc.step(1/30);__esc.step(1);const s=document.getElementById('bSaltar');s&&s.click()})()"); await pg.wait_for_timeout(700)
        await pg.evaluate('__esc.step(3)'); await pg.wait_for_timeout(900)
        for i in range(9): await f(fade=1 - (i + 1) / 9)
        for i in range(int(FPS * 1.6)):                               # la nariz en el cristal
            await f()
            if i == 40: await foto('cristal')
        await entra_cine(f, pg, 9.5, foto)
        for i in range(int(FPS * .8)): await f(cie=(i + 1) / (FPS * .8))
        for i in range(int(FPS * 2.6)): await f(paso=False, cie=1)
    if prueba:
        await foto('final'); await ctx.close(); return print(nombre, 'prueba:', muestras, 'errores', err[:2], flush=True)
    ff.stdin.close(); ff.wait(); dur = n / FPS
    with wave.open(str(wav), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(clips.SR); w.writeframes(clips.caja(dur).tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(vid), '-i', str(wav), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', str(out)], check=True)
    print(out.name, f'{dur:.1f} s', f'{out.stat().st_size / 1e6:.1f} MB', 'errores', err[:2], flush=True); await ctx.close()


async def main():
    prueba = '--prueba' in sys.argv; quien = [a for a in sys.argv[1:] if not a.startswith('--')] or list(PLAN)
    OUT.mkdir(exist_ok=True); srv = serve(8842, ROOT)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=chromium_args(True))
        for q in quien: await graba(b, q, PLAN[q], prueba)
        await b.close()
    srv.shutdown()

if __name__ == '__main__':
    asyncio.run(main())
