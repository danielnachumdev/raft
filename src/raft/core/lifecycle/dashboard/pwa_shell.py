"""Public SPA shell paths shared by dashboard nginx and the app auth gate."""

import re


class PwaShell:
    """Vite bake files the service worker precaches (public wheel; no operator data).

    Every auth layer in front of the SPA must let these through: browsers reject
    a redirected or failed ``sw.js`` update, and a stale worker then keeps
    serving its cached shell for every navigation (including sign-in).
    """

    PATTERN = (
        r"^/(sw\.js|registerSW\.js|index\.html|manifest\.webmanifest"
        r"|favicon\.svg|icons\.svg|apple-touch-icon\.png|pwa-[0-9a-z-]+\.png"
        r"|assets/[^/]+)$"
    )
    _REGEX = re.compile(PATTERN)

    @classmethod
    def matches(cls, path: str) -> bool:
        return cls._REGEX.match(path) is not None
