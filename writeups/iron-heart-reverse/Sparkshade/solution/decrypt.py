#!/usr/bin/env python3
"""Recover Sparkshade from the player EXE alone. Python 3.10+, no dependencies."""
from __future__ import annotations

import argparse
import struct
from pathlib import Path


def spark_section(pe: bytes) -> tuple[int, bytes]:
    if pe[:2] != b"MZ":
        raise ValueError("not a PE")
    header = struct.unpack_from("<I", pe, 0x3C)[0]
    if pe[header:header + 4] != b"PE\0\0":
        raise ValueError("missing PE signature")
    machine, count = struct.unpack_from("<HH", pe, header + 4)
    optional_size = struct.unpack_from("<H", pe, header + 20)[0]
    if machine != 0x8664 or not 0 < count <= 96:
        raise ValueError("expected an x64 PE")
    sections = header + 24 + optional_size
    for index in range(count):
        pos = sections + index * 40
        name = pe[pos:pos + 8].rstrip(b"\0")
        size, offset = struct.unpack_from("<II", pe, pos + 16)
        if name == b".spark":
            if size == 0 or offset + size > len(pe):
                raise ValueError("truncated .spark section")
            return offset, pe[offset:offset + size]
    raise ValueError(".spark section not found")


def records(pe: bytes) -> list[tuple[int, int, bytes]]:
    section_offset, section = spark_section(pe)
    result = []
    pos = 0
    while pos < len(section) and any(section[pos:]):
        magic, version, blob_id, flags, size, reserved = struct.unpack_from("<4sBBHII", section, pos)
        if magic != b"SPRK" or version != 1 or flags or reserved or size == 0 or size % 16:
            raise ValueError(f"bad coil header at .spark+0x{pos:x}")
        pos += 16
        if pos + size > len(section):
            raise ValueError("truncated coil payload")
        result.append((blob_id, section_offset + pos, section[pos:pos + size]))
        pos += size
    if [item[0] for item in result] != [3, 4, 5, 6]:
        raise ValueError("expected exactly four coils with IDs 3, 4, 5, 6")
    return result


def unpack(src: bytes, blob_id: int) -> bytes:
    return bytes(b ^ (((blob_id * 0x3D + 0xA5 + i // 2 + i // 16) & 0xFF)
                      if i % 2 == 0 else 0) for i, b in enumerate(src))


def comparisons(code: bytes) -> dict[int, int]:
    """Decode the small GCC-generated leaf functions, not arbitrary x64 code."""
    found: dict[int, int] = {}
    pos = 0
    while pos < len(code):
        if code[pos:pos + 3] in (b"\x48\x89\xca", b"\x0f\xb6\xc0"):
            pos += 3  # mov rdx,rcx / movzx eax,al
        elif code[pos:pos + 2] == b"\x0f\x95" and code[pos + 2] in (0xC0, 0xC1, 0xC2):
            pos += 3  # setne al/cl/dl
        elif code[pos:pos + 2] in (b"\x09\xc8", b"\x09\xd0"):
            pos += 2  # or eax,ecx / or eax,edx
        elif code[pos] == 0x80:
            modrm = code[pos + 1]
            mode, operation, base = modrm >> 6, (modrm >> 3) & 7, modrm & 7
            if operation != 7 or base not in (1, 2) or mode == 3:
                raise ValueError(f"unsupported cmp at 0x{pos:x}")
            end = pos + 2
            offset = 0
            if mode == 1:
                offset = struct.unpack_from("<b", code, end)[0]
                end += 1
            elif mode == 2:
                offset = struct.unpack_from("<i", code, end)[0]
                end += 4
            if offset in found or not 0 <= offset < 44:
                raise ValueError(f"invalid/duplicate character index {offset}")
            found[offset] = code[end]
            pos = end + 1
        elif code[pos] == 0xC3:
            if any(b not in (0x90, 0xCC) for b in code[pos + 1:]):
                raise ValueError("unexpected code after ret")
            return found
        else:
            raise ValueError(f"unsupported instruction at 0x{pos:x}; inspect the dump manually")
    raise ValueError("missing ret")


def recover(pe: bytes, dump: Path | None = None, verbose: bool = False) -> str:
    chars: dict[int, int] = {}
    if dump:
        dump.mkdir(parents=True, exist_ok=True)
    for blob_id, offset, encrypted in records(pe):
        code = unpack(encrypted, blob_id)
        fragment = comparisons(code)
        if chars.keys() & fragment.keys():
            raise ValueError("overlapping checkers")
        chars.update(fragment)
        name = chr(ord("a") + blob_id - 3)
        if verbose:
            print(f"coil {name}: id={blob_id}, file=0x{offset:x}, size={len(code)}, "
                  f"indices={min(fragment)}..{max(fragment)}")
        if dump:
            (dump / f"stub_{name}.bin").write_bytes(code)
    if set(chars) != set(range(44)):
        raise ValueError("checkers do not cover all 44 characters")
    flag = bytes(chars[i] for i in range(44)).decode("ascii")
    if not flag.startswith("DataCity{") or not flag.endswith("}"):
        raise ValueError("unexpected flag format")
    return flag


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("exe", nargs="?", type=Path,
                        default=Path(__file__).resolve().parents[1] / "handout/sparkshade.exe")
    parser.add_argument("--dump", type=Path, help="save four decrypted x64 checkers")
    args = parser.parse_args()
    try:
        print("flag:", recover(args.exe.read_bytes(), args.dump, verbose=True))
    except (ValueError, IndexError, struct.error, OSError, UnicodeError) as error:
        parser.exit(1, f"error: {error}\n")


if __name__ == "__main__":
    main()
