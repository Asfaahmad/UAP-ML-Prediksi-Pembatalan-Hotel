"""Field form booking dan validasinya (pesan error berbahasa Indonesia)."""
import datetime as dt

import numpy as np
import pandas as pd

from .preprocess import OTHER, Preprocessor

MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
               "August", "September", "October", "November", "December"]


def _num(nama, label, mn, mx, default, step=1, grup="Inap"):
    return {"nama": nama, "label": label, "tipe": "angka", "min": mn, "max": mx,
            "default": default, "step": step, "grup": grup}


def _pilih(nama, label, pilihan, default, grup="Pemesanan"):
    return {"nama": nama, "label": label, "tipe": "pilihan", "pilihan": pilihan,
            "default": default, "grup": grup}


def form_fields(pre: Preprocessor) -> list[dict]:
    def cats(c):
        return [v for v in pre.categories[c] if v != OTHER]

    negara = cats("country") + ["Lainnya"]
    agen = ["0"] + [a for a in cats("agent") if a != "0"] + ["Lainnya"]
    return [
        _pilih("hotel", "Jenis hotel", cats("hotel"), "City Hotel", "Pemesanan"),
        {"nama": "tanggal_kedatangan", "label": "Tanggal kedatangan", "tipe": "tanggal",
         "default": "2017-07-14", "grup": "Pemesanan"},
        _num("lead_time", "Jarak pesan ke kedatangan (hari)", 0, 800, 90, grup="Pemesanan"),
        _num("stays_in_weekend_nights", "Malam akhir pekan", 0, 20, 1),
        _num("stays_in_week_nights", "Malam hari kerja", 0, 50, 2),
        _num("adults", "Dewasa", 0, 20, 2, grup="Tamu"),
        _num("children", "Anak", 0, 10, 0, grup="Tamu"),
        _num("babies", "Bayi", 0, 10, 0, grup="Tamu"),
        _pilih("country", "Negara asal tamu", negara, "PRT", "Tamu"),
        _pilih("customer_type", "Tipe pelanggan", cats("customer_type"), "Transient", "Tamu"),
        _num("is_repeated_guest", "Tamu langganan (0/1)", 0, 1, 0, grup="Riwayat"),
        _num("previous_cancellations", "Pembatalan sebelumnya", 0, 30, 0, grup="Riwayat"),
        _num("previous_bookings_not_canceled", "Booking sebelumnya yang tidak batal", 0, 80, 0, grup="Riwayat"),
        _pilih("market_segment", "Segmen pasar", cats("market_segment"), "Online TA"),
        _pilih("distribution_channel", "Saluran distribusi", cats("distribution_channel"), "TA/TO"),
        _pilih("agent", "Agen travel (0 = tanpa agen)", agen, "9"),
        _num("ada_perusahaan", "Dipesan perusahaan (0/1)", 0, 1, 0, grup="Pemesanan"),
        _pilih("deposit_type", "Jenis deposit", cats("deposit_type"), "No Deposit", "Pembayaran"),
        _num("adr", "Harga rata-rata per malam (ADR, €)", 0, 5000, 110, step=0.5, grup="Pembayaran"),
        _pilih("meal", "Paket makan", cats("meal"), "BB", "Inap"),
        _pilih("reserved_room_type", "Tipe kamar dipesan", cats("reserved_room_type"), "A", "Inap"),
        _num("required_car_parking_spaces", "Butuh tempat parkir", 0, 8, 0, grup="Inap"),
        _num("total_of_special_requests", "Jumlah permintaan khusus", 0, 5, 1, grup="Inap"),
    ]


def validate_booking(data: dict, fields: list[dict]) -> tuple[pd.DataFrame | None, dict[str, str]]:
    """Mengubah isian form menjadi satu baris booking mentah, atau mengembalikan error per field."""
    errors: dict[str, str] = {}
    values: dict = {}
    if not isinstance(data, dict):
        return None, {"booking": "Data booking harus berupa objek JSON"}
    for f in fields:
        n, v = f["nama"], data.get(f["nama"])
        if v is None or v == "":
            errors[n] = f"{f['label']} wajib diisi"
            continue
        if f["tipe"] == "angka":
            try:
                x = float(v)
            except (TypeError, ValueError):
                errors[n] = f"{f['label']} harus berupa angka"
                continue
            if not np.isfinite(x) or x < f["min"] or x > f["max"]:
                errors[n] = f"{f['label']} harus di antara {f['min']} dan {f['max']}"
                continue
            values[n] = x
        elif f["tipe"] == "tanggal":
            try:
                values[n] = dt.date.fromisoformat(str(v))
            except ValueError:
                errors[n] = f"{f['label']} harus berformat TTTT-BB-HH"
        else:
            values[n] = str(v)
    if not errors:
        if values["adults"] + values["children"] + values["babies"] <= 0:
            errors["adults"] = "Minimal ada satu tamu"
        if values["stays_in_weekend_nights"] + values["stays_in_week_nights"] <= 0:
            errors["stays_in_week_nights"] = "Lama menginap minimal satu malam"
    if errors:
        return None, errors

    d = values.pop("tanggal_kedatangan")
    ada_perusahaan = values.pop("ada_perusahaan")
    agent = values.pop("agent")
    row = {**values,
           "arrival_date_year": d.year, "arrival_date_month": MONTH_NAMES[d.month - 1],
           "arrival_date_week_number": d.isocalendar()[1], "arrival_date_day_of_month": d.day,
           "agent": np.nan if agent == "0" else (-1.0 if agent == "Lainnya" else float(agent)),
           "company": 1.0 if ada_perusahaan >= 1 else np.nan}
    for c in ("lead_time", "stays_in_weekend_nights", "stays_in_week_nights", "adults", "babies",
              "is_repeated_guest", "previous_cancellations", "previous_bookings_not_canceled",
              "required_car_parking_spaces", "total_of_special_requests"):
        row[c] = int(row[c])
    return pd.DataFrame([row]), {}


def raw_to_form(r: dict) -> dict:
    """Booking mentah (baris dataset) -> isian form, kebalikan dari validate_booking."""
    def isnan(v):
        return v is None or (isinstance(v, float) and np.isnan(v))

    bulan = MONTH_NAMES.index(r["arrival_date_month"]) + 1
    tgl = dt.date(int(r["arrival_date_year"]), bulan, 1)
    hari = min(int(r["arrival_date_day_of_month"]),
               (dt.date(tgl.year + (bulan == 12), bulan % 12 + 1, 1) - dt.timedelta(days=1)).day)
    keep = ["hotel", "lead_time", "stays_in_weekend_nights", "stays_in_week_nights", "adults", "children",
            "babies", "meal", "market_segment", "distribution_channel", "is_repeated_guest",
            "previous_cancellations", "previous_bookings_not_canceled", "reserved_room_type",
            "deposit_type", "customer_type", "adr", "required_car_parking_spaces", "total_of_special_requests"]
    form = {k: (0 if isnan(r.get(k)) else r[k]) for k in keep}
    for k, v in form.items():
        if isinstance(v, (np.integer, np.floating)):
            form[k] = v.item()
    form["tanggal_kedatangan"] = tgl.replace(day=hari).isoformat()
    form["country"] = "Lainnya" if isnan(r.get("country")) else str(r["country"])
    form["agent"] = "0" if isnan(r.get("agent")) else str(int(r["agent"]))
    form["ada_perusahaan"] = 0 if isnan(r.get("company")) else 1
    return form
