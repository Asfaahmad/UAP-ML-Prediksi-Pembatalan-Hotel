import json

from tests.test_models import trained  # noqa: F401


def test_export_component(trained, tmp_path):  # noqa: F811
    from scripts.build_streamlit_component import ekspor
    models_dir, _, _ = trained
    out = tmp_path / "komponen"
    ekspor(out, models_dir)
    for f in ["index.html", "model.html", "prediksi.html", "evaluasi.html", "data.html",
              "static/js/core.js", "static/js/bridge.js", "static/css/stayguard.css",
              "data/models.json", "data/form.json", "data/contoh.json", "data/fasad.json", "data/evaluation.json"]:
        assert (out / f).exists(), f
    html = (out / "prediksi.html").read_text()
    assert 'src="/static' not in html and 'href="/static' not in html
    assert 'href="/model"' not in html and 'href="model.html"' in html
    assert html.index("bridge.js") < html.index("core.js")
    assert len(json.loads((out / "data/models.json").read_text())) == 3
