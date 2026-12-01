"""Serve the experiment and original build at separate loopback origins."""
import argparse
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit, unquote
from zipfile import ZipFile

root = Path(__file__).resolve().parent

class Official(BaseHTTPRequestHandler):
    def do_GET(self):
        name = unquote(urlsplit(self.path).path).lstrip('/') or 'index.html'
        with ZipFile(root / 'baseline/v031.zip') as archive:
            try:
                data = archive.read(name)
            except KeyError:
                self.send_error(404)
                return
        self.send_response(200)
        self.send_header('Content-Type', mimetypes.guess_type(name)[0] or 'application/octet-stream')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

class Laboratory(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path == '/open-baseline':
            self.send_response(302)
            self.send_header('Location', 'http://127.0.0.1:%d/?qa=1' % self.server.reference_port)
            self.end_headers()
        else:
            super().do_GET()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8186)
    parser.add_argument('--baseline-port', type=int, default=8187)
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.baseline_port), Official) as game:
        with ThreadingHTTPServer(('127.0.0.1', args.port), partial(Laboratory, directory=root)) as lab:
            lab.reference_port = game.server_port
            Thread(target=game.serve_forever, daemon=True).start()
            print('场景实验室 http://127.0.0.1:%d/  ·  原版 A http://127.0.0.1:%d/?qa=1' %
                  (lab.server_port, game.server_port), flush=True)
            try:
                lab.serve_forever()
            except KeyboardInterrupt:
                pass
            finally:
                game.shutdown()

if __name__ == '__main__':
    main()
