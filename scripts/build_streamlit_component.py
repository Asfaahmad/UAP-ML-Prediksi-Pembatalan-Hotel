"""Ekspor halaman Flask menjadi komponen statis untuk versi Streamlit (streamlit_component/).

Jalankan ulang setiap kali template, CSS/JS, atau model berubah:
    python scripts/build_streamlit_component.py
"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

HALAMAN = {"/": "index.html", "/model": "model.html", "/prediksi": "prediksi.html",
           "/evaluasi": "evaluasi.html", "/data": "data.html"}
DATA = ["models", "form", "contoh", "fasad", "evaluation"]


def _tulis_ulang(html: str) -> str:
    html = html.replace('"/static/', '"static/')
    html = re.sub(r'href="/(model|prediksi|evaluasi|data)(\?[^"]*)?"', lambda m: f'href="{m.group(1)}.html{m.group(2) or ""}"', html)
    html = html.replace('href="/"', 'href="index.html"')
    return html.replace('<script src="static/js/core.js"></script>',
                        '<script src="static/js/bridge.js"></script>\n<script src="static/js/core.js"></script>')


def ekspor(out: str | Path = ROOT / "streamlit_component", models_dir: str | Path = ROOT / "models") -> Path:
    from app.app import create_app
    out = Path(out)
    if out.exists():
        shutil.rmtree(out)
    (out / "data").mkdir(parents=True)
    shutil.copytree(ROOT / "app" / "static", out / "static")
    klien = create_app(models_dir).test_client()
    for path, nama in HALAMAN.items():
        r = klien.get(path)
        assert r.status_code == 200, (path, r.status_code)
        (out / nama).write_text(_tulis_ulang(r.get_data(as_text=True)), encoding="utf-8")
    for d in DATA:
        r = klien.get(f"/api/{d}")
        (out / "data" / f"{d}.json").write_text(json.dumps(r.get_json(), ensure_ascii=False), encoding="utf-8")
    return out


if __name__ == "__main__":
    print("Komponen diekspor ke", ekspor())
