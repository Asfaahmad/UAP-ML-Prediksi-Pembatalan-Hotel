import numpy as np
import pytest

from stayguard.features import add_features, clean, split_by_time
from stayguard.preprocess import CAT_COLS, NUM_COLS, Preprocessor


@pytest.fixture
def parts(raw_df):
    return split_by_time(add_features(clean(raw_df)))


def test_roundtrip_json_identical(parts, tmp_path):
    train, _, test = parts
    pre = Preprocessor().fit(train)
    path = tmp_path / "preprocess.json"
    pre.save(path)
    loaded = Preprocessor.load(path)
    np.testing.assert_array_equal(pre.transform_cat(test), loaded.transform_cat(test))
    np.testing.assert_array_equal(pre.transform_num(test), loaded.transform_num(test))
    np.testing.assert_array_equal(pre.transform_onehot(test), loaded.transform_onehot(test))
    assert pre.cat_dims == loaded.cat_dims


def test_unknown_country_maps_to_zero(parts):
    train, _, test = parts
    pre = Preprocessor().fit(train)
    row = test.iloc[[0]].copy()
    row["country"] = "ZZZ"
    assert pre.transform_cat(row)[0, CAT_COLS.index("country")] == 0


def test_num_standardized(parts):
    train, _, _ = parts
    x = Preprocessor().fit(train).transform_num(train)
    assert x.dtype == np.float32
    assert np.allclose(x.mean(axis=0), 0, atol=1e-3)
    std = x.std(axis=0)
    assert np.allclose(std[std > 0], 1, atol=1e-3)


def test_no_nan_output(parts):
    train, val, _ = parts
    pre = Preprocessor().fit(train)
    for arr in (pre.transform_cat(val), pre.transform_num(val), pre.transform_onehot(val)):
        assert not np.isnan(arr.astype(float)).any()


def test_shapes(parts):
    train, _, _ = parts
    pre = Preprocessor().fit(train)
    assert pre.transform_cat(train).shape == (len(train), len(CAT_COLS))
    assert pre.transform_num(train).shape == (len(train), len(NUM_COLS))
    assert len(pre.cat_dims) == len(CAT_COLS)
    assert pre.transform_cat(train).dtype == np.int64
