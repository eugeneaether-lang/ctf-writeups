#!/usr/bin/env python3
"""PARADISE.DIFF Hard reference solver. Standard library; never executes payloads."""
from __future__ import annotations
import argparse
import hashlib
import json
import re
import struct
import urllib.request
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL_URL = 'https://upload.wikimedia.org/wikipedia/commons/b/be/Bliss_location%2C_Sonoma_Valley_in_2006.jpg'


def jpeg_headers(data):
    if data[:2] != b'\xff\xd8':
        raise ValueError('not a JPEG')
    pos = 2
    while pos + 4 <= len(data):
        if data[pos] != 255:
            raise ValueError(f'bad JPEG marker at {pos}')
        marker = data[pos + 1]
        size = int.from_bytes(data[pos + 2:pos + 4], 'big')
        end = pos + 2 + size
        if size < 2 or end > len(data):
            raise ValueError('truncated JPEG header')
        yield pos, marker, data[pos + 4:end], end
        if marker == 0xda:
            return
        pos = end
    raise ValueError('missing scan marker')


def parse_archive(image):
    headers = list(jpeg_headers(image))
    indexes = [body[5:] for _, marker, body, _ in headers if marker == 0xfe and body.startswith(b'PDX2\0')]
    if len(indexes) != 1:
        raise ValueError('expected one PDX2 catalog in JPEG COM')
    catalog = json.loads(zlib.decompress(indexes[0]))
    if catalog['archive'] != 'PARADISE.DIFF/2':
        raise ValueError('unsupported archive')
    records = [body for _, marker, body, _ in headers if marker == 0xef and body.startswith(b'PXF2')]
    if len(records) != catalog['repair']['leaves']:
        raise ValueError('missing carrier segments')
    return catalog, records, headers


def check_original(data, catalog):
    if len(data) != catalog['source_bytes'] or hashlib.sha256(data).hexdigest() != catalog['source_sha256']:
        raise ValueError('wrong original: use the exact full-size Wikimedia JPEG, not a preview')


def xor(left, right):
    if len(left) != len(right):
        raise ValueError('mask length mismatch')
    return bytes(a ^ b for a, b in zip(left, right))


def read_shares(records, original, catalog):
    shares, rejected = [], []
    config = catalog['carrier']
    domain = bytes.fromhex(config['domain_hex'])
    for index, record in enumerate(records):
        if len(record) < 24:
            rejected.append(index)
            continue
        window, nonce = struct.unpack('>I8s', record[4:16])
        end = window + config['window_bytes']
        if end > len(original):
            rejected.append(index)
            continue
        mask = hashlib.shake_256(domain + original[window:end] + nonce).digest(len(record) - 16)
        plain = xor(record[16:], mask)
        x, width = struct.unpack('>HH', plain[:4])
        if len(plain) != 8 + 2 * width or zlib.crc32(plain[:-4]) != int.from_bytes(plain[-4:], 'big'):
            rejected.append(index)
            continue
        values = list(struct.unpack(f'>{width}H', plain[4:-4]))
        if not 1 <= x < 257 or any(v >= 257 for v in values):
            rejected.append(index)
            continue
        shares.append((x, values))
    if len({x for x, _ in shares}) != len(shares):
        raise ValueError('duplicate share coordinate')
    if not shares or len({len(values) for _, values in shares}) != 1:
        raise ValueError('inconsistent share width')
    return sorted(shares), rejected


def matrix_inverse(matrix, prime=257):
    n = len(matrix)
    rows = [[value % prime for value in row] + [int(i == j) for j in range(n)] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = next((row for row in range(col, n) if rows[row][col]), None)
        if pivot is None:
            raise ValueError('singular share matrix')
        rows[col], rows[pivot] = rows[pivot], rows[col]
        scale = pow(rows[col][col], -1, prime)
        rows[col] = [(v * scale) % prime for v in rows[col]]
        for row in range(n):
            if row != col:
                factor = rows[row][col]
                rows[row] = [(a - factor * b) % prime for a, b in zip(rows[row], rows[col])]
    return [row[n:] for row in rows]


def linear_solve(matrix, rhs, prime):
    """Solve an overdetermined full-rank modular system or reject it."""
    variables = len(matrix[0])
    rows = [[value % prime for value in row] + [b % prime] for row, b in zip(matrix, rhs)]
    for col in range(variables):
        pivot = next((r for r in range(col, len(rows)) if rows[r][col]), None)
        if pivot is None:
            raise ValueError('singular error-locator system')
        rows[col], rows[pivot] = rows[pivot], rows[col]
        scale = pow(rows[col][col], -1, prime)
        rows[col] = [(v * scale) % prime for v in rows[col]]
        for r in range(len(rows)):
            if r != col:
                factor = rows[r][col]
                rows[r] = [(a - factor * b) % prime for a, b in zip(rows[r], rows[col])]
    if any(all(v == 0 for v in row[:-1]) and row[-1] for row in rows):
        raise ValueError('inconsistent error-locator system')
    return [rows[i][-1] for i in range(variables)]


def locate_column_errors(shares, column, k, prime):
    # Berlekamp-Welch: Q(x_i)=y_i*E(x_i), with monic E and deg(Q)<k+t.
    for errors in range((len(shares) - k) // 2 + 1):
        matrix, rhs = [], []
        for x, values in shares:
            y = values[column]
            matrix.append([pow(x, j, prime) for j in range(k + errors)] +
                          [(-y * pow(x, j, prime)) % prime for j in range(errors)])
            rhs.append(y * pow(x, errors, prime) % prime)
        try:
            solution = linear_solve(matrix, rhs, prime)
        except ValueError:
            continue
        locator = solution[k + errors:] + [1]
        roots = {x for x, _ in shares if sum(a * pow(x, j, prime) for j, a in enumerate(locator)) % prime == 0}
        if len(roots) == errors:
            return roots
    raise ValueError('too many false leaves for unique correction')


def recover_coefficients(shares, k, prime):
    basis = shares[:k]
    inverse = matrix_inverse([[pow(x, j, prime) for j in range(k)] for x, _ in basis], prime)
    width = len(basis[0][1])
    coefficients = [[sum(inverse[j][i] * basis[i][1][col] for i in range(k)) % prime
                     for col in range(width)] for j in range(k)]
    for x, values in shares:
        predicted = [sum(coefficients[j][col] * pow(x, j, prime) for j in range(k)) % prime for col in range(width)]
        if predicted != values:
            raise ValueError('valid leaves disagree with polynomial reconstruction')
    return coefficients


def classify_shares(shares, catalog):
    config = catalog['repair']
    k, prime = config['coefficients'], config['field']
    if prime != 257 or not 2 <= k <= 32 or len(shares) < k:
        raise ValueError(f'need at least {k} valid leaves; got {len(shares)}')
    maximum_errors = (len(shares) - k) // 2
    false_coordinates = set()
    # Different corrupted rows may affect different columns. Accumulate roots.
    for column in range(len(shares[0][1])):
        false_coordinates |= locate_column_errors(shares, column, k, prime)
        if len(false_coordinates) > maximum_errors:
            raise ValueError('too many false leaves for unique correction')
        trusted = [(x, values) for x, values in shares if x not in false_coordinates]
        try:
            recover_coefficients(trusted, k, prime)
        except ValueError:
            continue
        return trusted, sorted(false_coordinates)
    raise ValueError('could not identify a consistent set of leaves')


def restore_reel(shares, catalog):
    trusted, _ = classify_shares(shares, catalog)
    config = catalog['repair']
    coefficients = recover_coefficients(trusted, config['coefficients'], config['field'])
    flat = [v for row in coefficients for v in row]
    if any(v > 255 for v in flat):
        raise ValueError('recovered coefficient is not a byte')
    raw = bytes(flat)
    length = config['reel_bytes']
    if length > len(raw) or any(raw[length:]):
        raise ValueError('invalid reel length or padding')
    return raw[:length]


def unpack_payload(reel, original, catalog):
    domain = bytes.fromhex(catalog['reel']['domain_hex'])
    mask = hashlib.shake_256(domain + hashlib.sha256(original).digest()).digest(len(reel))
    framed = zlib.decompress(xor(reel, mask))
    if framed[:4] != b'PDL2' or len(framed) < 40:
        raise ValueError('invalid payload envelope')
    size = int.from_bytes(framed[4:8], 'big')
    payload = framed[8:8 + size]
    if len(framed) != 8 + size + 32 or hashlib.sha256(payload).digest() != framed[-32:]:
        raise ValueError('payload checksum mismatch')
    return payload


def decode_payload(payload):
    # Static interpretation of the small x64/xor decoder, without mmap or exec.
    if (payload[:6] != bytes.fromhex('4831c94881e9') or payload[17:19] != b'\x48\xbb'
            or payload[27:30] != b'\x48\x31\x58'):
        raise ValueError('unexpected decoder stub')
    blocks = -int.from_bytes(payload[6:10], 'little', signed=True)
    offset = payload[30]
    if blocks <= 0 or offset + blocks * 8 != len(payload):
        raise ValueError('invalid decoder bounds')
    key = payload[19:27]
    decoded = bytes(value ^ key[i % 8] for i, value in enumerate(payload[offset:]))
    flags = re.findall(rb'DataCity\{[A-Za-z0-9_]+\}', decoded)
    if len(flags) != 1:
        raise ValueError('flag not found in statically decoded body')
    return flags[0].decode('ascii'), decoded


def solve(image, original):
    catalog, records, _ = parse_archive(image)
    check_original(original, catalog)
    shares, rejected = read_shares(records, original, catalog)
    trusted, corrected = classify_shares(shares, catalog)
    reel = restore_reel(shares, catalog)
    payload = unpack_payload(reel, original, catalog)
    flag, decoded = decode_payload(payload)
    return flag, {'catalog': catalog, 'shares': shares, 'rejected': rejected,
                  'trusted_shares': trusted, 'corrected': corrected,
                  'reel': reel, 'payload': payload, 'decoded': decoded}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', type=Path, default=ROOT / 'player/paradise.jpg')
    parser.add_argument('--original', type=Path, default=ROOT / 'org/original.jpg')
    parser.add_argument('--download-original', action='store_true')
    parser.add_argument('--inspect', action='store_true', help='show JPEG headers and embedded catalog without the original')
    parser.add_argument('--dump-dir', type=Path, help='write intermediate data for manual verification')
    args = parser.parse_args()
    image = args.image.read_bytes()
    catalog, _, headers = parse_archive(image)
    if args.inspect:
        for offset, marker, body, end in headers:
            print(f'0x{offset:08x} FF{marker:02X} size={end - offset:5} prefix={body[:12]!r}')
        print(json.dumps(catalog, indent=2))
        return
    if not args.original.exists() and args.download_original:
        request = urllib.request.Request(ORIGINAL_URL, headers={'User-Agent': 'paradise-diff-ctf/2.0'})
        with urllib.request.urlopen(request, timeout=45) as response:
            data = response.read()
        check_original(data, catalog)
        args.original.write_bytes(data)
    flag, result = solve(image, args.original.read_bytes())
    print(f'Carriers: {len(headers)} JPEG headers; {len(result["shares"])} CRC-valid leaves; {len(result["rejected"])} CRC-rejected')
    print(f'False coordinates corrected: {result["corrected"]}')
    print(f'Consistent leaves: {len(result["trusted_shares"])}; coordinates: {[x for x, _ in result["trusted_shares"]]}')
    print(f'Restored reel: {len(result["reel"])} bytes; payload: {len(result["payload"])} bytes')
    if args.dump_dir:
        args.dump_dir.mkdir(parents=True, exist_ok=True)
        (args.dump_dir / 'catalog.json').write_text(json.dumps(catalog, indent=2) + '\n', encoding='utf-8')
        (args.dump_dir / 'shares.json').write_text(json.dumps(result['shares'], indent=2) + '\n')
        (args.dump_dir / 'corrected.json').write_text(json.dumps(result['corrected']) + '\n')
        for name in ('reel', 'payload', 'decoded'):
            (args.dump_dir / f'{name}.bin').write_bytes(result[name])
    print(flag)


if __name__ == '__main__':
    main()
