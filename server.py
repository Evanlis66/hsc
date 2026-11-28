#!/usr/bin/env python3
"""Local-only server for NAI Artist Prompt Studio.

Serves the static app and exposes a tiny read-only Danbooru proxy so the
browser can search without CORS / network restrictions. Nothing is stored.
"""

import json
import os
import socket
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.abspath(__file__))
DANBOORU = "https://danbooru.donmai.us"
SAFEBOORU = "https://safebooru.org"
HOST = "0.0.0.0"
PORT = 8765
ALLOWED_ENDPOINTS = {"tags.json", "posts.json"}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Accept, Content-Type")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/danbooru/"):
            self.handle_danbooru(parsed)
            return
        if parsed.path == "/api/safebooru/posts":
            self.handle_safebooru(parsed)
            return
        if parsed.path == "/api/safebooru/autocomplete":
            self.handle_safebooru_autocomplete(parsed)
            return
        if parsed.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def handle_danbooru(self, parsed):
        endpoint = parsed.path[len("/api/danbooru/"):]
        if endpoint not in ALLOWED_ENDPOINTS:
            self.send_json({"error": "Unsupported Danbooru endpoint"}, 404)
            return

        raw_params = parse_qs(parsed.query, keep_blank_values=True)
        params = {key: (values[0] if values else "") for key, values in raw_params.items()}
        target = DANBOORU + "/" + endpoint + "?" + urlencode(params)
        request = Request(
            target,
            headers={
                "Accept": "application/json",
                "User-Agent": "NAI-Artist-Studio/1.0 (personal local prompt tool)",
            },
        )
        try:
            with urlopen(request, timeout=25) as response:
                body = response.read()
                self.send_response(response.status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except HTTPError as error:
            body = error.read()
            message = body or json.dumps({"error": "Danbooru returned HTTP %s" % error.code}).encode("utf-8")
            self.send_response(error.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(message)))
            self.end_headers()
            self.wfile.write(message)
        except (URLError, TimeoutError, OSError) as error:
            self.send_json({"error": "Danbooru request failed: %s" % error}, 502)

    def handle_safebooru(self, parsed):
        raw_params = parse_qs(parsed.query, keep_blank_values=True)
        params = {key: (values[0] if values else "") for key, values in raw_params.items()}
        tags = params.get("tags", "")
        try:
            limit = int(params.get("limit", "100"))
        except ValueError:
            limit = 100
        limit = max(1, min(100, limit))
        target = SAFEBOORU + "/index.php?" + urlencode({
            "page": "dapi",
            "s": "post",
            "q": "index",
            "json": "1",
            "limit": str(limit),
            "tags": tags,
        })
        request = Request(
            target,
            headers={
                "Accept": "application/json",
                "User-Agent": "Mozilla/5.0",
            },
        )
        try:
            with urlopen(request, timeout=30) as response:
                body = response.read().strip() or b"[]"
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except HTTPError as error:
            body = error.read() or json.dumps({"error": "Safebooru returned HTTP %s" % error.code}).encode("utf-8")
            self.send_response(error.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (URLError, TimeoutError, OSError) as error:
            self.send_json({"error": "Safebooru request failed: %s" % error}, 502)

    def handle_safebooru_autocomplete(self, parsed):
        raw_params = parse_qs(parsed.query, keep_blank_values=True)
        q = (raw_params.get("q") or [""])[0].strip()
        target = SAFEBOORU + "/autocomplete.php?" + urlencode({"q": q})
        request = Request(
            target,
            headers={
                "Accept": "application/json",
                "User-Agent": "Mozilla/5.0",
            },
        )
        try:
            with urlopen(request, timeout=20) as response:
                body = response.read().strip() or b"[]"
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except HTTPError as error:
            body = error.read() or json.dumps({"error": "Safebooru returned HTTP %s" % error.code}).encode("utf-8")
            self.send_response(error.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (URLError, TimeoutError, OSError) as error:
            self.send_json({"error": "Safebooru autocomplete failed: %s" % error}, 502)

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        sys.stderr.write("[server] " + (fmt % args) + "\n")


def lan_ip():
    """获取本机局域网 IP，供同一 Wi-Fi 下的手机访问。"""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        return ""


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    url = "http://127.0.0.1:%s/" % PORT
    print("NAI 画师串工坊已启动：%s" % url)
    ip = lan_ip()
    if ip:
        print("手机与电脑连同一 Wi-Fi 时，手机浏览器打开：http://%s:%s/" % (ip, PORT))
    print("Danbooru / Safebooru 均通过本机代理访问；按 Ctrl+C 停止。")
    if not os.environ.get('NAI_NO_BROWSER'):
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()