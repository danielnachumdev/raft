"""Parse optional ``spec.clientMaxBodySize`` (nginx size for gate + router)."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Optional

# nginx size: digits + optional k/m/g (case-insensitive). No spaces.
_NGINX_SIZE = re.compile(r"^[1-9]\d*[kKmMgG]?$")


class AppClientMaxBodyFields:
    """Optional per-app ``client_max_body_size`` for gate TLS and router Host."""

    @classmethod
    def parse(cls, spec: dict[str, Any], path: Path) -> dict[str, Optional[str]]:
        camel = "clientMaxBodySize"
        snake = "client_max_body_size"
        if camel not in spec and snake not in spec:
            return {"client_max_body_size": None}
        value = spec.get(camel, spec.get(snake))
        if not isinstance(value, str) or not value.strip():
            raise ValueError(
                f"{path}: spec.{camel} must be a non-empty nginx size "
                f"(e.g. '5m', '1024k'), got {value!r}"
            )
        size = value.strip()
        if not _NGINX_SIZE.fullmatch(size):
            raise ValueError(
                f"{path}: spec.{camel} must look like an nginx size "
                f"(e.g. '5m', '1m', '512k'), got {size!r}"
            )
        return {"client_max_body_size": size}
