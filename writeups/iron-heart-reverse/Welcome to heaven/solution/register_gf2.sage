# Profile file offset 0xEC00. Rows already masked with (1<<44)-1.
# Observation bit has the known (row >> 61) XOR removed.
rows = [
    0xeb61de9d0fb,
    0xdba7d2490ae,
    0x453234d1551,
    0x07fa86895e1,
    0xbd5b490bec2,
    0xc31970d391d,
    0x20c275f4da4,
    0xb52d7f6cf54,
    0x38c9632fb32,
    0xec0c7beefb0,
    0xeb4576124e7,
    0x2f3bb85e5e5,
    0xad55419c0cf,
    0x5421d0bfd91,
    0x51e1b4e4e84,
    0x9ba56801139,
    0x1c0a7630f23,
    0xda60007febf,
    0x037059ac040,
    0x0b2e628c809,
    0xe56e672f74f,
    0x08f7ca4c381,
    0xd71f335a0bd,
    0xdacffc52d53,
    0x3b84191577a,
    0x484a0d20ff2,
    0x9dda5b476e0,
    0xf551e496e78,
    0x3957ece221b,
    0x1401dee899c,
    0x2d1eba735aa,
    0x31cec762fd6,
    0xf81be6de00c,
    0x128a55a1151,
    0x1ae193133d8,
    0x5eff9359c34,
    0xa7403e7a08f,
    0x25c2d8cd917,
    0x3d5f7752f08,
    0x9a7aaf39061,
    0x5b3f9ca311b,
    0xaded36b4541,
    0xc26d463fc07,
    0xd1e0ee8ea08,
    0x4f80077910e,
    0xa606815b14e,
    0x27e5fc0ba5c,
    0x19fa3c6f00e,
    0xa4159e93c1d,
    0x5ca4d94a3b0,
    0xa87d8136440,
    0xc12c479bc04
]
bits = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0]
tail = [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1]
A = matrix(GF(2), 52, 44, [[(r >> j) & 1 for j in range(44)] for r in rows])
b = vector(GF(2), bits)
print(A.nrows(), A.ncols())
print(A.rank())
u = A.solve_right(b)
print(A * u == b)
low = sum(int(u[j]) << j for j in range(44))
print('low', hex(low))

import operator
xor = operator.xor
U32 = (1 << 32) - 1
def rol32(x, n):
    x &= U32
    return ((x << n) | (x >> (32 - n))) & U32
def f(x):
    x &= U32
    a = (xor(x, x >> 16) * 0x7FEB352D) & U32
    c = (xor(a, a >> 15) * 0x846CA68B) & U32
    return xor(c, c >> 16)
target = sum(bit << i for i, bit in enumerate(tail))
found = []
for high in range(1 << 20):
    secret = low | (high << 44)
    lo = secret & U32
    hi = secret >> 32
    fp = f((lo + rol32(hi, 7)) & U32) | (f(xor(hi, rol32(lo, 13))) << 32)
    if (fp & ((1 << 44) - 1)) == target:
        found.append(secret)
print('matches', len(found))
print('unique', len(found) == 1)
if len(found) == 1:
    print('key', format(found[0], '016x'))
