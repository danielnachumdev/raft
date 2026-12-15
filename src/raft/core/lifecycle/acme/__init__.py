"""ACME TLS helpers.

Keep this ``__init__`` free of eager account/material/order imports so
``from raft.core.lifecycle.acme.paths import AcmePaths`` (and similar leaf
imports) do not pull the ``acme`` / ``cryptography`` packages into processes
that only need on-disk paths (dashboard serve, cert probes).
"""

from typing import Any

__all__ = [
    "AcmeAccountStore",
    "AcmeAppState",
    "AcmeAppStore",
    "AcmeCertMaterial",
    "AcmeCertWriter",
    "AcmeClientGateway",
    "AcmeHttp01Webroot",
    "AcmeOrderRunner",
    "AcmePaths",
]

_LAZY = {
    "AcmeAccountStore": (".account", "AcmeAccountStore"),
    "AcmeClientGateway": (".account", "AcmeClientGateway"),
    "AcmeAppState": (".app_store", "AcmeAppState"),
    "AcmeAppStore": (".app_store", "AcmeAppStore"),
    "AcmeCertMaterial": (".material", "AcmeCertMaterial"),
    "AcmeCertWriter": (".material", "AcmeCertWriter"),
    "AcmeOrderRunner": (".order", "AcmeOrderRunner"),
    "AcmePaths": (".paths", "AcmePaths"),
    "AcmeHttp01Webroot": (".webroot", "AcmeHttp01Webroot"),
}


def __getattr__(name: str) -> Any:
    target = _LAZY.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr = target
    from importlib import import_module

    value = getattr(import_module(module_name, __name__), attr)
    globals()[name] = value
    return value
