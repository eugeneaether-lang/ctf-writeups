import argparse
import struct
import wave
from pathlib import Path

parser = argparse.ArgumentParser(description="Pack signed 16-bit samples into a WAV file.")
parser.add_argument("cuts", type=Path)
parser.add_argument("--output", type=Path, default=Path("heard_6000.wav"))
args = parser.parse_args()

samples = [
    int(value)
    for value in args.cuts.read_text(encoding="utf-8-sig").split()
]
assert samples and all(-32768 <= value <= 32767 for value in samples)
rate = 6000

with wave.open(str(args.output), "wb") as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(struct.pack("<" + "h" * len(samples), *samples))

print(f"Отсчетов: {len(samples)}; частота: {rate} Гц")
print(f"Длительность: {len(samples) / rate:.1f} с")