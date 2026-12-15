"""App manifest types (AppSpec / VolumeSpec) and path constants.

Prefer ``AppDocument`` / ``AppRegistry`` for parse and registry I/O.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from .depends import DependsOnSpec
from .deployment_spec import DeploymentSpec
from .ports import PortSpec
from .readiness_spec import ReadinessSpec
from .scaling_spec import ScalingSpec

CONTRACT_API_VERSION = "raft/v1"
CONTRACT_KIND = "App"
CONTRACT_REL_PATH = Path(".raft") / "app.yaml"
REGISTRY_DIR = Path("services")
TLS_MODES = frozenset({"off", "origin", "acme"})


@dataclass(frozen=True)
class VolumeSpec:
    host_path: str
    container_path: str
    read_only: bool = False
    name: Optional[str] = None


@dataclass(frozen=True)
class AppSpec:
    ports: tuple[PortSpec, ...]
    tls: str = "off"
    readiness: ReadinessSpec = ReadinessSpec()
    extra_hosts: tuple[str, ...] = ()
    build_context: Optional[str] = None
    dockerfile: Optional[str] = None
    cpus_limit: str = "0.50"
    memory_limit: str = "128M"
    cpus_reservation: str = "0.10"
    memory_reservation: str = "32M"
    metadata_name: Optional[str] = None
    group: Optional[str] = None
    depends_on: tuple[DependsOnSpec, ...] = ()
    env_file: Optional[str] = None
    env: tuple[tuple[str, str], ...] = ()
    volumes: tuple[VolumeSpec, ...] = ()
    scaling: Optional[ScalingSpec] = None
    deployment: DeploymentSpec = DeploymentSpec()
    unavailable_page: Optional[str] = None
    forbidden_page: Optional[str] = None
    maintenance_page: Optional[str] = None
    # Optional nginx size for gate TLS + router Host ``client_max_body_size``
    # (e.g. "5m"). Omitted → nginx default (1m) on that app's edge only.
    client_max_body_size: Optional[str] = None

    def depend_names(self) -> tuple[str, ...]:
        """Compose / wake / heal order — names only (ignore ``scaleWithParent``)."""
        return tuple(dep.name for dep in self.depends_on)

    def server_names(self, public_host: str) -> tuple[str, ...]:
        """Hostnames for nginx routing: ``publicHost`` plus ``extraHosts`` only."""
        names: list[str] = [public_host]
        names.extend(h.strip() for h in self.extra_hosts if h.strip())
        return self._unique_names(names)

    @staticmethod
    def _unique_names(names: list[str]) -> tuple[str, ...]:
        seen: set[str] = set()
        out: list[str] = []
        for name in names:
            if name not in seen:
                seen.add(name)
                out.append(name)
        return tuple(out)

    def http_ports(self) -> tuple[PortSpec, ...]:
        return tuple(p for p in self.ports if p.expose == "http")

    def stream_ports(self) -> tuple[PortSpec, ...]:
        return tuple(p for p in self.ports if p.expose == "stream")

    def host_ports(self) -> tuple[PortSpec, ...]:
        return tuple(p for p in self.ports if p.expose == "host")

    def none_ports(self) -> tuple[PortSpec, ...]:
        return tuple(p for p in self.ports if p.expose == "none")
