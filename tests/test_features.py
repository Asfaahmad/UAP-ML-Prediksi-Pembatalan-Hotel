import pandas as pd

from stayguard.features import LEAK_COLUMNS, TARGET, add_features, clean, split_by_time


def test_clean_drops_leak_columns(raw_df):
    out = clean(raw_df)
    assert not set(LEAK_COLUMNS) & set(out.columns)
    assert TARGET in out.columns


def test_clean_drops_zero_guest_rows(raw_df):
    out = clean(raw_df)
    guests = out["adults"] + out["children"] + out["babies"]
    assert (guests > 0).all()
    assert out["children"].isna().sum() == 0


def test_add_features_month_range(raw_df):
    row = clean(raw_df).iloc[[0]].copy()
    row["arrival_date_year"] = 2027
    row["arrival_date_month"] = "March"
    row["arrival_date_day_of_month"] = 10
    out = add_features(pd.concat([clean(raw_df), row]))
    assert out["bulan_kedatangan"].between(1, 12).all()
    assert out["bulan_kedatangan"].iloc[-1] == 3
    assert out["tanggal_kedatangan"].iloc[-1] == pd.Timestamp("2027-03-10")


def test_add_features_derived_values(raw_df):
    out = add_features(clean(raw_df))
    r = out.iloc[0]
    assert r["total_malam"] == r["stays_in_weekend_nights"] + r["stays_in_week_nights"]
    assert r["total_tamu"] == r["adults"] + r["children"] + r["babies"]
    assert set(out["ada_agen"].unique()) <= {0, 1}


def test_split_by_time_no_overlap(raw_df):
    tr, va, te = split_by_time(add_features(clean(raw_df)))
    t = "tanggal_kedatangan"
    assert tr[t].max() < va[t].min()
    assert va[t].max() < te[t].min()
    assert tr[t].max() <= pd.Timestamp("2016-12-31")
    assert te[t].min() >= pd.Timestamp("2017-05-01")


def test_split_sizes_nonzero(raw_df):
    parts = split_by_time(add_features(clean(raw_df)))
    assert all(len(p) > 0 for p in parts)


def test_add_features_invalid_day_clipped_to_month_end(raw_df):
    row = clean(raw_df).iloc[[0]].copy()
    row["arrival_date_year"] = 2017
    row["arrival_date_month"] = "June"
    row["arrival_date_day_of_month"] = 31
    out = add_features(row)
    assert out["tanggal_kedatangan"].iloc[0] == pd.Timestamp("2017-06-30")
    assert out["bulan_kedatangan"].iloc[0] == 6
