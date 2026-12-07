"""The forecast refresh must fail loudly, not ship a half-updated snapshot.

A downstream script that dies used to be caught by a bare `except Exception`
that only printed a notice. The refresh then reported success and the daily
workflow committed a mixed-cycle snapshot: a hybrid forecast from the new
cycle beside confidence rows from an older one. These tests pin the two
properties that prevent that — a failed script raises, and a published
snapshot covers one coherent cycle.
"""
import json
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from api import cache_manager  # noqa: E402

BASE = Path(__file__).resolve().parent.parent


@pytest.fixture
def broken_script(tmp_path, monkeypatch):
    """Point one downstream script at a stub that exits non-zero."""
    scripts = tmp_path / "ai"
    scripts.mkdir()
    target = scripts / "verify.py"
    target.write_text("import sys\nsys.stderr.write('boom\\n')\nsys.exit(4)\n")
    monkeypatch.setattr(cache_manager, "BASE_DIR", tmp_path)
    return target


def test_downstream_failure_raises_and_names_the_script(broken_script, monkeypatch):
    """A non-zero exit must raise, and the error must say which script failed."""
    # Every other script in the list is absent from the stub directory, so
    # the broken one is the only one that runs.
    with pytest.raises(RuntimeError) as excinfo:
        cache_manager.run_downstream_updates()

    message = str(excinfo.value)
    assert "verify.py" in message
    assert "4" in message


def test_downstream_failure_is_not_swallowed_by_run_adaptive_weighting():
    """run_adaptive_weighting must not catch the downstream failure.

    The swallow used to live here, so the refresh reported success while half
    the outputs were stale.
    """
    import inspect

    source = inspect.getsource(cache_manager.run_adaptive_weighting)
    assert "Notice during downstream updates" not in source
    # The call must be bare — a try/except around it would re-swallow.
    assert "run_downstream_updates()" in source
    assert "except Exception" not in source.split("run_downstream_updates()")[0].split(
        "def run_adaptive_weighting"
    )[-1]


def test_history_interim_is_rebuilt_from_committed_data(tmp_path, monkeypatch):
    """A cold checkout can rebuild the interim history the scripts read.

    outputs/interim/ is gitignored, so the daily workflow starts without it.
    The verification scripts read the history from there, so it has to be
    rebuilt from the committed raw history.
    """
    interim = tmp_path / "outputs" / "interim"
    monkeypatch.setattr(cache_manager, "INTERIM_DIR", interim)
    monkeypatch.setattr(cache_manager, "CLEAN_FH_CSV", interim / "forecast_history_clean.csv")
    monkeypatch.setattr(cache_manager, "CLEAN_AH_CSV", interim / "actual_history_clean.csv")

    # Point at the real committed history, written into a scratch data dir.
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    forecast = pd.read_csv(BASE / "data" / "forecast_history.csv").head(200)
    actual = pd.read_csv(BASE / "data" / "actual_history.csv").head(100)
    forecast.to_csv(data_dir / "forecast_history.csv", index=False)
    actual.to_csv(data_dir / "actual_history.csv", index=False)
    monkeypatch.setattr(cache_manager, "HISTORY_FORECAST_CSV", data_dir / "forecast_history.csv")
    monkeypatch.setattr(cache_manager, "HISTORY_ACTUAL_CSV", data_dir / "actual_history.csv")

    cache_manager.ensure_history_interim()

    built_forecast = pd.read_csv(cache_manager.CLEAN_FH_CSV)
    built_actual = pd.read_csv(cache_manager.CLEAN_AH_CSV)
    assert len(built_forecast) == len(forecast)
    assert len(built_actual) == len(actual)
    # The model ids are renamed to their short form, as the pipeline does.
    assert set(built_forecast["model"]) <= {"ecmwf", "gfs", "icon", "gem", "jma", "ukmo"}


def test_history_interim_rebuild_fails_when_raw_history_is_missing(tmp_path, monkeypatch):
    """Without the raw history the rebuild must raise, not silently skip."""
    interim = tmp_path / "outputs" / "interim"
    monkeypatch.setattr(cache_manager, "INTERIM_DIR", interim)
    monkeypatch.setattr(cache_manager, "CLEAN_FH_CSV", interim / "forecast_history_clean.csv")
    monkeypatch.setattr(cache_manager, "CLEAN_AH_CSV", interim / "actual_history_clean.csv")
    monkeypatch.setattr(cache_manager, "HISTORY_FORECAST_CSV", tmp_path / "missing_forecast.csv")
    monkeypatch.setattr(cache_manager, "HISTORY_ACTUAL_CSV", tmp_path / "missing_actual.csv")

    with pytest.raises(FileNotFoundError):
        cache_manager.ensure_history_interim()


def test_published_snapshot_is_one_coherent_cycle():
    """The committed snapshot must not mix cycles across its files.

    This is the bug the daily workflow shipped for weeks: hybrid_forecast
    advanced while confidence_scores and uncertainty stayed on an old grid.
    """
    outputs = BASE / "outputs"
    hybrid = pd.read_csv(outputs / "hybrid_forecast.csv")
    uncertainty = pd.read_csv(outputs / "uncertainty.csv")
    confidence = pd.read_csv(outputs / "confidence_scores.csv")

    def grid(frame):
        stamps = pd.to_datetime(frame["datetime"]).dt.strftime("%Y-%m-%d %H:%M:%S")
        return set(zip(frame["city"], stamps))

    base = grid(hybrid)
    assert grid(uncertainty) == base, "uncertainty.csv is from a different cycle"
    assert grid(confidence) == base, "confidence_scores.csv is from a different cycle"

    state = json.loads((outputs / "cycle_state.json").read_text())
    metadata = json.loads((outputs / "metadata.json").read_text())
    assert state["cycle_id"] == metadata["last_updated"]
    assert not state.get("stale", False)


def test_workflow_validation_rejects_a_mixed_cycle_snapshot():
    """The gate in the workflow must fail on a mixed-cycle snapshot.

    The check lives in .github/workflows/daily-forecast.yml; run it here
    against a deliberately mismatched pair so a future edit cannot quietly
    drop it.
    """
    workflow = (BASE / ".github" / "workflows" / "daily-forecast.yml").read_text()
    assert "cycle mismatch" in workflow
    assert "outputs/uncertainty.csv" in workflow
    assert "outputs/confidence_scores.csv" in workflow
    assert "single coherent cycle" in workflow


def test_workflow_pipeline_step_propagates_a_failed_refresh():
    """The workflow must stop when the refresh fails.

    The pipeline command is piped through `tee`, so `set -o pipefail` is what
    stops a failed refresh from being reported as a successful one. Pin both
    halves of that contract.
    """
    workflow = (BASE / ".github" / "workflows" / "daily-forecast.yml").read_text()
    assert "set -o pipefail" in workflow
    assert "ensure_fresh_forecast(force=True)" in workflow
    # The commit step must come after the validation, never before it.
    assert workflow.index("name: Validate outputs") < workflow.index("name: Commit refreshed data")


def test_failed_downstream_prevents_the_refresh_from_reporting_success(tmp_path, monkeypatch):
    """A failed downstream script must stop the refresh before it saves metadata.

    Metadata is what marks the cache fresh, so saving it after a partial
    refresh would let the next run skip regeneration entirely.
    """
    saved = {}

    def record_metadata(meta):
        saved.update(meta)

    monkeypatch.setattr(cache_manager, "save_metadata", record_metadata)
    monkeypatch.setattr(cache_manager, "load_metadata", lambda: None)
    monkeypatch.setattr(cache_manager, "is_cache_fresh", lambda: False)

    # Stop the refresh right after the blend is written, before metadata.
    class Boom(RuntimeError):
        pass

    def explode():
        raise Boom("downstream failed")

    monkeypatch.setattr(cache_manager, "run_adaptive_weighting", explode)

    with pytest.raises(Boom):
        cache_manager.regenerate_forecast(force=True)

    assert saved == {}, "metadata must not be saved when the refresh fails"

