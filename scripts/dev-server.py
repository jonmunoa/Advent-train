"""Servidor local para probar a mano: como `python -m http.server`, pero sin caché (el navegador pide siempre la versión de ahora)
y con varios hilos (la web son decenas de módulos y el servidor de serie los sirve de uno en uno).

Uso:
  python scripts/dev-server.py [puerto]      # por defecto, 5173
y abre http://localhost:5173/escaparates.html?dia=9 (en local, ?dia=N enseña el día N; ?todos los enciende todos).
"""
import functools, http.server, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Sin_cache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', puerto), functools.partial(Sin_cache, directory=str(ROOT)))
    print(f'http://localhost:{puerto}/escaparates.html?dia=9', flush=True)
    srv.serve_forever()
