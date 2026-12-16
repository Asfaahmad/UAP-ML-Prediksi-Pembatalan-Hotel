# StayGuard — Prediksi Risiko Pembatalan Reservasi Hotel

> **Prediksi Risiko Pembatalan Reservasi Hotel untuk Mengurangi Kerugian Pendapatan Menggunakan Feedforward Neural Network dan TabNet Berbasis Web dengan Penjelasan SHAP**

Ujian Akhir Praktikum (UAP) Machine Learning — Laboratorium Informatika, Universitas Muhammadiyah Malang

| | |
|---|---|
| Nama | Asfa Ahmad |
| NIM | 202310370311203 |
| Tema | Travel |
| Jenis Data | Tabular |

---

## 1. Deskripsi Proyek

### Latar Belakang
Pembatalan reservasi membuat kamar hotel kosong di saat-saat terakhir dan pendapatan hilang. Hotel jarang tahu lebih awal booking mana yang berisiko batal, sehingga tidak bisa mengambil tindakan pencegahan seperti meminta deposit, mengirim pengingat, atau menerapkan overbooking yang terukur.

### Tujuan
1. Membangun model deep learning yang memprediksi peluang sebuah booking dibatalkan.
2. Membandingkan dua model deep learning: **Feedforward Neural Network (FFNN)** dan **TabNet**, dengan XGBoost sebagai baseline.
3. Menerapkan **error analysis** untuk mengetahui di mana dan mengapa model salah.
4. Menjelaskan setiap prediksi dengan **SHAP** dan menyajikannya dalam aplikasi web.

## 2. Langkah Instalasi

```bash
git clone https://github.com/Asfaahmad/UAP-ML-Prediksi-Pembatalan-Hotel.git
cd UAP-ML-Prediksi-Pembatalan-Hotel
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Unduh dataset (lihat [`data/README.md`](data/README.md)), lalu jalankan web:

```bash
cd app
python app.py
```

Buka `http://localhost:5000`.

## 3. Deskripsi Model
_Akan diisi setelah eksperimen._

- **FFNN**: —
- **TabNet**: —
- **Baseline XGBoost**: —

## 4. Hasil dan Analisis
_Akan diisi setelah eksperimen: tabel metrik, confusion matrix, kurva ROC, dan error analysis._

## 5. Link Live Demo
_Akan diisi setelah deploy._

---

## Struktur Repo

```
├── app/              # Aplikasi web (Flask + HTML/CSS/JS)
├── data/             # Petunjuk unduh dataset
├── models/           # Model dan preprocessing tersimpan
├── notebooks/        # Notebook eksperimen
├── reports/figures/  # Grafik hasil evaluasi
└── requirements.txt
```

## Sumber Dataset
Antonio, N., de Almeida, A., & Nunes, L. (2019). Hotel booking demand datasets. *Data in Brief*, 22, 41–49. Diunduh dari [Kaggle](https://www.kaggle.com/datasets/jessemostipak/hotel-booking-demand).
