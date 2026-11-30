"""Dashboard auth middleware for ``raft serve`` / always-on dashboard."""

from .auth_errors import (
    CODE_DASHBOARD_UNAUTHENTICATED,
    CODE_INVALID_CREDENTIALS,
    DashboardAuthErrors,
)
from .middleware import DashboardAuthMiddleware
from .password_session import PasswordSessionAuth
from .wire import ServeAuthWire

__all__ = [
    "CODE_DASHBOARD_UNAUTHENTICATED",
    "CODE_INVALID_CREDENTIALS",
    "DashboardAuthErrors",
    "DashboardAuthMiddleware",
    "PasswordSessionAuth",
    "ServeAuthWire",
]
