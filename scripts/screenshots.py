"""Screenshot the four main Orbit screens at 393x852 from the production build.
Usage: npm run build && python3 scripts/screenshots.py [out-dir]
Requires Playwright + Chromium. Clock is fixed to Sat 2 Jan 2027, 09:41 IST
so the Today greeting/atmosphere match the design reference.
"""
import functools
import http.server
import os
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(__file__), "..", "dist")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "screenshots")
os.makedirs(OUT, exist_ok=True)

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()

SCREENS = ["today", "chart", "bonds", "journal"]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 393, "height": 852}, device_scale_factor=2)
    page.clock.install(time="2027-01-02T09:41:00+05:30")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for screen in SCREENS:
        page.goto("about:blank")
        page.goto(f"http://127.0.0.1:{port}/?demo=1#/{screen}")
        page.wait_for_timeout(900)
        page.mouse.click(196, 400)  # skip launch splash
        page.wait_for_timeout(1800)
        page.screenshot(path=os.path.join(OUT, f"orbit-{screen}.png"))
        print("captured", screen)
    if errors:
        print("PAGE ERRORS:", errors)
        sys.exit(1)
    browser.close()
server.shutdown()
print("done ->", OUT)
