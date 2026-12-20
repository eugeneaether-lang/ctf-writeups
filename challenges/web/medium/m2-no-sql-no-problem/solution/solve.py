#!/usr/bin/env python3
"""Read the central gateway service card through the registry's NoSQL selector."""
import argparse
import json
import re
from http.cookiejar import CookieJar
from urllib.request import HTTPCookieProcessor, Request, build_opener


def solve(base):
    client = build_opener(HTTPCookieProcessor(CookieJar()))

    def post(path, payload):
        request = Request(base + path, json.dumps(payload).encode(),
                          {'Content-Type': 'application/json'}, method='POST')
        with client.open(request, timeout=15) as response:
            return json.load(response)

    post('/api/login', {'username': 'guest', 'password': 'guest'})
    ordinary = post('/api/devices/query', {'kind': 'sensor'})
    if ordinary['count'] != 2 or any('service' in device for device in ordinary['devices']):
        raise RuntimeError('The ordinary registry filter no longer has the expected baseline')
    result = post('/api/devices/query', {'visibility': {'$ne': 'resident'}})
    for device in result['devices']:
        if device['id'] == 'domovoy-core':
            code = device.get('service', {}).get('maintenanceCode', '')
            if re.fullmatch(r'DataCity\{[0-9A-Za-z_]+\}', code):
                return code
    raise RuntimeError('The central gateway service card was not selected')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    print(solve(parser.parse_args().base_url.rstrip('/')))
