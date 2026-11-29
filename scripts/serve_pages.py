"""Serve the production build at a GitHub Pages-style subpath for QA."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class PagesHandler(SimpleHTTPRequestHandler):
    base = "/stratgrid"

    def log_request(self, code="-", size="-"):
        if str(code).startswith(("4", "5")):
            super().log_request(code, size)

    def translate_path(self, path):
        return super().translate_path(path.removeprefix(self.base))

    def send_head(self):
        if not urlsplit(self.path).path.startswith(self.base + "/"):
            self.send_error(404)
            return None
        return super().send_head()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default=4317, type=int)
    args = parser.parse_args()
    directory = Path(__file__).resolve().parents[1] / "dist"
    handler = partial(PagesHandler, directory=directory)
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
