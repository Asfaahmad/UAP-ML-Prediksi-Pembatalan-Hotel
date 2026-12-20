from pathlib import Path

import pandas as pd
import pytest

FIXTURE = Path(__file__).parent / "fixtures" / "sample.csv"


@pytest.fixture
def raw_df() -> pd.DataFrame:
    return pd.read_csv(FIXTURE)
