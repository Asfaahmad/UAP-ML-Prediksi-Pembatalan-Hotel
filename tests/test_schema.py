import math

import pandas as pd

from stayguard.preprocess import Preprocessor
from stayguard.schema import form_fields, raw_to_form, validate_booking
from stayguard.features import add_features, clean
from tests.conftest import FIXTURE


def test_raw_to_form_roundtrip():
    raw = clean(pd.read_csv(FIXTURE))
    fields = form_fields(Preprocessor().fit(add_features(raw)))
    for i in range(20):
        r = raw.iloc[i]
        form = raw_to_form(r.to_dict())
        row, err = validate_booking(form, fields)
        assert not err, err
        assert row["arrival_date_month"].iloc[0] == r["arrival_date_month"]
        assert row["lead_time"].iloc[0] == r["lead_time"]
        same_agent = (math.isnan(r["agent"]) and math.isnan(row["agent"].iloc[0])) or row["agent"].iloc[0] == r["agent"]
        assert same_agent or row["agent"].iloc[0] == -1.0
