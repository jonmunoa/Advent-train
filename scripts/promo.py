"""Vídeos de promo de «La calle de los trenes» para TikTok, Reels o Shorts (1080×1920, 30 fps), uno para cada día hasta el 1 de diciembre.

Cada uno: la pareja paseando de noche con el rótulo de la cuenta atrás, el cristal de un escaparate, la cámara de cine dentro de la
maqueta con su tren y una tarjeta final. Solo se enseñan trenes, no las escenas de los días que aún no se han encendido (la del día 1 sí,
en el vídeo de «Hoy»). Fotograma a fotograma, sin depender de la velocidad del ordenador; música de caja de música de clips.py.

Uso:
  python scripts/promo.py                 # los cuatro
  python scripts/promo.py faltan-2        # uno
  python scripts/promo.py hoy --prueba    # cuatro fotogramas sueltos en clips/prueba-<nombre>.jpg, sin vídeo
  python scripts/promo.py trailer         # el tráiler (~40 s): el tren por dentro y lo que se puede hacer con él (clips/trailer.mp4; con --prueba, fotogramas sueltos)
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


# ---------------------------------------------------------------------------------------------------------------------------------
# El tráiler: lo que se puede hacer dentro de un escaparate (mando, luces, casitas, armar el tren y agujas), con el mando a la vista
# ---------------------------------------------------------------------------------------------------------------------------------
CSS_T = CSS + """
#trot{position:fixed;left:0;right:0;top:9vh;z-index:25;text-align:center;font:400 62px/1.05 Yesteryear,cursive;color:#fbf3df;text-shadow:0 3px 26px rgba(0,0,0,.9);opacity:0;pointer-events:none;padding:0 24px}
#trot span{display:block;margin-top:12px;font:600 21px/1.3 Rubik,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#e0ad45}
#dedo{position:fixed;z-index:26;width:70px;height:70px;margin:-35px 0 0 -35px;border-radius:50%;border:4px solid rgba(255,244,214,.92);background:rgba(255,244,214,.26);opacity:0;pointer-events:none}
body.mdo #mando{display:flex!important;opacity:1!important;visibility:visible!important}
body.mdo #mHint,body.mdo #agHint{display:none!important}
.tap{box-shadow:0 0 0 8px rgba(224,173,69,.62)!important}
"""
PROY = "(x,y,z)=>{const m=__esc.MU.get(__esc.E.k),c=__esc.eng.camera;c.updateMatrixWorld(true);const w=m.g.matrixWorld.elements,P=[w[0]*x+w[4]*y+w[8]*z+w[12],w[1]*x+w[5]*y+w[9]*z+w[13],w[2]*x+w[6]*y+w[10]*z+w[14]],V=c.matrixWorldInverse.elements,J=c.projectionMatrix.elements,ap=(e,a,b,d)=>[e[0]*a+e[4]*b+e[8]*d+e[12],e[1]*a+e[5]*b+e[9]*d+e[13],e[2]*a+e[6]*b+e[10]*d+e[14],e[3]*a+e[7]*b+e[11]*d+e[15]],a=ap(V,...P),b=ap(J,a[0],a[1],a[2]);return [(b[0]/b[3]*.5+.5)*innerWidth,(1-(b[1]/b[3]*.5+.5))*innerHeight]}"
CASA_JS = "(()=>{const m=__esc.MU.get(__esc.E.k);if(!m.cs||!m.cs.size)return null;const [ib]=[...m.cs][0],B=m.bloq[ib];return {x:B[0],z:B[1],hh:B[5],y:m.gy(B[0],B[1])}})()"
AGUJA_JS = "(()=>{const m=__esc.MU.get(__esc.E.k),a=m.ag;if(!a)return null;const i=Math.round(a.s/m.T.ds)%m.T.N;return {x:m.T.x[i],y:m.T.y[i],z:m.T.z[i],s:a.s}})()"


async def trailer(b, prueba):
    ctx = await b.new_context(viewport={'width': 540, 'height': 960}, device_scale_factor=2); pg = await ctx.new_page(); err = []
    pg.on('pageerror', lambda e: err.append(str(e)[:200]))
    await pg.goto('http://127.0.0.1:8842/escaparates.html?dia=9', wait_until='commit'); await pg.wait_for_function('window.__esc&&__esc.listo', timeout=180000)
    await pg.add_style_tag(content=CSS_T)
    await pg.evaluate("window.__noAdapt=true;document.body.insertAdjacentHTML('beforeend','<div id=rot></div><div id=fade></div><div id=cie><div><b>La calle</b><i>de los trenes</i><span></span><small></small></div></div><div id=trot></div><div id=dedo></div>');__esc.empezar();__esc.hold(true)")
    await pg.evaluate(f"document.getElementById('rot').innerHTML={'Mañana<span>se enciende el primer escaparate</span>'!r};document.querySelector('#cie span').textContent='Del 1 al 24 de diciembre';document.querySelector('#cie small').textContent={URL!r}")
    tmp = pathlib.Path(tempfile.mkdtemp()); vid = tmp / 'v.mp4'; wav = tmp / 'a.wav'; out = OUT / 'trailer.mp4'
    ff = None if prueba else subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', str(vid)], stdin=subprocess.PIPE)
    st = {'n': 0, 'cap': 0.0}

    async def F(paso=True, rot=0, fade=0, cie=0, cap=None, dedo=None):
        if cap is not None: st['cap'] = cap
        d = "d=document.getElementById('dedo').style;d.opacity=" + ('1' if dedo else '0') + ';' + (f"d.left='{dedo[0]:.0f}px';d.top='{dedo[1]:.0f}px';d.transform='scale({dedo[2]:.2f})';" if dedo else '')
        await pg.evaluate("(async()=>{" + ('__esc.step(1/30,1/30,true);' if paso else '') + f"const g=i=>document.getElementById(i).style;g('rot').opacity={rot:.3f};g('fade').opacity={fade:.3f};g('cie').opacity={cie:.3f};g('trot').opacity={st['cap']:.3f};{d}await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}})()")
        if ff: ff.stdin.write(await pg.screenshot(type='jpeg', quality=93))
        st['n'] += 1

    async def foto(etq):
        if prueba: await pg.screenshot(path=str(OUT / f'prueba-trailer-{etq}.jpg'), type='jpeg', quality=85)

    async def corte(accion, ms=700):
        """fundido a negro, lo que haga falta sin grabar y fundido de vuelta"""
        for i in range(7): await F(fade=(i + 1) / 7)
        await pg.evaluate(accion); await pg.wait_for_timeout(ms)
        for i in range(7): await F(fade=1 - (i + 1) / 7)

    async def toca(ident, etq=None):
        """pulsa un botón del mando con el brillo de «apretado» unos fotogramas"""
        await pg.evaluate(f"document.getElementById('{ident}').classList.add('tap');document.getElementById('{ident}').click()")
        for i in range(10): await F()
        if etq: await foto(etq)
        await pg.evaluate(f"document.getElementById('{ident}').classList.remove('tap')")

    async def toque(sx, sy, etq=None):
        """un dedo sobre la maqueta: llega, toca y se va"""
        for k in range(6): await F(dedo=(sx, sy, 1.6 - .6 * (k + 1) / 6))
        await pg.evaluate(f"__esc.toque({sx},{sy})")
        for k in range(10): await F(dedo=(sx, sy, 1.0))
        if etq: await foto(etq)
        await F(dedo=None)

    async def seg(texto, peq, n, acciones=None):
        """n fotogramas con el rótulo (entra en .3 s y sale en .3 s); acciones: {fotograma: función asíncrona}"""
        await pg.evaluate("document.getElementById('trot').innerHTML=" + repr(texto + '<span>' + peq + '</span>'))
        for i in range(n):
            if acciones and i in acciones: await acciones[i]()
            await F(cap=min(1, i / 9) * min(1, (n - i) / 9))
        st['cap'] = 0

    ease = lambda u: u * u * (3 - 2 * u)

    async def mueve(p0, p1, frames):
        await pg.evaluate("document.getElementById('mK').classList.add('arr','tap')")
        for i in range(frames):
            await pg.evaluate(f"__esc.mando({p0 + (p1 - p0) * ease((i + 1) / frames):.4f})"); await F()
        await pg.evaluate("document.getElementById('mK').classList.remove('arr','tap')")

    # 1) el paseo con la cuenta atrás
    titulo = lambda i: min(1, i / 18) * min(1, max(0, (FPS * 3.6 - i) / 20))
    for i in range(int(FPS * 4)):
        await F(rot=titulo(i))
        if i == 70: await foto('1-paseo')
    # 2) al cristal y dentro, con el tren por el cine
    for i in range(9): await F(fade=(i + 1) / 9)
    await pg.evaluate("(()=>{for(let i=0;i<900&&__esc.st==='paseo';i++)__esc.step(1/30);__esc.step(1);const s=document.getElementById('bSaltar');s&&s.click()})()"); await pg.wait_for_timeout(700)
    await pg.evaluate('__esc.step(3)'); await pg.wait_for_timeout(900)
    for i in range(9): await F(fade=1 - (i + 1) / 9)
    for i in range(int(FPS * 1.2)): await F()
    await entra_cine(F, pg, 4.2, foto)
    await pg.evaluate("document.body.classList.add('mdo')")
    # 3) conducir: la palanca arriba, parar y otra vez al paseo
    await pg.evaluate("document.getElementById('trot').innerHTML=" + repr('Conduce tú el tren<span>con la palanca</span>'))
    for i in range(10): await F(cap=(i + 1) / 10)
    for i in range(10): await F()
    await mueve(.4, 1, 36)
    await foto('2-rapido')
    for i in range(30): await F()
    await mueve(1, 0, 30)
    await foto('3-parado')
    for i in range(10): await F()
    await mueve(0, .4, 24)
    for i in range(10): await F(cap=1 - (i + 1) / 10)
    st['cap'] = 0
    # 4) las luces del tren, de cerca
    await corte("__esc.vista.setFocus({car:0});__esc.step(1.2,1/30,true)")
    await seg('Enciende y apaga<br>las luces', 'del tren', int(FPS * 3.8), {20: lambda: toca('mLuz', '4-luces-apagadas'), 70: lambda: toca('mLuz')})
    # 5) las casitas
    h = await pg.evaluate(CASA_JS)
    if h:
        await corte(f"__esc.vista.setFocus(null);__esc.vista.setCine(false);__esc.vista.look({{t:[{h['x']},{h['y']}+3,{h['z']}],d:34,el:.55,az:.4}});__esc.step(1.5,1/30,true)")
        sx, sy = await pg.evaluate(f"({PROY})({h['x']},{h['y']}+{h['hh']}*.4,{h['z']})")
        await seg('Toca las casitas', 'se encienden y se apagan', int(FPS * 5.2), {16: lambda: toque(sx, sy, '5-casa-apagada'), 80: lambda: toque(sx, sy)})
    # 6) armar el tren
    await corte("__esc.vista.setFocus(null);__esc.vista.setCine(true);__esc.step(1.5,1/30,true)")
    await seg('Arma tu tren', 'más vagones y otros colores', int(FPS * 5.8), {16: lambda: toca('mMas'), 60: lambda: toca('mMas', '6-vagones'), 104: lambda: toca('mCol', '6-colores')})
    # 7) las agujas
    a = await pg.evaluate(AGUJA_JS)
    if a:
        await corte(f"(()=>{{const m=__esc.MU.get(__esc.E.k);__esc.mando(.4);m.tren.s=Math.max(3,{a['s']}-44);__esc.vista.setFocus(null);__esc.vista.setCine(false);__esc.vista.look({{t:[{a['x']},{a['y']}+1,{a['z']}],d:56,el:1.0,az:.2}});__esc.step(.5,1/30,true)}})()")
        await foto('7-aguja-antes')
        await seg('Elige el camino', 'cambia la aguja', int(FPS * 8.5), {24: lambda: toca('mAg', '7-aguja')})
        await foto('7-aguja-despues')
    # 8) la tarjeta final
    for i in range(int(FPS * .8)): await F(cie=(i + 1) / (FPS * .8))
    for i in range(int(FPS * 2.8)): await F(paso=False, cie=1)
    if prueba:
        await foto('9-final'); await ctx.close(); return print('trailer prueba, fotogramas', st['n'], 'errores', err[:2], flush=True)
    ff.stdin.close(); ff.wait(); dur = st['n'] / FPS
    with wave.open(str(wav), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(clips.SR); w.writeframes(clips.caja(dur).tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(vid), '-i', str(wav), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', str(out)], check=True)
    print(out.name, f'{dur:.1f} s', f'{out.stat().st_size / 1e6:.1f} MB', 'errores', err[:2], flush=True); await ctx.close()


async def main():
    prueba = '--prueba' in sys.argv; quien = [a for a in sys.argv[1:] if not a.startswith('--')] or list(PLAN)
    OUT.mkdir(exist_ok=True); srv = serve(8842, ROOT)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=chromium_args(True))
        for q in quien: await (trailer(b, prueba) if q == 'trailer' else graba(b, q, PLAN[q], prueba))
        await b.close()
    srv.shutdown()

if __name__ == '__main__':
    asyncio.run(main())
