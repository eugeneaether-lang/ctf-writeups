"""Restore the released FLT2 image using the known challenge key material."""

from __future__ import annotations

import hashlib
import argparse
import struct
from pathlib import Path

from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

LOCK_MAGIC = 0x32544C46  # "FLT2"
HEADER = struct.Struct("<II16s")
PASSWORD = b"Vzl0mWG!"
IV = bytes.fromhex("DA BD AB DA BD AB DA BD AB DA BD AB DE AD BE EF")
MIN_SIZE = 1
MAX_SIZE = 104857599


def derive(salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", PASSWORD, salt, 1, 32)


def open_locked(data: bytes) -> tuple[bytes, bytes, int]:
    if len(data) < HEADER.size:
        raise ValueError("truncated header")
    magic, size, salt = HEADER.unpack_from(data)
    if magic != LOCK_MAGIC:
        raise ValueError(f"unexpected magic {magic:#x}")
    if not MIN_SIZE <= size <= MAX_SIZE:
        raise ValueError("invalid plaintext size")
    dec = Cipher(algorithms.AES(derive(salt)), modes.CBC(IV)).decryptor()
    unpadder = padding.PKCS7(128).unpadder()
    plain = unpadder.update(dec.update(data[HEADER.size:]) + dec.finalize()) + unpadder.finalize()
    if len(plain) != size:
        raise ValueError("length mismatch after decrypt")
    return plain, salt, size

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("locked", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    plain, _, _ = open_locked(args.locked.read_bytes())
    if not plain.startswith(b"\xff\xd8\xff"):
        parser.exit(1, "The restored data does not have a JPEG header.\n")
    with args.output.open("xb") as restored:
        restored.write(plain)
    print(args.output)


if __name__ == "__main__":
    main()
