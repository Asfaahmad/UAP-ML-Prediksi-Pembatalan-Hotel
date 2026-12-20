"""StayGuard — web Flask: halaman dan API prediksi risiko pembatalan.

Semua logika API ada di stayguard/service.py (dipakai juga oleh versi Streamlit).
"""
import os
import sys
from pathlib import Path

from flask import Flask, abort, jsonify, render_template, request

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from stayguard.service import Layanan  # noqa: E402

HALAMAN = {"model", "prediksi", "evaluasi", "data"}


def create_app(models_dir: str | Path = ROOT / "models") -> Flask:
    app = Flask(__name__)
    layanan = Layanan(models_dir)

    @app.get("/")
    def intro():
        return render_template("intro.html")

    @app.get("/<halaman>")
    def page(halaman):
        if halaman not in HALAMAN:
            abort(404)
        return render_template(f"{halaman}.html", halaman=halaman)

    @app.route("/api/<path:nama>", methods=["GET", "POST"])
    def api(nama):
        status, data = layanan.call("/api/" + nama, request.get_json(silent=True) if request.method == "POST" else None)
        return jsonify(data), status

    @app.errorhandler(404)
    def not_found(e):
        return render_template("404.html"), 404

    return app


app = create_app(Path(os.environ.get("STAYGUARD_MODELS", ROOT / "models")))

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)), debug=False)
