#!/usr/bin/env python3
"""Reconstruct shift 214 using the public archive and the operator's forms."""
import argparse
import json
from copy import deepcopy
from html.parser import HTMLParser
from http.cookiejar import CookieJar
from urllib.parse import urlencode
from urllib.request import HTTPCookieProcessor, build_opener


class DeskPage(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.token = None
        self.code = None
        self.in_output = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "input" and fields.get("name") == "_token":
            self.token = fields["value"]
        if tag == "output":
            self.in_output = True

    def handle_endtag(self, tag):
        if tag == "output":
            self.in_output = False

    def handle_data(self, data):
        if self.in_output:
            self.code = data.strip()


def reconstruct(archive):
    journal = archive["journal"]
    for snapshot, copy in archive["snapshots"].items():
        if set(copy["rows"]) == set(archive["closing"]):
            break
    else:
        raise ValueError("No snapshot contains both physical safes")
    rows = deepcopy(copy["rows"])
    index = {row["address"]: plate for plate, row in rows.items()}
    seen = {row["head"] for row in rows.values()}
    steps = []

    def visit(ref):
        if ref is None or ref in seen:
            return
        event = journal[ref]
        visit(event["previous"])
        visit(event["witness"])
        steps.append(ref)
        seen.add(ref)

    for ref in archive["closing"].values():
        visit(ref)

    incident = None
    for ref in steps:
        event = journal[ref]
        plate, kind, value = event["plate"], event["kind"], event["value"]
        row = rows[plate]
        if kind == "address":
            if index.get(row["address"]) == plate:
                del index[row["address"]]
            if value in index and index[value] != plate:
                incident = ref
            index[value] = plate
            row["address"] = value
        elif kind == "keys":
            row["keys"] += value
        elif kind in ("receipt", "seal"):
            row[kind] = value

    if incident is None:
        raise ValueError("The confirmed journal did not reproduce the discrepancy")
    form = {"action": "close", "incident": incident}
    for plate, row in rows.items():
        address = archive["plan"][plate]
        assert row["receipt"] in archive["receipts"] and row["keys"] == archive["inventory"][address]
        line = {"plate": plate, "address": address, "seal": row["seal"], "keys": row["keys"]}
        for field, value in line.items():
            form[f"receipts[{row['receipt']}][{field}]"] = value
    return snapshot, steps, form


def solve(base):
    browser = build_opener(HTTPCookieProcessor(CookieJar()))
    desk = base.rstrip("/") + "/shift"
    with browser.open(desk + "?tab=restore", timeout=15) as response:
        page = DeskPage(response.read().decode())
    with browser.open(desk + "/archive", timeout=15) as response:
        archive = json.load(response)
    snapshot, steps, close = reconstruct(archive)
    actions = [{"action": "start", "snapshot": snapshot}]
    actions.extend({"action": "apply", "document": ref} for ref in steps)
    for action in [*actions, close]:
        if not page.token:
            raise ValueError("The desk did not issue a form token")
        data = urlencode(dict(action, _token=page.token)).encode()
        with browser.open(desk, data, timeout=15) as response:
            page = DeskPage(response.read().decode())
    if not page.code:
        raise ValueError("The closing statement was not signed")
    return page.code


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base_url")
    print(solve(parser.parse_args().base_url))
