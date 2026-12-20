# StayGuard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun StayGuard — prediksi risiko pembatalan booking hotel (XGBoost baseline, FFNN, TabNet) dengan error analysis, SHAP per prediksi, web Flask custom online di Hugging Face Spaces, README lengkap, dan Peta Belajar.

**Architecture:** Satu paket Python `stayguard/` (fitur, preprocessing, model, explainer) dipakai **sama persis** oleh notebook Colab (repo di-clone di Colab) dan oleh web Flask — inilah jaminan angka web = notebook. Notebook menghasilkan artefak di `models/` dan `reports/`; web hanya memuat artefak itu. Frontend HTML/CSS/JS vanilla mengikuti prototipe yang disetujui Asfa.

**Tech Stack:** Python 3.12, pandas, numpy, scikit-learn, PyTorch CPU, pytorch-tabnet, xgboost, optuna, shap, matplotlib, Flask, gunicorn, pytest, PDM (Mac), Docker (HF Spaces).

**Spec:** `docs/superpowers/specs/2026-12-20-stayguard-design.md`

## Global Constraints

- Dataset: Kaggle `jessemostipak/hotel-booking-demand` (`hotel_bookings.csv`, 119.390 × 32), sitasi Antonio, de Almeida & Nunes (2019), *Data in Brief* 22:41–49.
- Kolom dibuang: `reservation_status`, `reservation_status_date`, `assigned_room_type`, `booking_changes`, `days_in_waiting_list`; `agent`/`company` diganti `ada_agen`/`ada_perusahaan` (+ agen top-N).
- Split waktu: train kedatangan Jul 2015–Des 2016, val Jan–Apr 2017, test Mei–Agt 2017.
- Satu framework DL: PyTorch CPU. Tidak ada TensorFlow.
- `requires-python = ">=3.11,<3.14"`; Docker image Python 3.12.
- Lokal: Flask `PORT=5001`. HF Spaces: port 7860.
- Seed global = 42.
- Commit: `Asfa Ahmad <asfaahmad007@gmail.com>`, tanpa trailer co-author/atribusi Claude.
- Notebook Colab: sel per langkah, tiap sel diawali judul markdown berbahasa Indonesia.
- Desain web: prototipe kanvas disetujui Asfa **sebelum** Task 9; identitas visual bukan Modul 6; `prefers-reduced-motion` dihormati; rapi di lebar 375 px.
- Teks UI dan README: Bahasa Indonesia.

## Review Focus

1. Form diisi kategori yang tidak dikenal (negara/agen baru) → dipetakan ke "Lainnya", tidak error. (Task 2)
2. Form dengan nilai tidak masuk akal (0 tamu, lead time negatif, malam = 0, field kosong) → API 422 dengan pesan Indonesia per field, bukan 500. (Task 8)
3. Tanggal kedatangan di luar rentang data (mis. 2027) → tetap diprediksi; fitur bulan/musim tetap valid. (Task 1)
4. Explainer lambat di CPU HF Spaces → `/api/explain` < 2 detik untuk satu baris. (Task 6)
5. Web dibuka di HP / dengan reduced motion → tidak ada overflow horizontal, animasi mati. (Task 9)

---

## File Structure

```
stayguard/__init__.py
stayguard/features.py      # clean(), add_features(), split_by_time()
stayguard/preprocess.py    # Preprocessor: fit/transform/save/load (JSON)
stayguard/models.py        # FFNN (nn.Module), load_predictors() -> dict[str, Predictor]
stayguard/explain.py       # explain_row()
stayguard/schema.py        # FORM_FIELDS + validate_booking()
notebooks/01_data_dan_training.ipynb
notebooks/02_evaluasi_dan_error_analysis.ipynb
models/{xgb.json, ffnn.pt, tabnet.zip, preprocess.json, metrics.json, evaluation.json, check_predictions.json, shap_background.parquet}
app/app.py, app/templates/*.html, app/static/{css,js,img}/
scripts/check_parity.py
tests/{fixtures/sample.csv, test_features.py, test_preprocess.py, test_models.py, test_explain.py, test_api.py}
pyproject.toml, requirements.txt, Dockerfile, README.md
```

---

### Task 1: Fitur dan split waktu

**Files:** Create `stayguard/__init__.py`, `stayguard/features.py`, `tests/fixtures/sample.csv` (±300 baris asli dari dataset, mencakup ketiga periode split), `tests/test_features.py`, `pyproject.toml`, `requirements.txt` (ganti isi lama).

**Interfaces — Produces:**
- `LEAK_COLUMNS: list[str]`, `TARGET = "is_canceled"`
- `clean(df: pd.DataFrame) -> pd.DataFrame` — buang kolom bocor, baris tanpa tamu, `adr < 0` atau `adr > 5000`; `children` NaN → 0.
- `add_features(df) -> pd.DataFrame` — `total_malam`, `total_tamu`, `adr_per_tamu`, `bulan_kedatangan` (1–12), `musim`, `tanggal_kedatangan` (datetime), `ada_agen`, `ada_perusahaan`, `is_portugal`.
- `split_by_time(df) -> tuple[df, df, df]` (train, val, test) menurut batas di Global Constraints.

- [ ] Step 1: tulis tes — `test_clean_drops_leak_columns` (tak satu pun `LEAK_COLUMNS` tersisa), `test_clean_drops_zero_guest_rows`, `test_add_features_month_range` (1..12, termasuk baris tanggal 2027-03-10 → 3), `test_split_by_time_no_overlap` (max tanggal train < min val ≤ max val < min test), `test_split_sizes_nonzero`.
- [ ] Step 2: `pdm run pytest tests/test_features.py -v` → FAIL (modul belum ada).
- [ ] Step 3: implementasi; `pyproject.toml` (PDM, `requires-python = ">=3.11,<3.14"`, torch CPU index untuk linux, torch biasa untuk darwin).
- [ ] Step 4: tes → PASS.
- [ ] Step 5: commit `Tambah modul fitur dan split waktu`.

### Task 2: Preprocessor tersimpan

**Files:** Create `stayguard/preprocess.py`, `tests/test_preprocess.py`.

**Interfaces — Produces:**
- `CAT_COLS: list[str]`, `NUM_COLS: list[str]`, `LOG_COLS = ["lead_time", "adr", "adr_per_tamu"]`
- `class Preprocessor`: `fit(df) -> Preprocessor` (kategori top-20 negara, top-15 agen, sisanya `"Lainnya"`; mean/std numerik setelah log1p), `transform_cat(df) -> np.ndarray[int64]` (indeks 0 = Lainnya/unknown), `transform_num(df) -> np.ndarray[float32]`, `transform_onehot(df) -> np.ndarray` (untuk XGBoost), `cat_dims -> list[int]`, `save(path)`, `Preprocessor.load(path)` (JSON).

- [ ] Step 1: tes — `test_roundtrip_json_identical` (transform sebelum & sesudah save/load sama persis), `test_unknown_country_maps_to_zero` (negara `"ZZZ"` → indeks 0), `test_num_standardized` (mean train ≈ 0, std ≈ 1, tol 1e-3), `test_no_nan_output`.
- [ ] Step 2: FAIL. Step 3: implementasi. Step 4: PASS. Step 5: commit `Tambah preprocessor tersimpan JSON`.

### Task 3: Model dan antarmuka prediktor

**Files:** Create `stayguard/models.py`, `tests/test_models.py`.

**Interfaces — Produces:**
- `class FFNN(nn.Module)`: `__init__(cat_dims: list[int], n_num: int, emb_dim_rule="min(50,(n+1)//2)", hidden=(256,128,64), dropout=0.3)`; `forward(x_cat: LongTensor, x_num: FloatTensor) -> logits [B]`.
- `class Predictor(Protocol)`: `key: str`, `name: str`, `predict_proba(df: pd.DataFrame) -> np.ndarray` (peluang batal, shape [n]), `info() -> dict` (parameter, ukuran file KB, akurasi test).
- `load_predictors(models_dir: Path) -> dict[str, Predictor]` dengan key `"xgb"`, `"ffnn"`, `"tabnet"`. FFNN dijalankan `eval()` + `torch.no_grad()`.

- [ ] Step 1: tes — `test_ffnn_output_shape` (batch 8 → shape [8]), `test_predict_proba_range` (semua di [0,1]) untuk FFNN acak terlatih 1 epoch pada fixture, `test_ffnn_eval_deterministic` (dua panggilan identik).
- [ ] Step 2: FAIL. Step 3: implementasi. Step 4: PASS. Step 5: commit `Tambah FFNN dan antarmuka prediktor`.

### Task 4: Notebook 01 — data dan training (Colab)

**Files:** Create `notebooks/01_data_dan_training.ipynb`; artefak ke `models/`, grafik ke `reports/figures/`.

**Interfaces — Consumes:** Task 1–3. **Produces:** semua file `models/*` di File Structure kecuali `evaluation.json`; `metrics.json` = `{model_key: {roc_auc, pr_auc, f1, precision, recall, accuracy, brier, threshold_05, n_params, size_kb, infer_ms}}`; `check_predictions.json` = 20 baris test (raw) + peluang tiap model.

Sel (masing-masing berjudul): Setup & clone repo → Unduh dataset (Kaggle API atau upload; Asfa yang klik izin Drive/Kaggle) → Cek syarat (baris ≥ 50.000, kolom ≥ 12) → EDA (distribusi target, lead time, deposit, negara, tren bulanan) → Kebocoran: skor XGBoost **dengan** vs **tanpa** kolom bocor → Duplikat: hitung & keputusan → Split waktu (+ pembanding split acak) → Preprocessing & simpan → XGBoost + Optuna (30 trial) → FFNN + Optuna (30 trial, early stopping, kurva loss) → TabNet + Optuna (30 trial) → Ensemble rata-rata (pembanding) → Tabel metrik test → Simpan artefak & `check_predictions.json` → commit artefak dari Colab atau unduh ke Mac.

- [ ] Step 1: tulis notebook di repo; jalankan seluruhnya di Colab lewat browser.
- [ ] Step 2: verifikasi — semua sel jalan tanpa error; `metrics.json` ada 3 model; ROC-AUC tanpa kolom bocor < 0,99 (bukti tidak bocor).
- [ ] Step 3: kirim tabel metrik ke Asfa; commit `Tambah notebook training dan artefak model`.

### Task 5: Notebook 02 — evaluasi dan error analysis

**Files:** Create `notebooks/02_evaluasi_dan_error_analysis.ipynb`, `models/evaluation.json`, grafik `reports/figures/*.png`.

**Produces:** `evaluation.json` = `{roc: {model: [[fpr,tpr]...]}, pr: {...}, confusion: {model: [[tn,fp],[fn,tp]]}, calibration: {...}, segments: [{kolom, nilai, n, error_rate, fn_rate, fp_rate, model}], top_errors: [{row, prob, label, top_shap:[...]}], cost_curve: {model: [[threshold, biaya]...]}, training_curves: {...}, shap_global: [{fitur, mean_abs}]}`.

Isi: confusion matrix, ROC & PR, kalibrasi + Brier, overlap kesalahan ketiga model, error per segmen (hotel, bin lead time, deposit_type, market_segment, customer_type, negara top, bulan), 10 FP & 10 FN paling yakin + SHAP, threshold biaya (rasio default 1:3), SHAP global, **kesimpulan tertulis** (lemah di mana, kenapa, saran).

- [ ] Step 1: tulis & jalankan di Colab. Step 2: verifikasi angka confusion konsisten dengan `metrics.json` (f1 dihitung ulang sama ±1e-6). Step 3: commit `Tambah evaluasi dan error analysis`.

### Task 6: Explainer SHAP per baris

**Files:** Create `stayguard/explain.py`, `tests/test_explain.py`.

**Interfaces — Produces:** `explain_row(predictor: Predictor, row: pd.DataFrame, background: pd.DataFrame, max_evals: int | None = None) -> dict` (None = minimum yang diterima SHAP, 2·n_fitur+1) = `{"base": float, "prob": float, "faktor": [{"fitur": str, "label": str, "nilai": str, "shap": float}]}` urut |shap| menurun; `label` nama fitur berbahasa Indonesia dari `FEATURE_LABELS: dict[str,str]`. Pakai `shap.PermutationExplainer` di ruang fitur mentah (fungsi model membungkus preprocess + predict_proba).

- [ ] Step 1: tes — `test_shap_additivity` (`base + sum(shap) ≈ prob`, tol 0,02), `test_explain_under_2s` (background 100 baris, CPU), `test_labels_indonesian` (semua fitur punya label).
- [ ] Step 2: FAIL. Step 3: implementasi. Step 4: PASS. Step 5: commit `Tambah explainer SHAP per prediksi`.

### Task 7: Riset desain dan prototipe (gerbang persetujuan)

**Files:** artefak kanvas Design (bukan di repo).

- [ ] Step 1: telusuri Dribbble (kata kunci di spec, beberapa shot) dan Awwwards (situs hotel/travel) lewat browser; kirim ringkasan pilihan desain (palet, tipografi, motif, interaksi) ke Asfa.
- [ ] Step 2: buat prototipe di tipe Design: artboard Intro, Pilih Model, Prediksi, Evaluasi, versi HP; data contoh dari `metrics.json`/`evaluation.json` nyata.
- [ ] Step 3: lihat dengan artifact-emulator; revisi sampai Asfa **menyetujui**. Task 9 tidak boleh dimulai sebelum ini.

### Task 8: API Flask

**Files:** Create `stayguard/schema.py`, `app/app.py`, `tests/test_api.py`, `scripts/check_parity.py`.

**Interfaces — Produces:**
- `FORM_FIELDS: list[dict]` (nama, label, tipe, min, max, pilihan, default); `validate_booking(data: dict) -> tuple[pd.DataFrame | None, dict[str,str]]` (error per field, Bahasa Indonesia).
- `GET /api/models` → `[Predictor.info()]`; `GET /api/form` → `FORM_FIELDS`; `POST /api/predict {model, booking}` → `{prob, tingkat: "rendah"|"sedang"|"tinggi", saran: [str], ms}`; `POST /api/explain {model, booking}` → hasil `explain_row`; `POST /api/whatif {model, booking, fitur, nilai: [..]}` → `[[nilai, prob]]`; `GET /api/evaluation` → `evaluation.json`. Input tidak valid → 422 `{errors}`.
- Ambang tingkat: < 0,30 rendah, 0,30–0,60 sedang, > 0,60 tinggi (saran: rendah → konfirmasi biasa; sedang → pengingat H-7 & H-1; tinggi → minta deposit / masukkan ke hitungan overbooking).
- `scripts/check_parity.py`: muat `check_predictions.json`, prediksi ulang lewat `load_predictors`, cetak selisih maks; exit 1 jika > 1e-5.

- [ ] Step 1: tes — `test_predict_ok` (booking contoh → 200, prob ∈ [0,1]), `test_predict_zero_guests_422`, `test_predict_negative_lead_time_422`, `test_predict_missing_field_422`, `test_unknown_country_ok`, `test_unknown_model_404`, `test_whatif_monotone_length`.
- [ ] Step 2: FAIL. Step 3: implementasi (model dimuat sekali saat start). Step 4: PASS; `python scripts/check_parity.py` → "selisih maks ≤ 1e-5". Step 5: commit `Tambah API Flask dan skrip cek kesamaan`.

### Task 9: Frontend sesuai prototipe

**Files:** Create `app/templates/{base,intro,models,predict,evaluasi,data}.html`, `app/static/css/*.css`, `app/static/js/*.js`, `app/static/img/*`.

Diterapkan dari prototipe yang disetujui: intro beranimasi, etalase model (keyboard ←/→, Enter, usap, Esc ke beranda), form + meteran risiko + faktor SHAP + what-if + saran + "contoh booking", halaman Evaluasi dari `/api/evaluation`, halaman Data.

- [ ] Step 1: jalankan `PORT=5001 pdm run python app/app.py` di Mac; buka di browser bawaan.
- [ ] Step 2: verifikasi — tiap halaman dibuka tanpa error konsol; lebar 1440 px dan 375 px tanpa scroll horizontal; reduced motion mematikan animasi; prediksi "contoh booking" sama dengan baris di `check_predictions.json`.
- [ ] Step 3: kirim tangkapan layar ke Asfa; commit `Tambah antarmuka web StayGuard`.

### Task 10: Deploy Hugging Face Spaces

**Files:** Create `Dockerfile` (python:3.12-slim, `pip install -r requirements.txt` dengan torch CPU, `gunicorn -b 0.0.0.0:7860 app.app:app`), `README.md` frontmatter HF (`sdk: docker`, `app_port: 7860`) di repo Space.

- [ ] Step 1: Asfa membuat/masuk akun HF dan Space (Claude tidak mengetik password); push isi repo ke Space.
- [ ] Step 2: verifikasi — build sukses; halaman online terbuka di desktop dan HP; `/api/predict` contoh = lokal; `/api/explain` < 2 detik.
- [ ] Step 3: commit `Tambah Dockerfile untuk Hugging Face Spaces`.

### Task 11: README dan push GitHub

**Files:** Modify `README.md` (port 5001, instalasi PDM & pip, deskripsi 3 model, tabel metrik dari `metrics.json`, grafik `reports/figures`, ringkasan error analysis, kolom bocor & alasan, link live demo).

- [ ] Step 1: angka di README dicocokkan dengan `metrics.json` (skrip kecil atau cek manual satu per satu).
- [ ] Step 2: `git log` — semua commit atas nama Asfa Ahmad, tanpa `Co-authored-by`. Push ke `origin main` dari Mac.
- [ ] Step 3: verifikasi README tampil benar di GitHub.

### Task 12: Peta Belajar

- [ ] Step 1: buka Peta Belajar Modul 5 & 6 untuk format.
- [ ] Step 2: buat artefak Peta Belajar UAP: alur proyek, konsep (FFNN, embedding, TabNet & attentive transformer, XGBoost, SHAP, kebocoran data, split waktu, kalibrasi, threshold biaya), angka kunci dari `metrics.json`, temuan error analysis, ±30 pertanyaan aslab + jawaban.
- [ ] Step 3: cek setiap angka di Peta Belajar = `metrics.json`/`evaluation.json`.
