# Desain StayGuard — UAP Machine Learning

Tanggal: 20 Desember 2026 · Pemilik: Asfa Ahmad (202310370311203)

## 1. Tujuan dan alasan

StayGuard memprediksi peluang sebuah reservasi hotel dibatalkan **saat booking dibuat**, menjelaskan alasannya dengan SHAP, dan menyarankan tindakan (minta deposit, kirim pengingat, hitung overbooking). Masalah nyatanya: kamar kosong mendadak = pendapatan hilang; hotel butuh tanda bahaya lebih awal.

Proyek ini juga harus bisa dipertanggungjawabkan di depan aslab: bobot terbesar ada di *penjelasan hasil analisis* (20) dan *menjawab pertanyaan* (20). Jadi setiap keputusan (kolom yang dibuang, cara split, threshold) harus punya alasan tertulis.

## 2. Sasaran, bukan sasaran, anti-sasaran

**Sasaran**
- 2 model deep learning (FFNN, TabNet) + baseline XGBoost, dibandingkan dengan metrik yang relevan.
- Error analysis: di mana dan kenapa model salah.
- SHAP per prediksi di web.
- Web Flask custom, menarik dan responsif, online di Hugging Face Spaces.
- README lengkap (deskripsi, instalasi, model, hasil + grafik, link demo).
- Peta Belajar untuk persiapan tanya-jawab.

**Bukan sasaran**
- Sistem booking sungguhan, login, atau database.
- Augmentasi data (tidak dibutuhkan; kelas batal ±37%, tidak timpang parah).

**Anti-sasaran** (gagal walau "jalan")
- Kebocoran target: akurasi ~100% karena `reservation_status` ikut dipakai.
- Kode atau struktur yang mirip Modul 6 atau mahasiswa lain (nilai maks. D).
- Tampilan template / "AI slop".
- Angka di web berbeda dengan notebook.
- Web mati atau tidur saat demo.

## 3. Batasan

- Dataset: Hotel Booking Demand (Antonio, de Almeida & Nunes, 2019), Kaggle `jessemostipak/hotel-booking-demand`, 119.390 baris × 32 kolom.
- Training di Google Colab lewat browser; notebook sel per langkah dengan judul.
- Satu framework deep learning di web: **PyTorch CPU** (TabNet = pytorch-tabnet, FFNN juga PyTorch). TensorFlow dihapus dari requirements.
- Lokal di Mac: PDM, `requires-python = ">=3.11,<3.14"`, Flask di `PORT=5001`.
- Deploy: Hugging Face Spaces (Docker, port 7860). Free tier tidur setelah lama tak dipakai → buka 10 menit sebelum demo.
- Commit atas nama Asfa Ahmad <asfaahmad007@gmail.com>, tanpa co-author/atribusi Claude.
- Desain dibuat sebagai prototipe di kanvas desain dulu, disetujui, baru diterapkan.

## 4. Pendekatan yang dipertimbangkan

| Pilihan | Untung | Rugi |
|---|---|---|
| **A. Flask custom di HF Spaces (Docker)** — *dipilih* | Sesuai "Custom Web (direkomendasikan)" di modul; RAM cukup untuk torch + SHAP; desain bebas; beda jelas dari Modul 6 | Perlu menulis Dockerfile sekali |
| B. Streamlit Cloud | Jalur sudah terbukti di Modul 6 | Harus mengakali CSS/SVG lagi; struktur mirip Modul 6 |
| C. Flask di Render free | Sederhana | RAM 512 MB sempit untuk torch + SHAP; cold start saat demo |

Asfa memilih **A**.

## 5. Data dan preprocessing

**Kolom yang dibuang (dengan alasan untuk aslab)**
- `reservation_status`, `reservation_status_date` — hasil akhir booking; isinya jawaban → bocor.
- `assigned_room_type`, `booking_changes`, `days_in_waiting_list` — bisa berubah *setelah* booking dibuat; tidak tersedia saat prediksi awal. Dicatat di notebook berapa skor turun jika dibuang vs dipakai (bukti bahwa keputusan ini disengaja).
- `company`, `agent` (ID) → diganti fitur biner `ada_agen`, `ada_perusahaan` (+ agen top-N sebagai kategori).

**Fitur turunan**: total malam, total tamu, musim/bulan kedatangan, `lead_time` log1p, `adr` per tamu, negara top-20 + "Lainnya", `is_portugal` (asal dataset).

**Pembersihan**: buang baris tanpa tamu (adults+children+babies = 0), `adr` negatif/ekstrem, isi `children` kosong dengan 0. Duplikat dihitung dan dilaporkan; keputusan dedup dicatat di notebook (dataset tidak punya ID booking, jadi duplikat bisa saja booking berbeda).

**Split berbasis waktu** (realistis: model memprediksi booking masa depan):
- train: kedatangan Jul 2015 – Des 2016
- validasi: Jan – Apr 2017
- test: Mei – Agt 2017
Pembanding split acak dicantumkan sekali untuk menunjukkan selisihnya.

**Artefak preprocessing** disimpan ke `models/preprocess.json` (+ joblib bila perlu): daftar kategori, mean/std, kolom log1p. Web memakai file yang sama persis.

## 6. Model

- **XGBoost** (baseline): fitur one-hot/ordinal, early stopping di validasi.
- **FFNN** (PyTorch): embedding per kolom kategori + fitur numerik ter-standardisasi → MLP (BatchNorm, Dropout), BCE berbobot kelas, AdamW, early stopping.
- **TabNet** (pytorch-tabnet): kolom kategori lewat `cat_idxs`/`cat_dims`, early stopping; mask attention disimpan untuk ditampilkan.
- **Tuning**: Optuna, ±30 trial per model di validasi (memenuhi poin "peningkatan akurasi: tuning"). Ensemble rata-rata peluang dicoba sebagai pembanding opsional.
- **Seed** tetap, dicatat.

**Metrik** (di test set, waktu terbaru): ROC-AUC, PR-AUC, F1, precision, recall kelas batal, accuracy, Brier score (kalibrasi), waktu inferensi, ukuran file, jumlah parameter.

**Threshold berbasis biaya**: selain 0,5, dipilih threshold yang meminimalkan biaya = (kamar kosong karena batal tak terdeteksi) vs (tindakan sia-sia ke tamu yang sebenarnya datang). Rasio biaya bisa digeser di web.

## 7. Error analysis

- Confusion matrix per model, dan di mana ketiganya sama-sama salah.
- Kesalahan per segmen: jenis hotel, lead time (bin), deposit_type, market_segment, customer_type, negara, bulan.
- Daftar FP dan FN yang paling yakin tapi salah, dengan SHAP-nya: pola apa yang menipu model.
- Kurva kalibrasi.
- Kesimpulan tertulis: "model lemah di …, karena …, saran perbaikan …".

## 8. Penjelasan (SHAP)

- Satu cara yang sama untuk ketiga model: SHAP model-agnostic (PermutationExplainer) di ruang fitur asli dengan latar ±100 baris train, sehingga label faktor di web terbaca manusia ("lead time 210 hari", bukan "fitur_17"). Target < 1 detik per prediksi di CPU; jika lambat, latar dikecilkan.
- Global: beeswarm/bar SHAP di notebook dan halaman Evaluasi.
- TabNet: mask attention ditampilkan sebagai pembanding.

## 9. Web StayGuard

**Alur desain**: referensi Dribbble (hotel booking dashboard, travel dashboard, risk score, prediction UI, gauge, data viz) dan Awwwards (situs hotel/travel) → ringkasan pilihan ke Asfa → prototipe di kanvas desain (desktop + HP) → disetujui → diterapkan. Identitas visual sendiri (bukan palet/komponen Modul 6). `prefers-reduced-motion` dihormati.

**Halaman**
1. **Intro** beranimasi: apa itu StayGuard, tombol Masuk / Lewati.
2. **Pilih model**: etalase tiga model dengan kartu identitas (parameter, ukuran file, akurasi test, waktu prediksi terakhir); bisa keyboard dan usap.
3. **Prediksi**: form booking interaktif (tanggal, lead time, tamu, deposit, segmen, dll.), meteran risiko, faktor SHAP, grafik what-if (mis. geser lead time / deposit), saran tindakan sesuai tingkat risiko, tombol "contoh booking" untuk demo cepat.
4. **Evaluasi**: tabel perbandingan model, ROC & PR, confusion matrix, kalibrasi, error analysis per segmen, kurva training, penggeser rasio biaya untuk threshold.
5. **Tentang data**: sumber, kolom yang dibuang dan alasannya.

**Teknis**: Flask + HTML/CSS/JS vanilla (tanpa framework berat), endpoint JSON `/api/predict` dan `/api/explain`; model dimuat sekali saat start; inferensi `torch.no_grad()`; `models/check_predictions.json` berisi prediksi beberapa baris test dari Colab dan skrip `scripts/check_parity.py` membuktikan web = notebook.

## 10. Repo, dokumentasi, verifikasi

- Struktur: `notebooks/` (notebook Colab), `models/` (bobot + preprocess), `app/` (Flask), `reports/figures/`, `scripts/`, `Dockerfile`, `pyproject.toml` (PDM), `requirements.txt` (torch CPU).
- README diisi: model, tabel hasil, grafik, error analysis, link demo; port lokal 5001.
- Sebelum selesai: notebook jalan ulang dari awal tanpa error, skrip parity lolos, web dicek di browser desktop dan ukuran HP, angka README = notebook.
- Akhir: **Peta Belajar** (format seperti Modul 5/6) — konsep, keputusan, dan kemungkinan pertanyaan aslab beserta jawabannya.

## 11. Diserahkan ke pembuat (keputusan kecil)

Arsitektur persis FFNN, rentang Optuna, nilai default form, palet dan tipografi (lewat prototipe), pilihan library grafik di web, nama endpoint.
