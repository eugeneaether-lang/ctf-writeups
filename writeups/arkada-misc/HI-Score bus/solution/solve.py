#!/usr/bin/env python3

from __future__ import annotations

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "org"))
from circuit import INPUTS, sample  # noqa: E402


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "handout" / "traces.csv"
    bits: list[str] = []
    with path.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            vec = tuple(int(row[name]) for name in INPUTS)
            b = sample(vec)
            if b is not None:
                bits.append(str(b))
    stream = "".join(bits)
    flag = "".join(chr(int(stream[i : i + 8], 2)) for i in range(0, len(stream), 8))
    print(flag)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
