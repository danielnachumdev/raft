"""Unit coverage for ``AppClientMaxBodyFields``."""

from pathlib import Path

import pytest

from raft.core.core.models.client_max_body_fields import AppClientMaxBodyFields


class TestAppClientMaxBodyFields:
    def test_omit_defaults_none(self, tmp_path: Path) -> None:
        assert AppClientMaxBodyFields.parse({}, tmp_path) == {
            "client_max_body_size": None
        }

    def test_camel_and_snake(self, tmp_path: Path) -> None:
        assert AppClientMaxBodyFields.parse(
            {"clientMaxBodySize": "5m"}, tmp_path
        ) == {"client_max_body_size": "5m"}
        assert AppClientMaxBodyFields.parse(
            {"client_max_body_size": "512k"}, tmp_path
        ) == {"client_max_body_size": "512k"}

    def test_rejects_empty_and_bad_shape(self, tmp_path: Path) -> None:
        with pytest.raises(ValueError, match="non-empty nginx size"):
            AppClientMaxBodyFields.parse({"clientMaxBodySize": "  "}, tmp_path)
        with pytest.raises(ValueError, match="non-empty nginx size"):
            AppClientMaxBodyFields.parse({"clientMaxBodySize": 5}, tmp_path)
        with pytest.raises(ValueError, match="nginx size"):
            AppClientMaxBodyFields.parse({"clientMaxBodySize": "5 mb"}, tmp_path)
        with pytest.raises(ValueError, match="nginx size"):
            AppClientMaxBodyFields.parse({"clientMaxBodySize": "0m"}, tmp_path)
