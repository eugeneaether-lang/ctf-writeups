"""Standalone Heaven solver: only the participant EXE and Python stdlib.

Does not import organizer modules, constants, phrase, flag, or build outputs.
"""
import argparse
import hashlib
import hmac
import json
import struct
from pathlib import Path

MAGIC = bytes.fromhex('d94b7a612de84fc3a096158b7742ce30')
ROUTE_MAGIC = bytes.fromhex('8e41b6d223a75c09f30d88714aa25e6c')
U32 = (1 << 32) - 1
U64 = (1 << 64) - 1
LEDGER_BITS = 96
PROGRAM_OFFSET = 252


def rotate(x, n, width):
    n %= width
    return ((x << n) | (x >> ((width - n) % width))) & ((1 << width) - 1)


def pe_offset_reader(data):
    if len(data)<64 or data[:2]!=b'MZ':
        raise ValueError('expected a PE executable')
    pe=struct.unpack_from('<I',data,0x3c)[0]
    if pe+24>len(data) or data[pe:pe+4]!=b'PE\0\0':
        raise ValueError('invalid PE header')
    machine,sections=struct.unpack_from('<HH',data,pe+4)
    optional_size=struct.unpack_from('<H',data,pe+20)[0]
    table=pe+24+optional_size
    if machine!=0x14c or optional_size<64 or not 1<=sections<=96 or table+40*sections>len(data):
        raise ValueError('invalid PE32 section table')
    if struct.unpack_from('<H',data,pe+24)[0]!=0x10b:
        raise ValueError('expected PE32')
    image_base=struct.unpack_from('<I',data,pe+52)[0]
    def offset(va):
        rva=va-image_base
        for i in range(sections):
            virtual_size,start,raw_size,raw=struct.unpack_from('<4I',data,table+40*i+8)
            if start<=rva<start+raw_size:
                pos=raw+rva-start
                if pos>=len(data):
                    break
                return pos
        raise ValueError('route pointer outside mapped PE data')
    return offset


def parse_profile(data,start):
    if start<0 or start+PROGRAM_OFFSET>len(data) or data[start:start+16]!=MAGIC:
        raise ValueError('invalid profile record')
    version, size, steps, record, length, rounds, witness, witness_bits = struct.unpack_from('<8I', data, start + 16)
    if version not in (6, 7) or (size, steps, record, rounds, witness_bits) != (32, 64, 12, 6, 26) or not 10 <= length <= 96:
        raise ValueError('unsupported package layout')
    if witness >= 1 << witness_bits:
        raise ValueError('invalid profile witness')
    if start+PROGRAM_OFFSET+steps*24+length+32>len(data):
        raise ValueError('truncated profile')
    cursor = start + 48
    constants = [data[cursor + i * 32:cursor + (i + 1) * 32] for i in range(3)]
    cursor += 96
    target, digest = data[cursor:cursor + 32], data[cursor + 32:cursor + 64]
    cursor += 64
    seeds = struct.unpack_from('<2Q', data, cursor)
    mapping = data[cursor + 16:cursor + 24]
    if sorted(mapping) != list(range(8)):
        raise ValueError('invalid dispatch permutation')
    cursor += 32
    ledger = data[cursor:cursor + LEDGER_BITS // 8]
    cursor += LEDGER_BITS // 8
    programs = []
    for seed in seeds:
        instructions = []
        for _ in range(steps):
            seed ^= (seed << 13) & U64
            seed ^= seed >> 7
            seed ^= (seed << 17) & U64
            seed &= U64
            op, dest, source, count, immediate = struct.unpack_from('<BBBBQ', data, cursor)
            cursor += 12
            op ^= seed & 255
            dest ^= (seed >> 8) & 255
            source ^= (seed >> 16) & 255
            count ^= (seed >> 24) & 255
            immediate ^= rotate(seed, 29, 64)
            if op > 7 or dest > 3 or source > 3 or dest == source or not 1 <= count <= 63:
                raise ValueError('bad decoded instruction')
            op = mapping[op]
            if op == 5 and not immediate & 1:
                raise ValueError('noninvertible multiplication')
            instructions.append((op, dest, source, count, immediate))
        programs.append(instructions)
    cipher, tag = data[cursor:cursor + length], data[cursor + length:cursor + length + 32]
    if len(cipher) != length or len(tag) != 32:
        raise ValueError('truncated envelope')
    return dict(version=version, constants=constants, masked_target=target, digest=digest, ledger=ledger,
                programs=programs, cipher=cipher, tag=tag, file_offset=start,
                witness=witness, witness_bits=witness_bits, seeds=seeds)


def parse(executable):
    data=Path(executable).read_bytes()
    file_offset=pe_offset_reader(data)
    route=data.find(ROUTE_MAGIC)
    if route<0 or route+52>len(data) or data.find(ROUTE_MAGIC,route+1)>=0:
        raise ValueError('unique runtime route not found')
    version,count,*nonce=struct.unpack_from('<6I',data,route+16)
    if version not in (6,7) or count != 3:
        raise ValueError('invalid runtime route')
    pointers=struct.unpack_from('<3I',data,route+40)
    if len(set(pointers))!=3:
        raise ValueError('duplicate runtime profiles')
    selected=(nonce[0]^rotate(nonce[1],7,32)^nonce[2]^rotate(nonce[3],-9,32))%count
    result=parse_profile(data,file_offset(pointers[selected]))
    result.update(route_offset=route,selected_slot=selected,profile_offsets=[file_offset(p) for p in pointers])
    return result


def native_layer(data, constant, domain, backwards):
    words = list(struct.unpack('<8I', data))
    keys = struct.unpack('<8I', constant)
    order = [(r, t) for r in range(6) for t in range(8)]
    if backwards:
        order.reverse()
    for r, t in order:
        j = (5 * t + r) % 8
        n = (j + 1 + ((r + domain) & 1)) % 8
        bits = 1 + (j * 5 + r * 3 + domain) % 31
        value = ((words[n] ^ rotate(keys[(j + r) % 8], r + 1, 32))
                 + 0x9e3779b9 * (r + 1) + domain) & U32
        if backwards:
            words[j] = (rotate(words[j], -bits, 32) - value) & U32
        else:
            words[j] = rotate((words[j] + value) & U32, bits, 32)
    return struct.pack('<8I', *words)


def lane_pair(state):
    words = struct.unpack('<8I', state)
    pair = 0
    for word, amount in zip(words, (0, 5, 0, 21, 9, 0, 17, 0)):
        pair ^= rotate(word, amount, 32)
    return pair


def seal_word(word):
    for shift, multiplier in ((16, 0x7FEB352D), (15, 0x846CA68B)):
        word = ((word ^ (word >> shift)) * multiplier) & U32
    return word ^ (word >> 16)


def register_key(state):
    words = struct.unpack('<4Q', state)
    return words[0] ^ rotate(words[1], 11, 64) ^ rotate(words[2], 29, 64) ^ words[3]


def equations(profile):
    first, second = profile['seeds']
    row_state = first ^ rotate(second, 17, 64) ^ 0xD6E8FEB86659FD93
    packed = int.from_bytes(profile['ledger'], 'little')
    for i in range(LEDGER_BITS):
        row_state = (row_state + 0x9E3779B97F4A7C15) & U64
        row = row_state
        for shift, multiplier in ((30,0xBF58476D1CE4E5B9),(27,0x94D049BB133111EB)):
            row = ((row ^ (row >> shift)) * multiplier) & U64
        row ^= row >> 31
        yield row, ((packed >> ((13*i + 7) % LEDGER_BITS)) ^ (row >> 61)) & 1


def recover_register(profile):
    if profile['version'] == 6:
        basis = {}
        for row, bit in equations(profile):
            while row:
                pivot = row.bit_length() - 1
                if pivot not in basis:
                    basis[pivot] = row, bit
                    break
                mask, value = basis[pivot]
                row, bit = row ^ mask, bit ^ value
            if not row and bit:
                raise ValueError('inconsistent v6 register')
        if len(basis) != 64:
            raise ValueError('rank-deficient v6 register')
        secret = 0
        for pivot, (row, bit) in sorted(basis.items()):
            secret |= ((bit ^ (row & secret).bit_count()) & 1) << pivot
        return secret
    records = list(equations(profile))
    basis = {}
    low_mask = (1 << 44) - 1
    for row, bit in records[:52]:
        row &= low_mask
        while row:
            pivot = row.bit_length() - 1
            if pivot not in basis:
                basis[pivot] = row, bit
                break
            mask, value = basis[pivot]
            row, bit = row ^ mask, bit ^ value
        if not row and bit:
            raise ValueError('inconsistent celestial register')
    if len(basis) != 44:
        raise ValueError('rank-deficient celestial register')
    low = 0
    for pivot, (row, bit) in sorted(basis.items()):
        low |= ((bit ^ (row & low).bit_count()) & 1) << pivot
    target = sum(bit << i for i, (_, bit) in enumerate(records[52:]))
    found = []
    for high in range(1 << 20):
        secret = low | (high << 44)
        lo, hi = secret & U32, secret >> 32
        fingerprint = seal_word((lo + rotate(hi, 7, 32)) & U32)
        fingerprint |= seal_word(hi ^ rotate(lo, 13, 32)) << 32
        if fingerprint & low_mask == target:
            found.append(secret)
    if len(found) != 1:
        raise ValueError('nonlinear register completion is not unique')
    return found[0]


def restore_target(profile, pair, secret):
    message = struct.pack('<QI', secret, pair) + profile['constants'][2]
    mask = hashlib.sha256(b'Heaven/register/target\0' + message).digest()
    return bytes(a ^ b for a, b in zip(profile['masked_target'], mask, strict=True))


def fnv1a(phrase):
    value = 0x811c9dc5
    for byte in phrase:
        value = ((value ^ byte) * 0x01000193) & U32
    return value


def virtual_layer(data, instructions, backwards, lane=0, version=7):
    values = list(struct.unpack('<4Q', data))
    tweak = (lane & 0xFFFF) << 32
    for op, a, b, n, k in reversed(instructions) if backwards else instructions:
        k ^= tweak
        if op == 0:
            values[a] ^= k
        elif op == 1:
            values[a] = (values[a] + (-k if backwards else k)) & U64
        elif op == 2:
            if version >= 7:
                n = (n ^ values[b]) & 63
            values[a] = rotate(values[a], -n if backwards else n, 64)
        elif op in (3, 4):
            x = rotate(values[b], n, 64)
            if version >= 7 and op == 4 and values[b] & 1:
                x = (-x) & U64
            if op == 3:
                values[a] ^= x
            else:
                values[a] = (values[a] + (-x if backwards else x)) & U64
        elif op == 5:
            if version >= 7:
                scratch = k
                for _ in range(1 + ((values[b] >> 61) & 3)):
                    scratch = rotate(scratch, 7, 64) ^ values[b]
                k = scratch | 1
            values[a] = (values[a] * (pow(k, -1, 2**64) if backwards else k)) & U64
        elif op == 6:
            values[a], values[b] = values[b], values[a]
        elif op == 7:
            values[a] = int.from_bytes(values[a].to_bytes(8, 'little'), 'big')
    return struct.pack('<4Q', *values)


def schedule(profile, pair, side, secret):
    seed = profile['seeds'][side]
    marker = 0x8B7D13A5 if side == 0 else 0xC4E95F32
    key = (pair ^ seed ^ (seed >> 32) ^ marker ^ rotate(secret,(11,37)[side],64)) & U32
    program = profile['programs'][side]
    ordered = []
    for i in range(len(program)):
        a, b = divmod(i, 8)
        for digit in key.to_bytes(4, 'little'):
            mask = ((b * 5 + digit) ^ ((b + digit) >> 3)) % 8
            a, b = b, a ^ mask
        ordered.append(program[a * 8 + b])
    return ordered


def forward(phrase, p):
    states = [native_layer(phrase, p['constants'][0], 0x13, False)]
    pair = lane_pair(states[0])
    secret = register_key(states[0])
    states += [virtual_layer(states[-1], schedule(p, pair, 0, secret), False, pair & 0xFFFF, p['version'])]
    states += [native_layer(states[-1], p['constants'][1], 0x37, False)]
    states += [virtual_layer(states[-1], schedule(p, pair, 1, secret), False, pair >> 16, p['version'])]
    states += [native_layer(states[-1], p['constants'][2], 0x59, False)]
    return states


def open_flag(phrase, states, p):
    showcase = native_layer(phrase, p['constants'][0], 0x71, False)
    bindings = struct.pack('<IIQ', p['witness'], fnv1a(phrase), register_key(states[0]))
    key = hashlib.sha256(b'Heaven/register/key\0' + phrase + b''.join(states) + bindings + showcase).digest()
    out = bytearray()
    for offset in range(0, len(p['cipher']), 32):
        pad = hashlib.sha256(b'Heaven/register/stream\0' + key + struct.pack('<I', offset // 32)).digest()
        out.extend(a ^ b for a, b in zip(p['cipher'][offset:offset + 32], pad))
    seal = hmac.new(key,b'Heaven/register/seal\0' + struct.pack('<I',len(out)) + out,hashlib.sha256).digest()
    if seal != p['tag'] or not out.startswith(b'DataCity{') or not out.endswith(b'}'):
        raise ValueError('invitation seal mismatch')
    return bytes(out)


def candidate_pairs(profile):
    """Join the two 16-bit tables by their complementary residues."""
    mask = (1 << profile['witness_bits']) - 1
    target = profile['witness']
    porch, _, balcony = profile['constants']
    east_salt = struct.unpack_from('<I', porch, 12)[0] ^ 0x3172D5B9
    west_salt = struct.unpack_from('<I', balcony, 20)[0] ^ 0xA5D96CB7

    west_by_residue = {}
    for west in range(65536):
        residue = rotate(seal_word(west ^ west_salt), 11, 32) & mask
        west_by_residue.setdefault(residue, []).append(west)
    for east in range(65536):
        residue = seal_word(east ^ east_salt)
        for west in west_by_residue.get((target - residue) & mask, ()):
            yield east | (west << 16)


def recover_profile(profile):
    porch, landing, balcony = profile['constants']
    secret = recover_register(profile)
    found = []
    for pair in candidate_pairs(profile):
        target = restore_target(profile, pair, secret)
        after_west = native_layer(target, balcony, 0x59, True)
        before_west = virtual_layer(after_west, schedule(profile, pair, 1, secret), True, pair >> 16, profile['version'])
        after_east = native_layer(before_west, landing, 0x37, True)
        first = virtual_layer(after_east, schedule(profile, pair, 0, secret), True, pair & 0xFFFF, profile['version'])
        if lane_pair(first) != pair or register_key(first) != secret:
            continue
        phrase = native_layer(first, porch, 0x13, True)
        if not all(33 <= byte <= 126 for byte in phrase):
            continue
        if hashlib.sha256(phrase).digest() == profile['digest']:
            found.append(phrase)
    if len(found) != 1:
        raise ValueError('complementary seal search did not recover one ticket')
    phrase = found[0]
    stages = forward(phrase, profile)
    if stages[-1] != restore_target(profile, lane_pair(stages[0]), secret):
        raise ValueError('inverse/forward disagreement')
    return phrase, open_flag(phrase, stages, profile), stages

def solve(executable):
    return recover_profile(parse(executable))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('exe', nargs='?', type=Path,
                        default=Path(__file__).resolve().parents[1] / 'player' / 'heaven.exe')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    phrase, flag, states = solve(args.exe)
    if args.json:
        print(json.dumps(dict(phrase=phrase.decode(), flag=flag.decode(),
                             states=[s.hex() for s in states]), indent=2))
    else:
        print(phrase.decode('ascii'))
        print(flag.decode('ascii'))


if __name__ == '__main__':
    main()
