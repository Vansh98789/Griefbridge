import pytest

from app.services.file_validation import matches_extension
from tests.helpers import JPEG, MOV, MP3, MP4, PNG, make_blank_pdf, make_docx


@pytest.mark.parametrize(
    "ext, content",
    [
        (".pdf", make_blank_pdf()),
        (".png", PNG),
        (".jpg", JPEG),
        (".jpeg", JPEG),
        (".mp3", MP3),
        (".mp3", b"\xff\xfb\x90\x00" + b"\x00" * 12),  # frame sync without an ID3 tag
        (".mp4", MP4),
        (".m4a", MP4),
        (".mov", MOV),
        (".docx", make_docx(["hello"])),
        (".gif", b"GIF89a" + b"\x00" * 10),
        (".webp", b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 4),
        (".wav", b"RIFF\x00\x00\x00\x00WAVE" + b"\x00" * 4),
        (".ogg", b"OggS" + b"\x00" * 12),
        (".webm", b"\x1a\x45\xdf\xa3" + b"\x00" * 12),
    ],
)
def test_real_files_pass(ext, content):
    assert matches_extension(ext, content)


@pytest.mark.parametrize(
    "ext, content",
    [
        (".jpg", b"MZ\x90\x00 this is an executable"),
        (".pdf", PNG),
        (".png", JPEG),
        (".docx", b"%PDF-1.4"),
        (".mp3", b"\x00\x00\x00\x00"),
        (".exe", b"MZ"),
        (".jpg", b""),
    ],
)
def test_renamed_or_unknown_files_fail(ext, content):
    assert not matches_extension(ext, content)


def test_extension_check_is_case_insensitive():
    assert matches_extension(".PNG", PNG)
