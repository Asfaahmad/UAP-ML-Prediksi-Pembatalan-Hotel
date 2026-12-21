from tests.test_api import CONTOH, client  # noqa: F401  (memakai folder model kecil dari fixture)
from tests.test_models import trained  # noqa: F401


def test_layanan_call_predict_and_errors(trained):  # noqa: F811
    from stayguard.service import Layanan
    models_dir, _, _ = trained
    lay = Layanan(models_dir)
    status, j = lay.call("/api/predict", {"model": "ffnn", "booking": dict(CONTOH)})
    assert status == 200 and 0 <= j["prob"] <= 1
    status, j = lay.call("/api/predict", {"model": "svm", "booking": dict(CONTOH)})
    assert status == 404
    status, j = lay.call("/api/predict", {"model": "xgb", "booking": {**CONTOH, "lead_time": -1}})
    assert status == 422 and "lead_time" in j["errors"]
    status, j = lay.call("/api/tidak-ada", {})
    assert status == 404
    status, j = lay.call("/api/models", None)
    assert status == 200 and len(j) == 4
