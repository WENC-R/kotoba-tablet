"""Run the offline practice app and the example on a local-only HTTP server."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

root = Path(__file__).resolve().parent
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8765), handler) as server:
        url = "http://127.0.0.1:8765/"
        print("词岛日语", url + "app/")
        print("游戏平板示例", url + "app/example.html")
        print("按 Ctrl+C 退出")
        webbrowser.open(url + "app/")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
