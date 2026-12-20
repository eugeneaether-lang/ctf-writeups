import socket
import string
import sys

ALPHABET = string.ascii_lowercase


def recv_msg(sock, buf):
    while True:
        line, sep, buf = buf.partition(b"\n")
        if not sep:
            chunk = sock.recv(4096)
            if not chunk:
                raise ConnectionError("closed")
            buf = line + chunk
            continue
        text = line.decode("latin1")
        if not text.startswith("tick="):
            raise ConnectionError("bad banner")
        body = []
        while True:
            nxt, sep, buf = buf.partition(b"\n")
            if not sep:
                chunk = sock.recv(4096)
                if not chunk:
                    raise ConnectionError("closed")
                buf = nxt + chunk
                continue
            row = nxt.decode("latin1")
            if row == ">":
                return text, "".join(body), buf
            body.append(row + "\n")


def tick_of(header):
    parts = header.split()
    num = int(parts[0].split("=", 1)[1])
    left = int(parts[1].split("=", 1)[1])
    return num, left


def table_from_reply(blob):
    line = "".join(blob.split())
    if len(line) != 26 or len(set(line)) != 26:
        return None
    if any(ch not in ALPHABET for ch in line):
        return None
    return dict(zip(ALPHABET, line))


def encode(cmd, table):
    inv = {dst: src for src, dst in table.items()}
    out = []
    for ch in cmd:
        low = ch.lower()
        if low in inv:
            typed = inv[low]
            out.append(typed.upper() if ch.isupper() else typed)
        else:
            out.append(ch)
    return "".join(out)


def unmap(text, table):
    inv = {dst: src for src, dst in table.items()}
    out = []
    for ch in text:
        low = ch.lower()
        if low in inv:
            orig = inv[low]
            out.append(orig.upper() if ch.isupper() else orig)
        else:
            out.append(ch)
    return "".join(out)


def parse_od(blob):
    vals = []
    for line in blob.splitlines():
        parts = line.split()
        if not parts or parts[0] == "*":
            return None
        if len(parts) < 2:
            continue
        try:
            vals.extend(int(x) for x in parts[1:])
        except ValueError:
            return None
    if not vals or vals[0] != 0xFF or vals[1] != 0xD8:
        return None
    return bytes(v & 0xFF for v in vals)


def find_jpg(listing):
    folder = ""
    found = ""
    for row in listing.splitlines():
        name = row.strip()
        if not name:
            continue
        if name.endswith(":"):
            folder = name[:-1]
            if folder == ".":
                folder = ""
            continue
        if name.endswith(".jpg"):
            prefix = folder[2:] if folder.startswith("./") else folder
            found = name if not prefix else prefix + "/" + name
    return found


def parse_args(argv):
    host = "127.0.0.1"
    port = 2323
    out_path = "flag.jpg"

    if len(argv) > 1:
        target = argv[1]
        if "://" in target:
            target = target.split("://", 1)[1].rstrip("/")
        if ":" in target:
            name, port_text = target.rsplit(":", 1)
            if port_text.isdigit():
                host = name
                port = int(port_text)
                if len(argv) > 2:
                    out_path = argv[2]
            else:
                host = target
                if len(argv) > 2 and argv[2].isdigit() and len(argv) > 3:
                    port = int(argv[2])
                    out_path = argv[3]
                elif len(argv) > 2:
                    out_path = argv[2]
        else:
            host = target
            if len(argv) > 2 and argv[2].isdigit() and len(argv) > 3:
                port = int(argv[2])
                out_path = argv[3]
            elif len(argv) > 2 and argv[2].isdigit():
                port = int(argv[2])
            elif len(argv) > 2:
                out_path = argv[2]

    return host, port, out_path


def main():
    host, port, out_path = parse_args(sys.argv)
    sock = socket.create_connection((host, port), timeout=10)
    sock.settimeout(60)
    header, _banner, buf = recv_msg(sock, b"")
    seen, _left = tick_of(header)

    def ask(cmd):
        nonlocal buf, seen
        sock.sendall(cmd.encode("latin1") + b"\n")
        header, blob, buf = recv_msg(sock, buf)
        tick, _left = tick_of(header)
        if tick != seen:
            raise RuntimeError("tick rolled")
        return blob

    for _ in range(4):
        try:
            table = table_from_reply(ask(ALPHABET))
            if not table:
                continue
            listing = unmap(ask(encode("ls -R", table)), table)
            name = find_jpg(listing)
            if not name:
                continue
            raw = parse_od(ask(encode(f"od -v -tu1 {name}", table)))
            if not raw:
                continue
            with open(out_path, "wb") as handle:
                handle.write(raw)
            print(out_path)
            return
        except RuntimeError:
            header, _banner, buf = recv_msg(sock, b"")
            seen, _left = tick_of(header)
            continue
    print("no picture", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
