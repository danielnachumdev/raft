"""Build id of the SPA bundle this process serves (Vite ``build.json``)."""

import json
import re
from pathlib import Path
from typing import Optional

from .paths import ServePaths

_SAFE_ID = re.compile(r"^[0-9A-Za-z._-]{1,64}$")


class ServeBuildId:
    """Read ``build.json`` beside ``index.html``; re-read only when it changes.

    ``None`` when the SPA is not baked (editable install without
    ``npm run build``) or the file is unreadable, so no header is sent.
    """

    def __init__(self, path: Optional[Path] = None) -> None:
        self._path = path or ServePaths.spa_build_file()
        self._cached: Optional[tuple[int, Optional[str]]] = None

    def current(self) -> Optional[str]:
        try:
            mtime = self._path.stat().st_mtime_ns
        except OSError:
            return None
        if self._cached is None or self._cached[0] != mtime:
            self._cached = (mtime, self._read())
        return self._cached[1]

    def _read(self) -> Optional[str]:
        try:
            doc = json.loads(self._path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        value = doc.get("buildId") if isinstance(doc, dict) else None
        if isinstance(value, str) and _SAFE_ID.match(value):
            return value
        return None
