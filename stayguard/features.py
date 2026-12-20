"""Pembersihan data, fitur turunan, dan split berbasis waktu.

Hanya informasi yang tersedia saat booking dibuat yang dipakai.
"""
import pandas as pd

TARGET = "is_canceled"

# Kolom yang isinya hasil akhir booking (bocor) atau baru diketahui setelah booking dibuat.
LEAK_COLUMNS = [
    "reservation_status",
    "reservation_status_date",
    "assigned_room_type",
    "booking_changes",
    "days_in_waiting_list",
]

MONTHS = {m: i for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July",
     "August", "September", "October", "November", "December"], start=1)}

MUSIM = {12: "Libur akhir tahun", 1: "Sepi", 2: "Sepi", 3: "Menjelang ramai",
         4: "Menjelang ramai", 5: "Menjelang ramai", 6: "Ramai", 7: "Puncak",
         8: "Puncak", 9: "Ramai", 10: "Menjelang sepi", 11: "Sepi"}

TRAIN_END = pd.Timestamp("2016-12-31")
VAL_START, VAL_END = pd.Timestamp("2017-01-01"), pd.Timestamp("2017-04-30")
TEST_START, TEST_END = pd.Timestamp("2017-05-01"), pd.Timestamp("2017-08-31")


def clean(df: pd.DataFrame) -> pd.DataFrame:
    out = df.drop(columns=[c for c in LEAK_COLUMNS if c in df.columns]).copy()
    out["children"] = out["children"].fillna(0)
    guests = out["adults"] + out["children"] + out["babies"]
    out = out[(guests > 0) & (out["adr"] >= 0) & (out["adr"] <= 5000)]
    return out.reset_index(drop=True)


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["bulan_kedatangan"] = out["arrival_date_month"].map(MONTHS).astype(int)
    awal_bulan = pd.to_datetime(dict(year=out["arrival_date_year"], month=out["bulan_kedatangan"], day=1))
    # hari dipotong ke akhir bulan (mis. 31 Juni -> 30 Juni); kombinasi seperti ini muncul saat SHAP
    # mengganti bulan sebuah booking dengan bulan dari data latar
    hari = out["arrival_date_day_of_month"].astype(int).clip(1, None)
    hari = hari.where(hari <= awal_bulan.dt.days_in_month, awal_bulan.dt.days_in_month)
    out["tanggal_kedatangan"] = awal_bulan + pd.to_timedelta(hari - 1, unit="D")
    out["musim"] = out["bulan_kedatangan"].map(MUSIM)
    out["total_malam"] = out["stays_in_weekend_nights"] + out["stays_in_week_nights"]
    out["total_tamu"] = out["adults"] + out["children"] + out["babies"]
    out["adr_per_tamu"] = out["adr"] / out["total_tamu"].clip(lower=1)
    out["ada_agen"] = out["agent"].notna().astype(int)
    out["ada_perusahaan"] = out["company"].notna().astype(int)
    out["is_portugal"] = (out["country"] == "PRT").astype(int)
    out["country"] = out["country"].fillna("Tidak diketahui")
    out["agent"] = out["agent"].fillna(0).astype(int).astype(str)
    return out


def split_by_time(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    t = df["tanggal_kedatangan"]
    train = df[t <= TRAIN_END]
    val = df[(t >= VAL_START) & (t <= VAL_END)]
    test = df[(t >= TEST_START) & (t <= TEST_END)]
    return train.reset_index(drop=True), val.reset_index(drop=True), test.reset_index(drop=True)
