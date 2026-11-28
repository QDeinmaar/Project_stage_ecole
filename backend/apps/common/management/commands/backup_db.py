import gzip
import os
import shutil
import subprocess

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone


class Command(BaseCommand):
    help = "Dump the PostgreSQL database and archive uploaded files into BACKUP_DIR."

    def add_arguments(self, parser):
        parser.add_argument("--keep", type=int, default=14, help="Number of backups to keep")

    def handle(self, *args, keep, **options):
        db = settings.DATABASES["default"]
        out_dir = settings.BACKUP_DIR
        out_dir.mkdir(parents=True, exist_ok=True)
        stamp = timezone.localtime().strftime("%Y%m%d-%H%M%S")
        sql_path = out_dir / f"db-{stamp}.sql.gz"
        env = {**os.environ, "PGPASSWORD": db["PASSWORD"]}
        cmd = ["pg_dump", "-h", db["HOST"], "-p", str(db.get("PORT") or 5432), "-U", db["USER"], db["NAME"]]
        proc = subprocess.run(cmd, capture_output=True, env=env)
        if proc.returncode != 0:
            raise CommandError(proc.stderr.decode())
        with gzip.open(sql_path, "wb") as f:
            f.write(proc.stdout)
        media_archive = shutil.make_archive(str(out_dir / f"media-{stamp}"), "gztar", settings.MEDIA_ROOT) \
            if settings.MEDIA_ROOT.exists() else None

        for pattern in ("db-*.sql.gz", "media-*.tar.gz"):
            for old in sorted(out_dir.glob(pattern))[:-keep]:
                old.unlink()
        self.stdout.write(self.style.SUCCESS(f"Backup written: {sql_path.name}" + (f", {os.path.basename(media_archive)}" if media_archive else "")))
