"""Private transcript-file cleanup helpers."""

import logging
from pathlib import Path

from app.core.config import Settings

logger = logging.getLogger("dealmind.uploads")


def delete_private_uploads(settings: Settings, file_keys: list[str | None]) -> None:
    directory = settings.private_upload_dir.resolve()
    for key in file_keys:
        if not key:
            continue
        target = directory / Path(key).name
        try:
            target.unlink(missing_ok=True)
        except OSError as exc:
            logger.warning(
                "upload.cleanup_failed",
                extra={"error_type": type(exc).__name__},
            )
