"""Run the AI Spotter's JavaScript rep-counter tests with Node, if it is installed."""
import shutil
import subprocess
from pathlib import Path

import pytest

TEST = Path(__file__).with_name("spotter_core.test.js")


@pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
def test_spotter_rep_counter():
    r = subprocess.run(["node", str(TEST)], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr or r.stdout
