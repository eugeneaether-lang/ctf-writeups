"""Read-only wiki. The files in writeups/ are the only source of content."""
import os
import re
import sys
from contextlib import suppress
from functools import cache
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

from flask import Flask, abort, jsonify, make_response, render_template, request, send_file, url_for
from markdown_it import MarkdownIt
from markdown_it.token import Token
from PIL import Image
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound
from waitress import serve

app = Flask(__name__)
app.json.ensure_ascii = False
ROOT = Path(__file__).resolve().parents[1] / "writeups"
OWNER, PROJECT = os.environ.get("GITHUB_REPOSITORY", "kotru21/ctf-writeups").split("/")
REPO = f"https://github.com/{OWNER}/{PROJECT}"
PLATFORM = "https://bsuirctf.by/"
SITE = "BSUIR CTF"
THEME = "#060912"
app.jinja_env.globals.update(site=SITE, event=f"{SITE} 2026", theme=THEME)


@app.template_global()
def asset(filename):
    """Invalidate cached styles and scripts only when the file changes."""
    version = sha256((Path(app.static_folder) / filename).read_bytes()).hexdigest()[:12]
    return url_for("static", filename=filename) + "?v=" + version


@cache
def static_size(path):
    with Image.open(path) as image:
        return image.size


@app.template_global()
def responsive_image(filename):
    """Read dimensions once, but resolve URLs under the current wiki prefix."""
    root = Path(app.static_folder)
    original = root / filename
    width, height = static_size(original)
    src = url_for("static", filename=filename)
    sources = {width: src}
    for path in (root / "responsive").glob(f"{original.stem}-*{original.suffix}"):
        w, _ = static_size(path)
        sources[w] = url_for("static", filename=path.relative_to(root).as_posix())
    return dict(src=src, width=width, height=height,
                srcset=", ".join(f"{url} {w}w" for w, url in sorted(sources.items())))


def children(folder):
    return sorted((p for p in folder.iterdir() if not p.name.startswith(".")
                   and not p.is_symlink()), key=lambda p: p.name.casefold())


def index(folder):
    """README links provide optional display names and ordering, never file paths to serve."""
    path = folder / "README.md"
    text = path.read_text("utf-8-sig", errors="replace") if path.is_file() and not path.is_symlink() else ""
    links = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", text)
    labels = {}
    for title, url in links:
        key = unquote(url).removeprefix("./")
        labels.setdefault(re.sub(r"/(?:README|WRITEUP)\.md$", "", key, flags=re.I), title)
    return text, labels


def priority(path):
    name = path.name.lower()
    if name == "writeup.md":
        return 0
    if name.endswith(".pdf"):
        return 1 if name.startswith("writeup") else 2
    return 3 if name == "readme.md" else 4


def documents(folder):
    # Each task has one primary document and may keep its original PDF.
    for path in children(folder):
        if path.is_dir():
            files = [p for p in children(path) if p.is_file() and p.suffix.lower() in (".md", ".pdf")]
            if files:
                files.sort(key=priority)
                original = next((p for p in files if p.suffix.lower() == ".pdf"), None)
                yield path.name, files[0], original
        elif path.name.lower() != "readme.md" and path.suffix.lower() in (".md", ".pdf"):
            yield path.name, path, path if path.suffix.lower() == ".pdf" else None


def source_index():
    """Match challenges/<category>/<level>/<code>-<name> without guessing between duplicates."""
    sources = {}
    for task in (ROOT.parent / "challenges").glob("*/*/*"):
        if not task.is_dir() or task.resolve() != task:
            continue
        category = task.parent.parent.name.casefold()
        name = task.name.casefold()
        code = name.partition("-")[0]
        keys = {name, code} if re.fullmatch(r"[a-z]\d+", code) else {name}
        url = f"{REPO}/tree/main/{quote(task.relative_to(ROOT.parent).as_posix())}"
        for key in keys:
            pair = (category, key)
            sources[pair] = None if pair in sources else url
    return sources


def catalog():
    _, names = index(ROOT)
    sources = source_index()
    groups = {}
    positions = {name: i for i, name in enumerate(names)}
    folders = (p for p in children(ROOT) if p.is_dir())
    for folder in sorted(folders, key=lambda p: positions.get(p.name, len(names))):
        text, labels = index(folder)
        heading = names.get(folder.name) or (text.split("\n")[0].lstrip("# ") or folder.name)
        parts = re.split(" [·—] ", heading)
        name, venue = parts[-1], " — ".join(parts[:-1])
        items = []
        for key, path, original in documents(folder):
            code = path.stem.upper() if re.fullmatch(r"[a-zA-Z]\d+", path.stem) else ""
            title = path.stem if path.name == key else key
            source = sources.get((name.casefold(), title.casefold()))
            if path.suffix.lower() == ".md":
                with path.open(encoding="utf-8-sig", errors="replace") as f:
                    line = f.readline().strip()
                    if line.startswith("# "):
                        title = line[2:]
            items.append(dict(id=path.relative_to(ROOT).as_posix(), file=path, key=key,
                              title=labels.get(key, title), alias=title, code=code, source=source,
                              pdf=path == original,
                              pdf_id=original.relative_to(ROOT).as_posix() if original else None))
        if items or "Внешние сервисы" in text:
            order = {key: i for i, key in enumerate(labels)}
            items.sort(key=lambda item: order.get(item["key"], len(order)))
            groups[folder.name] = dict(name=name, venue=venue, docs=items)
    return groups


def colorize(code, lang, _):
    try:
        return highlight(code, get_lexer_by_name(lang), HtmlFormatter(nowrap=True))
    except ClassNotFound:
        return ""  # markdown-it escapes unhighlighted code


md = MarkdownIt("commonmark", {"html": False, "highlight": colorize}).enable(["table", "strikethrough"])


def image_path(key):
    path = ROOT / key
    if (path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}
            and not any(p.startswith(".") for p in Path(key).parts)
            and path.is_relative_to(ROOT) and path.resolve() == path and path.is_file()):
        return path


def article_image(token, image, key):
    url = url_for("image", key=key)
    image.attrSet("src", url)
    path = image_path(key)
    if path:
        # Keep the article readable even when this Pillow build lacks a codec.
        with suppress(OSError, Image.DecompressionBombError), Image.open(path) as picture:
            scale = 2 if path.stem.endswith("@2x") else 1
            image.attrSet("width", round(picture.width / scale))
            image.attrSet("height", round(picture.height / scale))
    # A standalone screenshot can open full-size. Preserve authored links and inline images.
    if len(token.children) == 1:
        attrs = {"href": url, "target": "_blank", "rel": "noopener", "class": "full-image"}
        token.children = [Token("link_open", "a", 1, attrs), image, Token("link_close", "a", -1)]


def article(doc, groups):
    tokens = md.parse(doc["file"].read_text("utf-8-sig", errors="replace"))
    pages = {}
    for group in groups.values():
        for item in group["docs"]:
            pages[item["id"]] = "read"
            if item["pdf_id"] and not item["pdf"]:
                pages[item["pdf_id"]] = "pdf"
    toc = []
    for i, token in enumerate(tokens):
        if token.type == "heading_open" and token.tag == "h2":
            anchor = f"section-{len(toc) + 1}"
            token.attrSet("id", anchor)
            label = md.renderer.renderInlineAsText(tokens[i + 1].children, md.options, {})
            toc.append((anchor, label))
        for link in token.children or []:
            attr = "src" if link.type == "image" else "href"
            if attr == "src":
                link.attrSet("loading", "lazy")
                link.attrSet("decoding", "async")
            url = link.attrGet(attr)
            if url and not url.startswith("#") and not urlsplit(url).scheme:
                target = urljoin("writeups/" + quote(doc["id"]), url)
                key = unquote(urlsplit(target).path).removeprefix("writeups/")
                if target.startswith("writeups/") and attr == "src":
                    article_image(token, link, key)
                elif target.startswith("writeups/") and key in pages:
                    link.attrSet(attr, url_for(pages[key], key=key, _anchor=urlsplit(url).fragment or None))
                else:
                    kind = "raw" if attr == "src" else "blob"
                    link.attrSet(attr, f"{REPO}/{kind}/main/{target}")
    return md.renderer.render(tokens, md.options, {}), toc


@app.get("/images/<path:key>")
def image(key):
    path = image_path(key)
    if not path:
        abort(404)
    return send_file(path)


@app.template_filter()
def plural(n, forms="райтап райтапа райтапов"):
    units = n % 10 if not 11 <= n % 100 <= 14 else 0
    return f'{n} {forms.split()[0 if units == 1 else 1 if 2 <= units <= 4 else 2]}'


@app.get("/")
@app.get("/<any(list,saved):view>/")
@app.get("/category/<category>/")
def home(category=None, view=None):
    groups = catalog()
    section = category
    if section and section not in groups:
        abort(404)
    response = make_response(render_template("home.html", groups=groups, section=section,
        total=sum(len(g["docs"]) for g in groups.values()), view=view,
        repo=REPO, platform=PLATFORM))
    response.add_etag()
    return response.make_conditional(request)


@app.get("/read/<path:key>/")
def read(key):
    groups = catalog()
    section = key.split("/")[0]
    docs = groups.get(section, {}).get("docs", [])
    doc = next((d for d in docs if key in (d["id"], d["pdf_id"])), None)
    if not doc:
        abort(404)
    if key != doc["id"]:
        return render_template("moved.html", doc=doc)
    body, toc = ("", []) if doc["pdf"] else article(doc, groups)
    return render_template("read.html", group=groups[section], section=section, doc=doc,
        body=body, toc=toc, repo=REPO, platform=PLATFORM)


@app.get("/pdf/<path:key>")
def pdf(key):
    group = catalog().get(key.split("/")[0], {})
    for doc in group.get("docs", []):
        if doc["pdf_id"] == key:
            return send_file(ROOT / doc["pdf_id"], mimetype="application/pdf")
    abort(404)


@app.get("/site.webmanifest")
def manifest():
    home = url_for("home")
    response = jsonify(
        name=f"Библиотека райтапов — {SITE}", short_name=SITE, lang="ru",
        id=home, start_url=home, scope=home, display="standalone",
        background_color=THEME, theme_color=THEME,
        icons=[dict(src=url_for("static", filename=f"brand/icon-{size}.png"),
                    sizes=f"{size}x{size}", type="image/png") for size in (192, 512)])
    response.mimetype = "application/manifest+json"
    return response


@app.get("/sitemap.xml")
def sitemap():
    urls = [url_for("home", _external=True), url_for("home", view="list", _external=True)]
    for category, group in catalog().items():
        if group["docs"]:
            urls.append(url_for("home", category=category, _external=True))
            urls.extend(url_for("read", key=doc["id"], _external=True) for doc in group["docs"])
    return app.response_class(render_template("sitemap.xml", urls=urls), mimetype="application/xml")


if __name__ == "__main__":
    if "--pages" in sys.argv:
        from flask_frozen import Freezer

        base_url = os.environ.get("PAGES_URL", f"https://{OWNER.lower()}.github.io/{PROJECT}/")
        app.config.update(FREEZER_BASE_URL=base_url.rstrip("/") + "/",
                          FREEZER_DESTINATION=ROOT.parent / "scratch/pages" / PROJECT)
        freezer = Freezer(app)

        @freezer.register_generator
        def previous_links():
            # Old /read/ links are no longer reachable from the catalog.
            for group in catalog().values():
                for doc in group["docs"]:
                    if doc["pdf_id"] and not doc["pdf"]:
                        yield "read", {"key": doc["pdf_id"]}

        freezer.freeze()
    else:
        serve(app, host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8000")))
