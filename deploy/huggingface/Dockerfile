# StayGuard di Hugging Face Spaces: kode dan model diambil dari repo GitHub saat build.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/* \
 && useradd -m -u 1000 user
WORKDIR /home/user/app
# Ubah nilai ini (mis. tanggal) untuk memaksa Space mengambil versi terbaru dari GitHub.
ARG VERSI=2026-12-21
ARG CABANG=main
RUN git clone --depth 1 -b ${CABANG} https://github.com/Asfaahmad/UAP-ML-Prediksi-Pembatalan-Hotel.git . \
 && pip install --upgrade pip && pip install -r requirements.txt \
 && chown -R user /home/user/app
USER user
EXPOSE 7860
CMD ["gunicorn", "--bind", "0.0.0.0:7860", "--workers", "1", "--threads", "4", "--timeout", "120", "app.app:app"]
