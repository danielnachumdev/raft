"""Inbox push ``ControllerJob`` — sync new inbox rows to Web Push."""

import logging
from pathlib import Path
from typing import Optional

from raft.core.observe.notify.push.inbox_push_sync import InboxPushSync

from ...engine import JobOrchestrator
from ...engine.job import JobIds, JobSpec, QueuePolicy
from ...engine.schedule import IntervalSchedule
from ..controller_job import ControllerJob

logger = logging.getLogger(__name__)

INTERVAL_SECONDS = 30.0
TIMEOUT_SECONDS = 20.0


class InboxPushJob(ControllerJob):
    """Wire InboxPushSync as the scheduled ``inbox-push`` job."""

    def __init__(
        self,
        home: Path,
        *,
        sync: Optional[InboxPushSync] = None,
    ) -> None:
        self._sync = sync or InboxPushSync(home)

    @property
    def job_id(self) -> str:
        return JobIds.INBOX_PUSH

    def tick(self) -> None:
        self._sync.tick()

    def attach(self, orch: JobOrchestrator) -> None:
        orch.register(
            JobSpec(
                job_id=self.job_id,
                schedule=IntervalSchedule(INTERVAL_SECONDS),
                timeout_seconds=TIMEOUT_SECONDS,
                queue_policy=QueuePolicy.SKIP_IF_RUNNING,
                run=self.tick,
            )
        )
