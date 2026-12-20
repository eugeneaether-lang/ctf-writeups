#!/usr/bin/env python3
"""Reconstruct and inspect the public sample tape; the answer is not stored here."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import uniform_filter

NFFT, HOP = 1024, 256


def load_cuts(path):
    values, metadata = [], {}
    for number, line in enumerate(path.read_text(encoding='utf-8-sig').splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if line.startswith('#'):
            if '=' in line:
                key, value = line[1:].split('=', 1)
                metadata[key.strip()] = value.strip()
            continue
        try:
            row = [int(token) for token in line.split()]
        except ValueError as exc:
            raise ValueError(f'invalid integer on line {number}') from exc
        if any(value < -32768 or value > 32767 for value in row):
            raise ValueError(f'int16 value out of range on line {number}')
        values.extend(row)
    if not values:
        raise ValueError('no samples in input')
    return np.asarray(values, dtype=np.int16), metadata


def sample_rate(metadata, override=None):
    if override is not None:
        rate = int(override)
    else:
        try:
            source, step = int(metadata['source_clock_hz']), int(metadata['keep_every'])
        except (KeyError, ValueError) as exc:
            raise ValueError('sample clock missing: provide --sample-rate') from exc
        if source <= 0 or step <= 0 or source % step:
            raise ValueError('invalid clock or decimation step')
        rate = source // step
    if not 1000 <= rate <= 192000:
        raise ValueError('unsupported sample rate')
    return rate


def stft(samples, fs):
    return signal.stft(samples, fs=fs, window='hann', nperseg=NFFT, noverlap=NFFT-HOP)


def find_tones(tail, fs):
    frequencies, power = signal.welch(tail, fs=fs, nperseg=min(fs, len(tail)))
    candidates, _ = signal.find_peaks(power, distance=max(1, int(150 * len(power) / (fs / 2))))
    candidates = [i for i in candidates if 300 < frequencies[i] < fs * .47]
    candidates = sorted(candidates, key=lambda i: power[i], reverse=True)[:5]
    if len(candidates) != 5 or min(power[candidates]) < 30 * np.median(power):
        raise ValueError('five stable tonal peaks were not found')
    return sorted(float(frequencies[i]) for i in candidates)


def analyze_tape(pcm, fs, profile_start=26.7, profile_end=28.5):
    audio = np.asarray(pcm, dtype=np.float64) / 32768.0
    begin, end = round(profile_start * fs), round(profile_end * fs)
    if not 0 <= begin < end < len(audio) or len(audio)-end < fs:
        raise ValueError('profile or tail interval is outside the recording')
    profile, tail = audio[begin:end], audio[end:]
    if np.sqrt(np.mean(profile**2)) < 1e-6 or np.sqrt(np.mean(tail**2)) < 1e-6:
        raise ValueError('profile or tail is silent; no recoverable spectrogram')
    tones = find_tones(tail, fs)
    frequencies, times, original_z = stft(tail, fs)
    _, _, profile_z = stft(profile, fs)
    noise = np.median(np.abs(profile_z), axis=1, keepdims=True)
    z = original_z.copy()
    for tone in tones:
        z[np.abs(frequencies-tone) <= 35] = 0
    ratio = uniform_filter(np.abs(z)/(noise+1e-10), size=(3, 5), mode='nearest')
    gain = np.clip((ratio-1.1)/.8, 0, 1)**2
    gain[(frequencies < 500) | (frequencies > fs/2-100)] = 0
    _, cleaned = signal.istft(z*gain, fs=fs, window='hann', nperseg=NFFT, noverlap=NFFT-HOP)
    cleaned = cleaned[:len(tail)]
    _, notched = signal.istft(z, fs=fs, window='hann', nperseg=NFFT, noverlap=NFFT-HOP)
    return {'audio': audio, 'tail': tail, 'cleaned': cleaned, 'notched': notched[:len(tail)],
            'ratio': ratio, 'frequencies': frequencies, 'times': times, 'tones': tones,
            'profile_start': profile_start, 'tail_start': profile_end}


def wav_float(audio, peak=.95):
    audio = np.asarray(audio, dtype=np.float64)
    scale = max(1.0, np.max(np.abs(audio))/peak)
    return np.asarray(audio/scale, dtype=np.float32)


def save_plot(audio, fs, dest, title):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    frequencies, times, z = stft(audio, fs)
    db = 20*np.log10(np.abs(z)+1e-12)
    upper = float(np.percentile(db, 99.7))
    fig, ax = plt.subplots(figsize=(14, 5))
    ax.pcolormesh(times, frequencies, db, shading='auto', cmap='magma', vmin=upper-50, vmax=upper)
    ax.set_ylim(0, fs/2); ax.set_xlabel('Time, s'); ax.set_ylabel('Frequency, Hz'); ax.set_title(title)
    fig.tight_layout(); fig.savefig(dest, dpi=150); plt.close(fig)


def save_contrast(result, dest):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(14, 7))
    ax.pcolormesh(result['times'], result['frequencies'], result['ratio'], shading='auto',
                  cmap='gray_r', vmin=1.2, vmax=2.9)
    ax.set_ylim(700, 2500); ax.set_xlabel('Tail time, s'); ax.set_ylabel('Frequency, Hz')
    ax.set_title('Noise-profile normalized tail / read from top to bottom')
    fig.tight_layout(); fig.savefig(dest, dpi=160); plt.close(fig)


def write_artifacts(pcm, fs, result, output):
    output.mkdir(parents=True, exist_ok=True)
    sf.write(output/f'heard_{fs}.wav', pcm, fs, subtype='PCM_16')
    sf.write(output/'cleaned.wav', wav_float(result['cleaned']), fs, subtype='PCM_16')
    save_plot(result['audio'], fs, output/'before.png', 'Reconstructed tape')
    save_plot(result['cleaned'], fs, output/'spectrogram.png', 'Cleaned tail')
    save_contrast(result, output/'contrast.png')
    metadata = {'samples': len(pcm), 'sample_rate': fs, 'duration': len(pcm)/fs,
                'profile_start': result['profile_start'], 'tail_start': result['tail_start'],
                'tones_hz': result['tones'], 'result': 'Read the four lines in contrast.png; no automatic flag claim.'}
    (output/'analysis.json').write_text(json.dumps(metadata, indent=2)+'\n', encoding='utf-8')


def main():
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cuts', nargs='?', type=Path, default=root/'player/cuts.txt')
    parser.add_argument('--output-dir', type=Path, default=root/'solution/output')
    parser.add_argument('--sample-rate', type=int)
    parser.add_argument('--profile-start', type=float, default=26.7)
    parser.add_argument('--profile-end', type=float, default=28.5)
    args = parser.parse_args()
    try:
        pcm, metadata = load_cuts(args.cuts)
        fs = sample_rate(metadata, args.sample_rate)
        result = analyze_tape(pcm, fs, args.profile_start, args.profile_end)
        write_artifacts(pcm, fs, result, args.output_dir)
    except (OSError, ValueError) as exc:
        parser.exit(2, f'Cannot analyze tape: {exc}\n')
    print(f'Samples: {len(pcm)}; rate: {fs} Hz; duration: {len(pcm)/fs:.3f} s')
    print('Detected tones:', ', '.join(f'{f:g}' for f in result['tones']), 'Hz')
    print('Artifacts:', args.output_dir.resolve())
    print('Read the four lines from top to bottom in contrast.png.')


if __name__ == '__main__':
    main()
