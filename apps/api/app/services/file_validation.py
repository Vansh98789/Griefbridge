"""
File validation
---------------
Checks that a file's first bytes match its extension, so a renamed file (for example an
executable named photo.jpg) is rejected instead of being processed.
"""

from typing import Callable

_MP4_BOX_TYPES = (b"ftyp", b"moov", b"mdat", b"wide", b"free", b"skip")


def _riff(head: bytes, form: bytes) -> bool:
    return head[:4] == b"RIFF" and head[8:12] == form


def _mp3(head: bytes) -> bool:
    return head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0)


_SIGNATURES: dict[str, Callable[[bytes], bool]] = {
    ".pdf": lambda h: h.startswith(b"%PDF-"),
    ".png": lambda h: h.startswith(b"\x89PNG\r\n\x1a\n"),
    ".jpg": lambda h: h.startswith(b"\xff\xd8\xff"),
    ".jpeg": lambda h: h.startswith(b"\xff\xd8\xff"),
    ".gif": lambda h: h[:6] in (b"GIF87a", b"GIF89a"),
    ".webp": lambda h: _riff(h, b"WEBP"),
    ".wav": lambda h: _riff(h, b"WAVE"),
    ".mp3": _mp3,
    ".ogg": lambda h: h.startswith(b"OggS"),
    ".m4a": lambda h: h[4:8] in _MP4_BOX_TYPES,
    ".mp4": lambda h: h[4:8] in _MP4_BOX_TYPES,
    ".mov": lambda h: h[4:8] in _MP4_BOX_TYPES,
    ".webm": lambda h: h.startswith(b"\x1a\x45\xdf\xa3"),
    ".docx": lambda h: h.startswith(b"PK\x03\x04"),  # a zip archive; the contents are checked on read
}


def matches_extension(ext: str, content: bytes) -> bool:
    """True if the file's leading bytes are valid for the given extension (e.g. ".pdf")."""
    check = _SIGNATURES.get(ext.lower())
    return bool(check and check(content[:16]))


def invalid_file_message(ext: str) -> str:
    return (
        f"This doesn't look like a valid {ext} file. "
        "Please check the file and try uploading it again."
    )
