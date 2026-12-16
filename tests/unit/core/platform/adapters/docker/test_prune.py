"""DockerPrune + reclaim parsing (no live Engine calls)."""

from __future__ import annotations

from unittest.mock import MagicMock

import pytest

from raft.core.platform.adapters.docker.prune import DockerPrune, DockerPruneReclaim
from raft.core.platform.adapters.docker.prune_df import (
    DockerDiskUsage,
    DockerSystemDf,
)
from raft.core.core.errors.cta import OperatorError

_DF_SAMPLE = """\
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          42        8         12.5GB    8.1GB (64%)
Containers      8         8         120.5MB   0B (0%)
Local Volumes   15        12        3.2GB     400MB (12%)
Build Cache     86        0         2.4GB     2.4GB (100%)
"""


class TestDockerSystemDf:
    def test_parses_images_and_build_cache(self) -> None:
        usage = DockerSystemDf.parse(_DF_SAMPLE)
        assert usage.images_size_bytes == 12_500_000_000
        assert usage.images_reclaimable_bytes == 8_100_000_000
        assert usage.builder_size_bytes == 2_400_000_000
        assert usage.builder_reclaimable_bytes == 2_400_000_000
        assert usage.purge_reclaimable_bytes == 10_500_000_000

    def test_empty_or_header_only_is_zeros(self) -> None:
        assert DockerSystemDf.parse("") == DockerDiskUsage()
        assert DockerSystemDf.parse("TYPE TOTAL ACTIVE SIZE RECLAIMABLE\n") == (
            DockerDiskUsage()
        )


class TestDockerPruneReclaim:
    def test_parses_mib_and_gib(self) -> None:
        text = "Deleted Images:\nuntagged: x\n\nTotal reclaimed space: 1.5MiB\n"
        assert DockerPruneReclaim.parse(text) == int(1.5 * 1024**2)
        assert DockerPruneReclaim.parse("Total reclaimed space: 2GB") == 2_000_000_000

    def test_missing_or_bad_line_is_zero(self) -> None:
        assert DockerPruneReclaim.parse("") == 0
        assert DockerPruneReclaim.parse("Deleted Images:\n") == 0
        assert DockerPruneReclaim.parse("Total reclaimed space: nope") == 0


class TestDockerPrune:
    def test_unused_images_returns_reclaimed(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(
            returncode=0,
            stdout="Total reclaimed space: 64MiB\n",
            stderr="",
        )
        assert DockerPrune(shell).unused_images() == 64 * 1024**2
        shell.docker.assert_called_once()
        assert shell.docker.call_args.args[0:3] == ("image", "prune", "-af")

    def test_unused_images_raises_operator_error(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(
            returncode=1,
            stdout="",
            stderr="Cannot connect to the Docker daemon",
        )
        with pytest.raises(OperatorError):
            DockerPrune(shell).unused_images()

    def test_build_cache_best_effort_on_failure(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(returncode=1, stdout="", stderr="no")
        assert DockerPrune(shell).build_cache() == 0

    def test_build_cache_parses_reclaim(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(
            returncode=0,
            stdout="Total reclaimed space: 10MiB\n",
            stderr="",
        )
        assert DockerPrune(shell).build_cache() == 10 * 1024**2

    def test_disk_usage_parses_system_df(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(
            returncode=0, stdout=_DF_SAMPLE, stderr=""
        )
        usage = DockerPrune(shell).disk_usage()
        assert usage.images_reclaimable_bytes == 8_100_000_000
        shell.docker.assert_called_once_with(
            "system", "df", capture=True, check=False
        )

    def test_disk_usage_failure_is_zeros(self) -> None:
        shell = MagicMock()
        shell.docker.return_value = MagicMock(returncode=1, stdout="", stderr="no")
        assert DockerPrune(shell).disk_usage() == DockerDiskUsage()
