#!/usr/bin/env python3
"""Known-plaintext recovery over F_257; only public files and clock observations."""
from __future__ import annotations
import argparse
import base64
import hashlib
import itertools
import json
import struct
from pathlib import Path

MOD = 257
CALIBRATION = b"THE CLOCKS REMEMBER ALL.\n"
OBSERVED_DRIFTS = [[6, 11, 3], [1, 1, 2], [3, 7, 13]]


def matvec(matrix, vector):
    return [sum(a * b for a, b in zip(row, vector)) % MOD for row in matrix]


def inverse(matrix):
    n = len(matrix)
    rows = [[x % MOD for x in row] + [int(i == j) for j in range(n)]
            for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = next((r for r in range(col, n) if rows[r][col]), None)
        if pivot is None:
            raise ValueError("singular matrix")
        rows[col], rows[pivot] = rows[pivot], rows[col]
        scale = pow(rows[col][col], -1, MOD)
        rows[col] = [(v * scale) % MOD for v in rows[col]]
        for r in range(n):
            if r != col:
                factor = rows[r][col]
                rows[r] = [(a - factor * b) % MOD for a, b in zip(rows[r], rows[col])]
    return [row[n:] for row in rows]


def pad(plain):
    count = 3 - len(plain) % 3
    return plain + bytes([count]) * count


def load_record(directory, meta):
    raw = (directory / meta["file"]).read_bytes()
    if hashlib.sha256(raw).hexdigest() != meta["sha256"]:
        raise ValueError("record checksum mismatch")
    data = base64.b64decode(raw.strip(), validate=True)
    if not data or len(data) % 6:
        raise ValueError("record must contain complete three-residue columns")
    values = struct.unpack(f">{len(data) // 2}H", data)
    if any(v >= MOD for v in values):
        raise ValueError("residue outside F_257")
    return [list(values[i:i + 3]) for i in range(0, len(values), 3)]


def recover(calibration, iv, feedback):
    plain = pad(CALIBRATION)
    inputs, outputs = [], []
    previous = iv
    for pos, block in enumerate(calibration):
        inputs.append(list(plain[pos * 3:pos * 3 + 3]) + [1])
        drift = matvec(feedback, previous)
        outputs.append([(block[j] - drift[j]) % MOD for j in range(3)])
        previous = block
    # Four affinely independent blocks suffice. Other blocks verify the model.
    for indices in itertools.combinations(range(len(inputs)), 4):
        try:
            inv = inverse([inputs[i] for i in indices])
        except ValueError:
            continue
        coefficients = [matvec(inv, [outputs[i][j] for i in indices]) for j in range(3)]
        if all(matvec(coefficients, x) == y for x, y in zip(inputs, outputs)):
            return [row[:3] for row in coefficients], [row[3] for row in coefficients]
    raise ValueError("calibration inconsistent: check clock order, offsets and plaintext")


def solve(directory: Path, feedback=OBSERVED_DRIFTS):
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    records = manifest["records"]
    calibration = load_record(directory, records["calibration"])
    if len(calibration) * 3 != len(pad(CALIBRATION)):
        raise ValueError("unexpected calibration length")
    key, bias = recover(calibration, records["calibration"]["iv"], feedback)
    inv = inverse(key)
    previous = records["sands"]["iv"]
    plain = []
    for block in load_record(directory, records["sands"]):
        drift = matvec(feedback, previous)
        plain.extend(matvec(inv, [(block[j] - drift[j] - bias[j]) % MOD for j in range(3)]))
        previous = block
    if any(v > 255 for v in plain):
        raise ValueError("decrypted residue is not a byte")
    raw = bytes(plain)
    count = raw[-1]
    if count not in (1, 2, 3) or raw[-count:] != bytes([count]) * count:
        raise ValueError("invalid padding")
    flag = raw[:-count].decode("ascii")
    if not (flag.startswith("DataCity{") and flag.endswith("}")):
        raise ValueError("unexpected flag format")
    return flag, key, bias


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--handout", type=Path, default=Path(__file__).resolve().parents[1] / "handout")
    parser.add_argument("--drifts", help='Nine minute offsets, row-major, e.g. "6,11,3,1,1,2,3,7,13"')
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    feedback = OBSERVED_DRIFTS
    if args.drifts:
        values = [int(v) for v in args.drifts.split(",")]
        if len(values) != 9 or any(v < 0 or v > 25 for v in values):
            parser.error("--drifts requires nine offsets between 0 and 25")
        feedback = [values[i:i + 3] for i in range(0, 9, 3)]
    flag, key, bias = solve(args.handout, feedback)
    if args.verbose:
        print(f"Recovered L = {key}\nRecovered e = {bias}")
    print(flag)


if __name__ == "__main__":
    main()
