"""Cross-cutting flock helpers for mutative raft operations.

Locks live under ``~/.raft/host/locks/`` (``RAFT_DATA_HOME``):

* ``app-<name>.lock`` — one mutative deploy/apply for that app at a time
* ``stack.lock`` — render, nginx reload, cutover, compose up/recreate, gate,
  ``raft purge`` (Docker image/build-cache prune)
* ``settings.lock`` — rewrites of ``host/settings.yaml`` and ``host/notifications.yaml``
  (full settings document, notification destinations, github OAuth)
* ``acl.lock`` — serve API rewrites of ordered firewall before render/reload
* ``alerts.lock`` — CLI/serve writes to ``host/alerts.yaml``
* ``dashboard.lock`` — writers of ``host/settings.yaml`` ``dashboard:``
* ``fifo-<kind>/`` — ticket FCFS exclusive (``FifoLock``); used for ``update`` and
  short host-job flight claim sections (not plain flock grant order)
* ``host-job-<kind>.flight.json`` — in-flight detached oneshot id for coalesce
* ``inbox.lock`` — serve/CLI writes to ``host/inbox/`` read-state
* ``push.lock`` — serve/CLI writes to ``host/push/`` subscriptions + delivery matrix

Wait (with timeout) so a later-started deploy still runs after an earlier one
and becomes the final live state. Contended waiters log ``waiting for … lock``
once, then ``acquired … lock`` when held. Override budget via
``RAFT_LOCK_TIMEOUT_SECONDS``.

Host oneshot flights: claim under a short ``FifoLock``, release before the child
takes ``stack.lock`` (never hold a host-job FIFO across a rebuild). Detached
dashboard self-redeploy coalesces to one in-flight job_id.
"""

from .acl_lock import AclLock
from .alerts_lock import AlertsLock
from .app_and_stack_locks import AppAndStackLocks
from .app_deploy_lock import AppDeployLock
from .apps_and_stack_locks import AppsAndStackLocks
from .dashboard_lock import DashboardLock
from .exclusive import ExclusiveLock
from .fifo_lock import FifoLock
from .host_job_kinds import HostJobKinds
from .inbox_lock import InboxLock
from .paths import LockPaths
from .push_lock import PushLock
from .settings_lock import SettingsLock
from .stack_lock import StackLock
from .timeout import (
    DEFAULT_LOCK_TIMEOUT_SECONDS,
    ENV_LOCK_TIMEOUT,
    LockTimeout,
)

__all__ = [
    "AclLock",
    "AlertsLock",
    "AppAndStackLocks",
    "AppDeployLock",
    "AppsAndStackLocks",
    "DEFAULT_LOCK_TIMEOUT_SECONDS",
    "DashboardLock",
    "ENV_LOCK_TIMEOUT",
    "ExclusiveLock",
    "FifoLock",
    "HostJobKinds",
    "InboxLock",
    "LockPaths",
    "LockTimeout",
    "PushLock",
    "SettingsLock",
    "StackLock",
]
