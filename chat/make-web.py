#!/usr/bin/env python3
"""Tạo bản web (thư mục docs/) từ file của app Android trong chat/src/main/assets.
Chạy lại lệnh này mỗi khi sửa app:  python3 chat/make-web.py"""
import pathlib, shutil

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "chat/src/main/assets"
out = root / "docs"
out.mkdir(exist_ok=True)

for name in ["app.js", "backend-firebase.js", "firebase-config.js"]:
    shutil.copy(src / name, out / name)

html = (src / "index.html").read_text(encoding="utf-8")

HEAD = """<meta name="theme-color" content="#1b5e3a">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Chat Công Ty">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
"""
CSS = """@media (min-width:800px){body{background:#dbe3dc}.view{max-width:760px;margin:0 auto;background:#eef2ee;box-shadow:0 0 24px #0002}}
.compose{padding-bottom:calc(8px + env(safe-area-inset-bottom))}
"""
SW = """<script>if("serviceWorker" in navigator)addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})})</script>
"""

def put(text, marker, add, before=True):
    assert text.count(marker) == 1, marker
    return text.replace(marker, add + marker if before else marker + add)

html = put(html, "<title>", HEAD)
html = put(html, "</style>", CSS)
html = put(html, "</body>", SW)
(out / "index.html").write_text(html, encoding="utf-8")
(out / ".nojekyll").write_text("")
print("Đã tạo bản web trong", out)
