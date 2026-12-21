"""Reading an uploaded ZIP of slices and a labels.csv, with limits that keep the server safe."""

import csv
import io
import zipfile
from pathlib import PurePosixPath

from app.preprocess import MAX_BYTES

IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg"}
MAX_ARCHIVE_BYTES = 20 * 1024 * 1024    # the ZIP itself
MAX_UNPACKED_BYTES = 60 * 1024 * 1024   # all images together, once unpacked
MAX_RATIO = 100                         # unpacked / compressed, per file (zip-bomb guard)


class BadArchive(ValueError):
    """The ZIP or the labels file cannot be used."""


def read_archive(data: bytes, max_files: int) -> list[tuple[str, bytes]]:
    """ZIP bytes -> [(file name, image bytes)] in archive order.

    Folders, hidden files and macOS metadata are skipped, as is anything that is not PNG or
    JPEG. File names are reduced to their base name, which must be unique.
    """
    if len(data) > MAX_ARCHIVE_BYTES:
        raise BadArchive(f"The ZIP is larger than {MAX_ARCHIVE_BYTES // (1024 * 1024)} MB.")
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise BadArchive("The file is not a readable ZIP archive.") from exc

    items, seen, total = [], set(), 0
    with archive:
        for info in archive.infolist():
            path = PurePosixPath(info.filename.replace("\\", "/"))
            if info.is_dir() or "__MACOSX" in path.parts or path.name.startswith("."):
                continue
            if path.suffix.lower() not in IMAGE_SUFFIXES:
                continue
            if len(items) >= max_files:
                raise BadArchive(f"The ZIP holds more than {max_files} images.")
            if info.file_size > MAX_BYTES:
                raise BadArchive(f"{path.name} is larger than {MAX_BYTES // (1024 * 1024)} MB.")
            if info.compress_size and info.file_size / info.compress_size > MAX_RATIO:
                raise BadArchive(f"{path.name} is compressed suspiciously well; refusing it.")
            total += info.file_size
            if total > MAX_UNPACKED_BYTES:
                raise BadArchive("The images add up to too much data once unpacked.")
            if path.name in seen:
                raise BadArchive(f"Two images are named {path.name}; names must be unique.")
            seen.add(path.name)
            with archive.open(info) as handle:
                content = handle.read(MAX_BYTES + 1)
            if len(content) > MAX_BYTES:
                raise BadArchive(f"{path.name} is larger than its header claims.")
            items.append((path.name, content))
    if not items:
        raise BadArchive("The ZIP holds no PNG or JPEG images.")
    return items


def read_labels_csv(data: bytes) -> dict[str, str]:
    """labels.csv bytes with columns 'file' and 'label' -> {file name: label}."""
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise BadArchive("labels.csv must be UTF-8 text.") from exc
    reader = csv.DictReader(io.StringIO(text))
    fields = {f.strip().lower(): f for f in (reader.fieldnames or [])}
    if "file" not in fields or "label" not in fields:
        raise BadArchive("labels.csv needs a header row with the columns 'file' and 'label'.")
    labels = {}
    for row in reader:
        name = PurePosixPath((row[fields["file"]] or "").strip().replace("\\", "/")).name
        if name:
            labels[name] = (row[fields["label"]] or "").strip()
    if not labels:
        raise BadArchive("labels.csv has no rows.")
    return labels
