"""Resolve or generate VAPID keys under ``host/secrets/push/``.``"""

import base64
import json
import logging
import os
from pathlib import Path
from typing import Optional, Tuple

from raft.core.core.config.paths.constants import HOST_SECRETS_DIR

logger = logging.getLogger(__name__)

ENV_PUBLIC = "RAFT_VAPID_PUBLIC_KEY"
ENV_PRIVATE = "RAFT_VAPID_PRIVATE_KEY"
ENV_SUBJECT = "RAFT_VAPID_SUBJECT"
DEFAULT_SUBJECT = "mailto:ops@example.com"
VAPID_FILENAME = "vapid.json"


class VapidKeyStore:
    """Env pair wins; otherwise load or create ``host/secrets/push/vapid.json``."""

    def __init__(self, home: Path, *, path: Optional[Path] = None) -> None:
        self._home = home
        self._path_override = path
        self._cached: Optional[Tuple[str, str]] = None

    def public_key(self) -> str:
        return self._pair()[0]

    def private_key(self) -> str:
        return self._pair()[1]

    def subject(self) -> str:
        raw = os.environ.get(ENV_SUBJECT, "").strip()
        return raw or DEFAULT_SUBJECT

    def _pair(self) -> Tuple[str, str]:
        if self._cached is not None:
            return self._cached
        self._cached = self._resolve()
        return self._cached

    def _resolve(self) -> Tuple[str, str]:
        public = os.environ.get(ENV_PUBLIC, "").strip()
        private = os.environ.get(ENV_PRIVATE, "").strip()
        if public and private:
            return public, private
        if public or private:
            raise RuntimeError(
                f"Both {ENV_PUBLIC} and {ENV_PRIVATE} must be set together"
            )
        return self._load_or_create()

    def _load_or_create(self) -> Tuple[str, str]:
        path = self._path
        if path.is_file():
            loaded = self._from_file(path)
            if loaded is not None:
                return loaded
        public, private = self._generate()
        self._write(path, public, private)
        logger.warning(
            "Generated local VAPID keys at %s — set %s / %s for durable hosts",
            path,
            ENV_PUBLIC,
            ENV_PRIVATE,
        )
        return public, private

    @property
    def _path(self) -> Path:
        if self._path_override is not None:
            return self._path_override
        return self._home / HOST_SECRETS_DIR / "push" / VAPID_FILENAME

    @staticmethod
    def _from_file(path: Path) -> Optional[Tuple[str, str]]:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        public = str(data.get("public_key", "")).strip()
        private = str(data.get("private_key", "")).strip()
        if public and private:
            return public, private
        return None

    @staticmethod
    def _write(path: Path, public: str, private: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(
                {"public_key": public, "private_key": private},
                indent=2,
                sort_keys=True,
            )
            + "\n",
            encoding="utf-8",
        )
        os.chmod(path, 0o600)

    @staticmethod
    def _generate() -> Tuple[str, str]:
        # cryptography / py_vapid are heavy; import only when minting keys.
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from py_vapid import Vapid

        vapid = Vapid()
        vapid.generate_keys()
        private = vapid.private_key
        assert isinstance(private, ec.EllipticCurvePrivateKey)
        raw_private = private.private_numbers().private_value.to_bytes(32, "big")
        raw_public = private.public_key().public_bytes(
            serialization.Encoding.X962,
            serialization.PublicFormat.UncompressedPoint,
        )
        return (
            base64.urlsafe_b64encode(raw_public).rstrip(b"=").decode("ascii"),
            base64.urlsafe_b64encode(raw_private).rstrip(b"=").decode("ascii"),
        )
