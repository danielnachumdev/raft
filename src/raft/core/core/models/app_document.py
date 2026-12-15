"""Parse and load Kubernetes-shaped App manifest documents."""

from pathlib import Path
from typing import Any, Optional

import yaml

from raft.core.core.errors.cta import OperatorError
from .app import App
from .app_mount_fields import AppMountFields
from .app_spec_fields import (
    AppBuildFields,
    AppGroupFields,
    AppResourceFields,
    AppSourceFields,
    AppSpecKnownKeys,
    AppTlsFields,
)
from .client_max_body_fields import AppClientMaxBodyFields
from .depends_fields import DependsOnFields
from .deployment_spec_parser import DeploymentSpecParser
from .edge_page_fields import AppEdgePageFields
from .manifest import (
    CONTRACT_API_VERSION,
    CONTRACT_KIND,
    CONTRACT_REL_PATH,
    AppSpec,
)
from .port_list_parser import PortListParser
from .ports import PortSpec
from .readiness_parser import ReadinessParser
from .scaling_spec_parser import ScalingSpecParser

_KNOWN_METADATA_KEYS = frozenset({"name"})


class AppDocument:
    """Parse YAML App documents into ``App`` + ``AppSpec``."""

    @staticmethod
    def contract_path(checkout: Path) -> Path:
        return checkout / CONTRACT_REL_PATH

    @classmethod
    def parse(
        cls,
        data: dict[str, Any],
        *,
        path: Path,
        expect_name: Optional[str] = None,
    ) -> tuple[App, AppSpec]:
        cls._require_api_kind(data, path)
        name = cls._metadata_name(data, path, expect_name=expect_name)
        spec = cls._spec_mapping(data, path)
        AppSpecKnownKeys.reject_unknown(spec, path)
        ports = PortListParser().parse(spec, path)
        public_host = cls._require_public_host(spec, ports, path)
        return cls._assemble(name, public_host, spec, ports, path)

    @classmethod
    def load(
        cls,
        path: Path,
        *,
        expect_name: Optional[str] = None,
    ) -> tuple[App, AppSpec]:
        if not path.is_file():
            raise OperatorError(
                f"missing applied App manifest: {path}\n"
                f"Fix: re-apply the app (`raft apply …`) or restore the file under "
                f"~/.raft/services/*/"
            )
        return cls.parse(cls._load_yaml_mapping(path), path=path, expect_name=expect_name)

    @classmethod
    def load_contract(
        cls,
        checkout: Path,
        *,
        expect_name: Optional[str] = None,
    ) -> AppSpec:
        path = cls.contract_path(checkout)
        if not path.is_file():
            raise FileNotFoundError(
                f"missing App manifest: {path} "
                f"(add {CONTRACT_REL_PATH.as_posix()} to the service repo)"
            )
        _, app_spec = cls.load(path, expect_name=expect_name)
        return app_spec

    @staticmethod
    def _require_api_kind(data: dict[str, Any], path: Path) -> None:
        api = str(data.get("apiVersion", "")).strip()
        kind = str(data.get("kind", "")).strip()
        if api != CONTRACT_API_VERSION:
            raise ValueError(f"{path}: apiVersion must be {CONTRACT_API_VERSION!r}, got {api!r}")
        if kind != CONTRACT_KIND:
            raise ValueError(f"{path}: kind must be {CONTRACT_KIND!r}, got {kind!r}")

    @staticmethod
    def _metadata_name(
        data: dict[str, Any],
        path: Path,
        *,
        expect_name: Optional[str],
    ) -> str:
        metadata = data.get("metadata") or {}
        if not isinstance(metadata, dict):
            raise ValueError(f"{path}: metadata must be an object")
        AppDocument._reject_unknown_metadata(metadata, path)
        meta_name = metadata.get("name")
        name = str(meta_name).strip() if meta_name is not None else ""
        if not name:
            raise ValueError(f"{path}: metadata.name is required")
        if expect_name and name != expect_name:
            raise ValueError(
                f"{path}: metadata.name {name!r} does not match expected {expect_name!r}"
            )
        return name

    @staticmethod
    def _reject_unknown_metadata(metadata: dict[str, Any], path: Path) -> None:
        unknown = sorted(set(metadata) - _KNOWN_METADATA_KEYS)
        if not unknown:
            return
        keys = ", ".join(unknown)
        raise OperatorError(
            f"{path}: unsupported metadata field(s): {keys}\n"
            f"Fix: only metadata.name is supported — remove unknown keys"
        )

    @staticmethod
    def _spec_mapping(data: dict[str, Any], path: Path) -> dict[str, Any]:
        spec = data.get("spec")
        if spec is None:
            return {}
        if not isinstance(spec, dict):
            raise ValueError(f"{path}: spec must be an object")
        return spec

    @staticmethod
    def _require_public_host(
        spec: dict[str, Any],
        ports: tuple[PortSpec, ...],
        path: Path,
    ) -> str:
        public_host = str(spec.get("publicHost", spec.get("public_host", ""))).strip()
        if any(p.expose == "http" for p in ports) and not public_host:
            raise ValueError(
                f"{path}: spec.publicHost is required when any port uses expose=http"
            )
        return public_host

    @classmethod
    def _assemble(
        cls,
        name: str,
        public_host: str,
        spec: dict[str, Any],
        ports: tuple[PortSpec, ...],
        path: Path,
    ) -> tuple[App, AppSpec]:
        source, repo, image, ref, rel_path = AppSourceFields.parse(spec, path, name=name)
        group = AppGroupFields.parse_group(spec, path)
        app = App(
            name=name,
            public_host=public_host,
            source=source,
            path=rel_path,
            repo=repo,
            image=image,
            ref=ref,
            group=group,
        )
        return app, cls._app_spec(name, public_host, spec, ports, path, group=group)

    @staticmethod
    def _app_spec(
        name: str,
        public_host: str,
        spec: dict[str, Any],
        ports: tuple[PortSpec, ...],
        path: Path,
        *,
        group: Optional[str],
    ) -> AppSpec:
        return AppSpec(
            **AppDocument._core_spec_kwargs(name, public_host, spec, ports, path, group),
            **AppDocument._resource_kwargs(spec, path),
            **AppDocument._mount_kwargs(spec, path),
        )

    @staticmethod
    def _core_spec_kwargs(
        name: str,
        public_host: str,
        spec: dict[str, Any],
        ports: tuple[PortSpec, ...],
        path: Path,
        group: Optional[str],
    ) -> dict[str, Any]:
        context, dockerfile = AppBuildFields.parse(spec, path)
        return {
            "ports": ports,
            "tls": AppTlsFields.parse(spec, path, public_host=public_host, ports=ports),
            "readiness": ReadinessParser().parse(spec, ports, path),
            "extra_hosts": AppGroupFields.extra_hosts(spec, path),
            "build_context": context,
            "dockerfile": dockerfile,
            "metadata_name": name,
            "group": group,
            "scaling": ScalingSpecParser.parse(spec, ports, path),
            "deployment": DeploymentSpecParser.parse(spec, path),
            **AppEdgePageFields.parse(spec, path, public_host=public_host),
            **AppClientMaxBodyFields.parse(spec, path),
        }

    @staticmethod
    def _resource_kwargs(spec: dict[str, Any], path: Path) -> dict[str, Any]:
        cpus_l, mem_l, cpus_r, mem_r = AppResourceFields.parse(spec, path)
        return {
            "cpus_limit": cpus_l,
            "memory_limit": mem_l,
            "cpus_reservation": cpus_r,
            "memory_reservation": mem_r,
        }

    @staticmethod
    def _mount_kwargs(spec: dict[str, Any], path: Path) -> dict[str, Any]:
        return {
            "depends_on": DependsOnFields.parse(
                spec.get("dependsOn", spec.get("depends_on")),
                path=path,
            ),
            "env_file": AppMountFields.parse_env_file(spec, path),
            "env": AppMountFields.parse_env(spec, path),
            "volumes": AppMountFields.parse_volumes(spec, path),
        }

    @staticmethod
    def _load_yaml_mapping(path: Path) -> dict[str, Any]:
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
        except OSError as exc:
            raise OperatorError(
                f"cannot read App manifest: {path}\n"
                f"Fix: check permissions and UTF-8 encoding — ls -l {path}"
            ) from exc
        except yaml.YAMLError as exc:
            raise OperatorError(
                f"{path}: invalid YAML: {exc}\n" f"Fix: repair the App manifest YAML"
            ) from exc
        if not isinstance(data, dict):
            raise ValueError(f"{path}: document must be a mapping")
        return data
