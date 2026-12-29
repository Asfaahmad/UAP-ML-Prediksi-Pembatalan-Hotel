# StayGuard: Prediksi Risiko Pembatalan Reservasi Hotel

> **Prediksi Risiko Pembatalan Reservasi Hotel untuk Mengurangi Kerugian Pendapatan Menggunakan Feedforward Neural Network dan TabNet Berbasis Web dengan Penjelasan SHAP**

Ujian Akhir Praktikum (UAP) Machine Learning, Laboratorium Informatika, Universitas Muhammadiyah Malang

| | |
|---|---|
| Nama | Asfa Ahmad |
| NIM | 202310370311203 |
| Tema | Travel |
| Jenis data | Tabular (119.390 baris, 32 kolom) |
| Model | FFNN dan TabNet (deep learning), XGBoost (baseline), Ensemble |
| Live demo | **[stayguard-uap.streamlit.app](https://stayguard-uap.streamlit.app)** |

![Halaman lobi StayGuard](reports/figures/web_lobi.jpg)

**Ringkasan hasil** (22.177 booking uji, Mei–Agustus 2017):

- Model terpilih **FFNN**: akurasi 78,5%, F1 0,702, recall 0,623, ROC-AUC 0,878, ukuran 82 KB.
- Dengan ambang hemat biaya 0,13, booking batal senilai **€ 4,69 juta dari € 4,99 juta (94%)** terdeteksi lebih awal.
- Setiap prediksi dijelaskan dengan SHAP dan disertai saran tindakan.

**Daftar isi:** [1. Deskripsi Proyek](#1-deskripsi-proyek) · [2. Langkah Instalasi](#2-langkah-instalasi) · [3. Deskripsi Model](#3-deskripsi-model) · [4. Hasil dan Analisis](#4-hasil-dan-analisis) · [5. Live Demo dan Aplikasi Web](#5-link-live-demo-dan-aplikasi-web) · [Struktur Repo](#struktur-repo)

---

## 1. Deskripsi Proyek

### Latar belakang
Pembatalan reservasi membuat kamar kosong di saat terakhir dan pendapatan hilang. Hotel jarang tahu lebih awal booking mana yang berisiko batal, sehingga tidak sempat mengambil tindakan pencegahan seperti meminta deposit, mengirim pengingat, atau menghitung overbooking yang terukur.

### Tujuan
1. Memprediksi peluang sebuah booking dibatalkan **saat booking dibuat**, hanya dengan informasi yang tersedia saat itu.
2. Membandingkan dua model deep learning, **Feedforward Neural Network (FFNN)** dan **TabNet**, dengan **XGBoost** sebagai baseline.
3. Menerapkan **error analysis**: di mana dan kenapa model salah.
4. Menjelaskan setiap prediksi dengan **SHAP** dan menyajikannya di aplikasi web, lengkap dengan saran tindakan.

### Dataset
**Hotel Booking Demand**: Antonio, N., de Almeida, A., & Nunes, L. (2019). *Hotel booking demand datasets*. Data in Brief, 22, 41–49. Diunduh dari Kaggle: [`jessemostipak/hotel-booking-demand`](https://www.kaggle.com/datasets/jessemostipak/hotel-booking-demand). Isinya booking sebuah resort dan sebuah hotel kota di Portugal, kedatangan Juli 2015 sampai Agustus 2017. 37% booking berakhir batal.

### Pembersihan data

| Yang dicek | Sebelum | Sesudah |
|---|---|---|
| Jumlah baris | 119.390 | 119.208 (182 dibuang) |
| Baris tanpa tamu | 180 | 0 |
| Harga per malam tidak wajar | 2 (−6,38 dan 5.400) | 0 |
| Jumlah kolom | 32 | 27 (5 kolom bocor dibuang) |
| `children` kosong | 4 | diisi 0 |
| `country` kosong | 488 | "Tidak diketahui" |
| `agent` kosong | 16.340 | "0" (tanpa agen) |
| `company` kosong | 112.593 | diganti penanda ada/tidak ada |
| Baris duplikat | 31.994 | tetap dipakai, karena dataset tidak punya ID booking |

**Kolom bocor yang dibuang** (berisi hasil akhir atau baru diketahui setelah booking dibuat): `reservation_status`, `reservation_status_date`, `assigned_room_type`, `booking_changes`, `days_in_waiting_list`. Buktinya: dengan kolom itu ROC-AUC XGBoost menjadi **1,000**, tanpa kolom itu **0,915** (split acak).

**Augmentasi:** tidak dipakai, karena datanya sudah melebihi syarat 50.000 baris. Yang ditambahkan adalah fitur turunan (total malam, total tamu, harga per tamu, musim, dan penanda agen, perusahaan, serta Portugal).

### Pembagian data

| Bagian | Periode kedatangan | Jumlah | Batal |
|---|---|---|---|
| Train | Jul 2015 – Des 2016 | 78.589 | 36,2% |
| Validasi | Jan – Apr 2017 | 18.442 | 36,5% |
| Test | Mei – Agt 2017 | 22.177 | 40,6% |

Data dibagi menurut waktu, bukan acak, karena model dipakai untuk booking di masa depan. Split acak memberi ROC-AUC 0,943, sedangkan split waktu 0,878: lebih rendah, tapi lebih jujur.

## 2. Langkah Instalasi

```bash
git clone https://github.com/Asfaahmad/UAP-ML-Prediksi-Pembatalan-Hotel.git
cd UAP-ML-Prediksi-Pembatalan-Hotel
```

**Dengan PDM (disarankan, Python 3.11–3.13):**
```bash
pdm install
PORT=5001 pdm run python app/app.py
```

**Dengan pip:**
```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
PORT=5001 python app/app.py
```

Buka `http://localhost:5001`. Port 5001 dipakai karena port 5000 di macOS dipakai AirPlay.

**Versi Streamlit** (dipakai untuk live demo di Streamlit Community Cloud):
```bash
pdm run python scripts/build_streamlit_component.py   # ekspor halaman Flask ke streamlit_component/
pdm run streamlit run streamlit_app.py
```
Tampilan dan perhitungannya sama dengan versi Flask: halaman yang sama diekspor menjadi komponen Streamlit, dan panggilan API dijawab oleh `stayguard/service.py`, kode yang juga dipakai Flask. Jalankan ulang skrip ekspor setiap kali template, CSS/JS, atau model berubah.

<details>
<summary>Training ulang di Colab dan pengecekan kode</summary>

**Training ulang** (Google Colab, GPU T4): buka `notebooks/01_data_dan_training.ipynb` di Colab lalu *Run all*. Notebook meng-clone repo ini, mengunduh dataset, melatih ketiga model dengan Optuna (30 trial per model), dan menyimpan artefak ke `models/`. `notebooks/02_evaluasi_dan_error_analysis.ipynb` membuat evaluasi, error analysis, dan `models/evaluation.json`.

**Cek kode dan kesamaan web dengan notebook:**
```bash
pdm run pytest                       # 47 tes
pdm run python scripts/check_parity.py
```
`check_parity.py` memprediksi ulang 20 booking test lewat jalur yang dipakai web dan membandingkannya dengan angka dari Colab (selisih maksimum saat ini 9,2 × 10⁻⁷).

</details>

## 3. Deskripsi Model

Semua model menerima **29 fitur**: 18 numerik (lead time, lama inap, jumlah tamu, harga per malam, riwayat, dll., beberapa di-log lalu distandardisasi) dan 11 kategori (hotel, negara, agen, segmen pasar, deposit, musim, dll.). Preprocessing tersimpan di `models/preprocess.json` dan dipakai sama persis di Colab dan web (paket `stayguard/`).

| Model | Arsitektur | Hyperparameter terbaik (Optuna, 30 trial) |
|---|---|---|
| **XGBoost** (baseline) | Gradient boosting pohon keputusan, input one-hot (118 kolom), early stopping | max_depth 5, learning rate 0,059, 500 pohon, subsample 0,78 |
| **FFNN** | Embedding per kolom kategori + fitur numerik → Linear → BatchNorm → ReLU → Dropout (2 lapis: 128, 64) → 1 neuron sigmoid. BCE + AdamW, early stopping | lr 1,4 × 10⁻⁴, dropout 0,22, batch 512 |
| **TabNet** | Feature transformer + attentive transformer (sparsemax), Ghost BatchNorm, embedding kategori; mask attention menjadi penjelasan bawaan | n_d = n_a = 32, 6 decision step, γ 1,21, lr 0,0069 |
| **Ensemble** | Rata-rata peluang XGBoost, FFNN, dan TabNet (soft voting), tanpa training tambahan. Bisa dipilih di web seperti model lain | ROC-AUC test tertinggi: 0,883 |

**Tuning dan fine-tuning.** Hyperparameter dicari dengan Optuna di data validasi. Semua model dilatih dari nol, jadi tidak ada fine-tuning model pre-trained. Overfitting dicegah dengan dropout, weight decay, dan early stopping.

![Kurva training](reports/figures/kurva_training.png)

![Halaman pilih model](reports/figures/web_model.jpg)

## 4. Hasil dan Analisis

### Perbandingan di data test (Mei–Agustus 2017, ambang 0,5)

| Model | ROC-AUC | PR-AUC | F1 batal | Recall batal | Precision | Akurasi | Brier ↓ | Parameter | Ukuran | Waktu/booking |
|---|---|---|---|---|---|---|---|---|---|---|
| XGBoost | 0,879 | 0,834 | 0,695 | 0,606 | 0,815 | 0,784 | 0,148 | 19.604 simpul | 1.274 KB | 27 ms |
| **FFNN** | 0,878 | 0,836 | **0,702** | **0,623** | 0,803 | **0,785** | 0,145 | 18.559 | 82 KB | 18 ms |
| TabNet | 0,877 | 0,830 | 0,685 | 0,593 | 0,810 | 0,779 | 0,145 | 145.885 | 576 KB | 33 ms |
| Ensemble (rata-rata) | **0,883** | **0,837** | 0,696 | 0,606 | **0,817** | 0,785 | **0,143** | 184.048 | 1.932 KB | ±79 ms |

![Perbandingan model](reports/figures/perbandingan_model.png)
![ROC dan PR](reports/figures/roc_pr.png)
![Confusion matrix](reports/figures/confusion_matrix.png)

**Cara membaca confusion matrix FFNN:** dari 8.998 booking yang batal, 5.608 tertangkap dan 3.390 terlewat (recall 62,3%). Dari 6.985 yang ditebak batal, 5.608 benar dan 1.377 alarm palsu (precision 80,3%).

**Pembahasan.** Ketiga model hampir sama kuat (ROC-AUC 0,877–0,879). FFNN memberi F1 dan recall kelas batal tertinggi dengan ukuran file terkecil (82 KB) dan prediksi tercepat. TabNet memakai parameter terbanyak tanpa keuntungan akurasi; untuk data tabular berukuran sedang, model yang lebih sederhana sudah cukup. Ensemble memberi ROC-AUC tertinggi (0,883) dan bisa dipilih di web, tapi model bawaan web tetap FFNN: selisihnya kecil, sedangkan Ensemble harus menjalankan ketiga model sekaligus.

### Error analysis

![Error per segmen](reports/figures/error_segmen.png)

- **Kesalahan ketiga model sebagian besar sama.** 87% booking yang salah ditebak FFNN juga salah ditebak dua model lain. Yang sulit adalah datanya, bukan arsitekturnya: alasan pribadi atau perubahan rencana tidak tercatat saat booking dibuat.
- **Pembatalan paling sering terlewat** di segmen *Direct* (93%), lead time 0–7 hari (87%) dan 8–30 hari (76%), segmen *Corporate* (63%), serta tamu dari IRL, ESP, USA, dan GBR (±58–60%). Di kelompok ini pembatalan jarang (11–35%), sehingga model condong menebak "datang".
- **Salah tandai paling sering** pada tamu Portugal (FP rate 18%). Tamu PRT di data ini memang sering batal (62%), jadi model menggeneralisasi berlebihan. SHAP pada kesalahan paling yakin didominasi *negara = PRT* dan *agen = 9*.
- **Hampir sempurna** pada deposit *Non Refund* (0% salah) dan segmen *Groups*. Di dataset ini 99,95% booking Non Refund berakhir batal, jadi ini kekhasan data, bukan kepintaran model.

### Penjelasan (SHAP) dan kalibrasi

![SHAP global](reports/figures/shap_global.png)

SHAP global FFNN menempatkan negara asal, jumlah permintaan khusus, agen, jenis deposit, dan lead time sebagai faktor terbesar. Mask TabNet menekankan agen, lead time, dan harga per tamu: dua model berbeda sepakat pada faktor utamanya. Di web, setiap prediksi dijelaskan dengan `shap.PermutationExplainer` di ruang fitur asli, sehingga faktornya terbaca manusia ("Jarak pesan ke kedatangan = 167 hari: +8 poin").

![Kalibrasi](reports/figures/kalibrasi.png)

### Ambang berbasis biaya

![Ambang biaya](reports/figures/ambang_biaya.png)

Jika satu kamar kosong tak terduga dianggap 3× lebih mahal daripada satu tindakan sia-sia, ambang terbaik turun ke 0,11–0,16. Recall naik ke ±0,94–0,96 dan total biaya turun 37–45% dibanding ambang 0,5. Rasio biaya bisa digeser langsung di halaman Evaluasi.

**Saran perbaikan:**

1. Booking mendadak dan segmen Direct/Corporate: tambahkan fitur yang baru ada menjelang kedatangan (konfirmasi ulang, perubahan terakhir) dan pakai ambang lebih rendah khusus kelompok ini.
2. Tamu Portugal sering salah ditandai: tambahkan riwayat per tamu (ID pelanggan) supaya model tidak menilai dari negara saja.
3. Latih ulang secara berkala, karena pola pembatalan bergeser per musim dan per tahun.
4. Pakai ambang berbasis biaya, bukan 0,5, dan cek kalibrasi sebelum angka dipakai untuk menghitung overbooking.

### Dampak ke pendapatan
Nilai booking = harga per malam (ADR) × jumlah malam. Di data test, booking yang batal bernilai **€ 4,99 juta** (43% dari seluruh nilai booking).

| Model | Tertangkap, ambang 0,5 | Tertangkap, ambang hemat | Alarm palsu (ambang hemat) |
|---|---|---|---|
| XGBoost | € 2,91 jt (58%) | € 4,76 jt (96%), ambang 0,11 | 5.875 |
| FFNN | € 3,00 jt (60%) | € 4,69 jt (94%), ambang 0,13 | 5.620 |
| TabNet | € 2,94 jt (59%) | € 4,82 jt (97%), ambang 0,16 | 5.797 |
| Ensemble | € 2,93 jt (59%) | € 4,84 jt (97%), ambang 0,13 | 5.970 |

Booking batal yang tertangkap lebih awal masih bisa diselamatkan (minta deposit, kirim pengingat, overbooking terukur). Alarm palsu cukup ditangani dengan tindakan ringan. Di halaman Prediksi, setiap hasil juga menampilkan nilai booking dan pendapatan yang berisiko hilang (peluang × nilai).

## 5. Link Live Demo dan Aplikasi Web

### Live demo: **[stayguard-uap.streamlit.app](https://stayguard-uap.streamlit.app)**

Berjalan di Streamlit Community Cloud (Python 3.12). Aplikasi gratis bisa tertidur kalau lama tidak dibuka; klik tombol untuk membangunkannya dan tunggu beberapa menit.

### Cara memakai
1. Buka **Model**, pilih salah satu dari empat model.
2. Buka **Prediksi**, isi formulir atau klik **Isi contoh booking**, lalu klik **Hitung risiko**.
3. Baca peluang batal, alasannya (SHAP), dan saran tindakan. Ubah satu isian di grafik **Bagaimana kalau…** untuk melihat pengaruhnya.

![Halaman prediksi](reports/figures/web_prediksi.jpg)

![Halaman evaluasi](reports/figures/web_evaluasi.jpg)

### Halaman dan fitur

| Halaman | Isi |
|---|---|
| **Lobi (intro)** | Video meja resepsionis dengan coretan tangan; gedung hotel 3D bergaya sketsa dengan 168 jendela = 168 booking test asli, diwarnai menurut peluang batal FFNN dan bisa disaring per tingkat risiko; strip geser berisi 24 kartu kunci tamu; papan pengumuman berisi hasil evaluasi |
| **Pilih model** | XGBoost, FFNN, TabNet, dan Ensemble sebagai cakram 3D (seret, panah keyboard, tombol, Enter) dengan tabel spesifikasi dan metrik test |
| **Meja resepsionis (prediksi)** | Formulir booking, angka peluang batal dengan skala zona, saran tindakan, faktor SHAP, grafik what-if, contoh booking asli, demo otomatis |
| **Night audit (evaluasi)** | Ringkasan empat angka kunci, lalu empat bab: (1) siapa paling baik: tabel, ROC, PR; (2) di mana salahnya: confusion matrix, kelompok yang sering meleset, kesalahan paling yakin + SHAP; (3) bisa dipercaya: cek kebocoran, split waktu, kalibrasi, kurva training; (4) cara memakainya: ambang berbasis biaya, faktor paling berpengaruh |
| **Arsip data** | Sumber dataset, kolom yang dibuang dan alasannya, pembagian data |

<details>
<summary>Detail teknis web: API, animasi, dan aset</summary>

**API:** `GET /api/models`, `GET /api/form`, `GET /api/contoh`, `GET /api/fasad`, `GET /api/evaluation`, `POST /api/predict`, `POST /api/explain`, `POST /api/whatif`. Input yang tidak valid dibalas 422 beserta pesan per field.

Flask + HTML/CSS/JavaScript tanpa framework (3D memakai three.js r160 yang disertakan di `app/static/js/vendor/`). Tampilannya terinspirasi situs [Toko Kopi Tuku](https://www.tuku.coffee/en): warna khaki, krem, karat, jingga, dan limau, garis hitam tegas, judul tulisan tangan (Caveat Brush), dan teks mesin ketik (IBM Plex Mono). Kedua font berlisensi SIL OFL dan disimpan di `app/static/fonts/`.

Pindah halaman memakai view transition: isi lama bergeser ke kiri, isi baru masuk dari kanan, menu tetap di tempat; Esc kembali ke lobi. Semua animasi mati jika `prefers-reduced-motion` aktif, dan tampilan rapi di HP (diuji pada lebar 390 px).

Tiga halaman memakai video hotel sebagai panel (Lobi: bel resepsionis, Evaluasi: kamar hotel, Data: kota malam). Klip diambil dari [Mixkit](https://mixkit.co/free-stock-video/hotel/) (gratis di bawah Mixkit License), lalu dibuat berputar mulus dan dikecilkan ke 720p tanpa suara di `app/static/video/`. Jika pengguna menyalakan "kurangi gerakan", video berhenti.

</details>

## Struktur Repo

```
├── app/                 # Flask: app.py, templates/, static/ (css, fonts, js, js/vendor/three.min.js, video/)
├── streamlit_app.py     # versi Streamlit (live demo)
├── streamlit_component/ # halaman hasil ekspor untuk komponen Streamlit
├── stayguard/           # paket inti: fitur, preprocessing, model, SHAP, skema form, metrik, training, layanan API
├── models/              # artefak hasil Colab: bobot model, preprocess.json, metrics.json, evaluation.json
├── data/                # tempat hotel_bookings.csv (diunduh otomatis oleh notebook 01, tidak ikut di repo)
├── notebooks/           # 01 data & training (hasil run Colab T4, lengkap dengan output), 02 evaluasi & error analysis
├── reports/figures/     # grafik hasil
├── scripts/             # check_parity.py, build_streamlit_component.py
├── tests/               # pytest
├── Dockerfile           # opsional: menjalankan versi Flask dalam container
└── pyproject.toml, requirements.txt
```
