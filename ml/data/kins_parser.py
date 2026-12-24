"""Public Kins movie catalogue -> JSON, compatible with kinocheck_parser.py.

Python 3.10+; pip install httpx lxml
Run only after checking terms and obtaining any required permission.
No login, private endpoints, bypasses, or requests to external streaming sites.
"""
import argparse
import hashlib
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import httpx
from lxml import html

BASE = "https://kins.ru"
AGENT = "CineMatch-Education/1.0"
VERSION = 1


def write_json(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def valid_url(url):
    try:
        p = urlsplit(url)
        return p.scheme in ("https", "http") and bool(p.hostname) and not p.username and not p.password
    except (ValueError, TypeError):
        return False


def local(url):
    return valid_url(url) and urlsplit(url).netloc == "kins.ru" and urlsplit(url).scheme == "https"


def path_url(href, base=BASE):
    u = urljoin(base, href or "")
    return u.split("#", 1)[0] if local(u) else None


def film_url(href, base=BASE):
    u = path_url(href, base)
    if not u or not re.fullmatch(r"/film/[^/]+/?", urlsplit(u).path):
        return None
    return BASE + urlsplit(u).path.rstrip("/")


def node_text(node):
    return " ".join(node.text_content().split()) if node is not None else ""


def class_nodes(node, name):
    return node.xpath(".//*[contains(concat(' ', normalize-space(@class), ' '), ' " + name + " ')]")


def first_text(node, name):
    return next((node_text(n) for n in class_nodes(node, name) if node_text(n)), None)


def graph(data):
    if isinstance(data, list):
        for item in data:
            yield from graph(item)
    elif isinstance(data, dict):
        yield data
        yield from graph(data.get("@graph", []))


def year_value(value):
    m = re.match(r"^(\d{4})(?:$|[-/])", str(value or ""))
    return int(m[1]) if m and 1880 <= int(m[1]) <= 2100 else None


def price_value(value):
    try:
        return float(value.replace(",", "."))
    except (ValueError, AttributeError):
        return None


def parse_movie(page, url):
    root = html.fromstring(page)
    movie = None
    for script in root.xpath("//script[@type='application/ld+json']"):
        try:
            for obj in graph(json.loads(script.text or "")):
                types = obj.get("@type", [])
                if types == "Movie" or isinstance(types, list) and "Movie" in types:
                    if obj.get("name"):
                        movie = obj
                        break
        except (ValueError, TypeError):
            pass
        if movie:
            break
    if not movie:
        raise ValueError("Movie JSON-LD not found")
    year = year_value(movie.get("datePublished"))
    if not year:
        title = root.xpath("string(//title)")
        match = re.search(r"\((\d{4})\)\s*(?:[—–|–-]|$)", title)
        year = year_value(match[1]) if match else None
    if not year:
        match = re.search(r"-(\d{4})/?$", urlsplit(url).path)
        year = year_value(match[1]) if match else None
    image = movie.get("image")
    if isinstance(image, list):
        image = image[0] if image else None
    if isinstance(image, dict):
        image = image.get("url") or image.get("contentUrl")
    if not isinstance(image, str) or not image:
        image = root.xpath("string(//meta[@property='og:image']/@content)")
    poster = urljoin(url, image) if image else None
    duration = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", movie.get("duration") or "")
    minutes = (int(duration[1] or 0) * 60 + int(duration[2] or 0)) if duration else None
    genres = movie.get("genre") or []
    names = movie.get("alternateName")
    aliases = names if isinstance(names, list) else [names] if names else []
    rating = movie.get("aggregateRating") or {}
    if not isinstance(rating, dict):
        rating = {}
    links, missing = [], []
    now = datetime.now(timezone.utc).isoformat()
    panels = root.xpath("//*[@data-watch-panel='online']")
    for panel in panels:
        for row in panel.xpath(".//*[@data-offer-row]"):
            code = row.get("data-offer-provider")
            anchors = [a for a in row.xpath(".//a[@href]")
                       if ("watch-offered" in (a.get("class") or "").split()
                           or "watch-option" in (a.get("class") or "").split()
                           or re.fullmatch(r"/go/[\w-]+/?", urlsplit(urljoin(url, a.get("href"))).path)
                           or (a.get("aria-label") or "").startswith("Смотреть сейчас:"))]
            name = first_text(row, "watch-provider-name") or code or "Unknown"
            kind = row.get("data-price-kind")
            amount = price_value(row.get("data-price-monthly"))
            offer = {
                "provider": name, "provider_code": code,
                "country": row.get("data-offer-country"),
                "access_type": row.get("data-offer-access") or "unknown",
                "additional_access": row.get("data-offer-additional-access"),
                "price_kind": kind,
                "price": amount if kind in ("item", "free") else None,
                "subscription_price_monthly": amount if kind in ("reference", "subscription") else None,
                "currency": row.get("data-price-currency"),
                "price_text": first_text(row, "watch-price"),
                "last_checked_at": None, "collected_at": now
            }
            if not anchors:
                missing.append(offer)
            for a in anchors:
                target = urljoin(url, a.get("href"))
                if not valid_url(target):
                    continue
                link = dict(offer)
                link["provider"] = first_text(a, "watch-provider-name") or name
                if local(target) and re.fullmatch(r"/go/[\w-]+/?", urlsplit(target).path):
                    link.update(url=None, redirect_url=target, link_status="pending")
                elif not local(target):
                    link.update(url=target, redirect_url=None, link_status="direct")
                else:
                    continue
                links.append(link)
    ids = root.xpath("//form[@data-title-id]/@data-title-id")
    return {
        "source": "kins", "source_url": url, "source_id": ids[0] if ids else movie.get("@id"),
        "title": movie["name"], "original_title": aliases[0] if aliases else None,
        "title_aliases": aliases, "year": year,
        "genres": genres if isinstance(genres, list) else [genres],
        "description": movie.get("description"), "poster_url": poster if valid_url(poster) else None,
        "external_rating": rating.get("ratingValue") if str(rating.get("bestRating", "")) == "10" else None,
        "ratings": {"kins": rating} if rating else None, "duration_minutes": minutes,
        "watch_links": links, "offers_without_link": missing,
        "online_panel_found": bool(panels), "parser_version": VERSION
    }


class StopCrawl(Exception):
    pass


class Client:
    def __init__(self, delay):
        self.delay = delay
        self.last = 0
        self.robots = None
        self.session = httpx.Client(headers={"User-Agent": AGENT}, timeout=30, follow_redirects=False)
        r = self.get(BASE + "/robots.txt")
        if r.status_code != 200:
            raise StopCrawl("Cannot verify robots.txt")
        self.robots = RobotFileParser()
        self.robots.parse(r.text.splitlines())
        self.delay = max(delay, self.robots.crawl_delay(AGENT) or 0)
        rate = self.robots.request_rate(AGENT)
        if rate and rate.requests:
            self.delay = max(self.delay, rate.seconds / rate.requests)

    def get(self, url, redirect=False):
        if not local(url):
            raise StopCrawl(f"Not a permitted Kins URL: {url}")
        if self.robots and not self.robots.can_fetch(AGENT, url):
            raise StopCrawl(f"Disallowed by robots.txt: {url}")
        time.sleep(max(0, self.delay - (time.monotonic() - self.last)))
        try:
            r = self.session.get(url)
        except httpx.RequestError as exc:
            raise StopCrawl(f"Network error: {exc}") from exc
        finally:
            self.last = time.monotonic()
        if r.status_code in (401, 403, 429, 503) or r.status_code >= 500:
            raise StopCrawl(f"HTTP {r.status_code}: {url}; Retry-After={r.headers.get('Retry-After')}")
        if not redirect and 300 <= r.status_code < 400:
            target = urljoin(url, r.headers.get("location", ""))
            # A public catalogue may normalize a trailing slash. Never follow other redirects.
            if local(target) and urlsplit(target).path.rstrip("/") == urlsplit(url).path.rstrip("/") and urlsplit(target).query == urlsplit(url).query and target != url:
                time.sleep(self.delay)
                r = self.session.get(target)
                self.last = time.monotonic()
                if r.status_code in (401, 403, 429) or r.status_code >= 500:
                    raise StopCrawl(f"HTTP {r.status_code}: {target}")
            if r.status_code != 200:
                raise StopCrawl(f"Unexpected redirect/status {r.status_code}: {url}")
        return r


def catalogue_links(page, url):
    root = html.fromstring(page)
    urls = list(dict.fromkeys(u for a in root.xpath("//a[@href]") if (u := film_url(a.get("href"), url))))
    next_url = None
    for a in root.xpath("//a[@href]"):
        if "показать ещё" in node_text(a).casefold().replace("еще", "ещё") or a.get("rel") == "next":
            target = path_url(a.get("href"), url)
            if target and urlsplit(target).path.rstrip("/") == urlsplit(url).path.rstrip("/") and target != url:
                next_url = target
                break
    return urls, next_url


def discover(client, args, state, state_path):
    if args.film_url:
        for href in args.film_url:
            u = film_url(href)
            if not u:
                raise ValueError(f"Bad film URL: {href}")
            if u not in state["urls"]:
                state["urls"].append(u)
        write_json(state_path, state)
        return
    cats = []
    if args.catalog in ("providers", "both"):
        r = client.get(BASE + "/streaming/")
        if r.status_code != 200:
            raise StopCrawl(f"Streaming catalogue HTTP {r.status_code}")
        root = html.fromstring(r.text)
        for href in root.xpath("//a/@href"):
            u = path_url(href)
            if u and re.fullmatch(r"/streaming/[^/]+/?", urlsplit(u).path):
                u = BASE + urlsplit(u).path.rstrip("/") + "/"
                if u not in cats and (not args.provider or urlsplit(u).path.strip("/").split("/")[-1] in args.provider):
                    cats.append(u)
        if not cats:
            raise StopCrawl("No provider catalogues found; check /streaming/ or --provider")
    if args.catalog in ("movies", "both"):
        cats.append(BASE + "/movies")
    print("Catalogues:", *cats, sep="\n", flush=True)
    known = set(state["urls"])
    # Round-robin: collect the first page of every provider before the second.
    for cat in cats:
        state["catalogues"].setdefault(cat, {"next": cat, "visited": []})
    while True:
        advanced = False
        for cat in cats:
            s = state["catalogues"][cat]
            u = s["next"]
            if not u or u in s["visited"] or args.max_pages and len(s["visited"]) >= args.max_pages:
                continue
            r = client.get(u)

            if r.status_code == 404:
                print(f"Catalogue page not found: {u}", flush=True)
                s["next"] = None
                write_json(state_path, state)
                continue

            if r.status_code != 200:
                raise StopCrawl(f"Catalogue HTTP {r.status_code}: {u}")
            urls, nxt = catalogue_links(r.text, u)
            if not urls:
                print("No film cards found:", u, flush=True)
            new = [x for x in urls if x not in known]
            known.update(new)
            state["urls"].extend(new)
            s["visited"].append(u)
            s["next"] = nxt if urls and nxt not in s["visited"] else None
            write_json(state_path, state)
            print(f"{u}: {len(urls)} films, +{len(new)} new; total {len(known)}", flush=True)
            advanced = True
        if not advanced:
            break


def resolve_links(client, record, redirects, redirect_path):
    for link in record["watch_links"]:
        u = link.get("redirect_url")
        if not u or link.get("url"):
            continue
        if u not in redirects:
            r = client.get(u, redirect=True)
            dest = urljoin(u, r.headers.get("location", ""))
            if 300 <= r.status_code < 400 and valid_url(dest) and not local(dest):
                redirects[u] = dest
                write_json(redirect_path, redirects)
            else:
                print(f"Unresolved offer: {u} HTTP {r.status_code}", flush=True)
        if u in redirects:
            link.update(url=redirects[u], link_status="resolved")
        else:
            link["link_status"] = "unresolved"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--permission-confirmed", action="store_true")
    p.add_argument("--limit", type=int, default=10, help="New or incomplete records per run; 0 = all discovered")
    p.add_argument("--max-pages", type=int, default=1, help="Total pages per catalogue, including cached pages; 0 = all")
    p.add_argument("--catalog", choices=["providers", "movies", "both"], default="providers")
    p.add_argument("--provider", action="append", help="Provider slug, repeatable, e.g. --provider ivi")
    p.add_argument("--film-url", action="append", help="Explicit film URL, repeatable; skips catalogue discovery")
    p.add_argument("--delay", type=float, default=3)
    p.add_argument("--out", type=Path, default=Path("kins_data"))
    p.add_argument("--discover-only", action="store_true")
    p.add_argument("--skip-discovery", action="store_true")
    p.add_argument("--no-resolve", action="store_true", help="Collect metadata now and resolve /go links on a later run")
    p.add_argument("--refresh", action="store_true", help="Revisit cached cards and reset redirect cache")
    p.add_argument("--rediscover", action="store_true", help="Restart catalogue pagination; retains known film URLs")
    args = p.parse_args()
    if not args.permission_confirmed:
        p.error("Check terms and obtain required permission, then pass --permission-confirmed.")
    if args.delay < 3 or args.limit < 0 or args.max_pages < 0:
        p.error("delay >= 3, limit >= 0, max-pages >= 0")
    args.out.mkdir(parents=True, exist_ok=True)
    cache = args.out / "records"
    cache.mkdir(exist_ok=True)
    state_path = args.out / "discovery.json"
    redirect_path = args.out / "redirects.json"
    state = read_json(state_path, {"urls": [], "catalogues": {}})
    redirects = {} if args.refresh else read_json(redirect_path, {})
    if args.refresh:
        write_json(redirect_path, redirects)
    if args.rediscover:
        state["catalogues"] = {}
        write_json(state_path, state)
    def export():
        records = [read_json(f, None) for f in sorted(cache.glob("*.json"))]
        write_json(args.out / "movies.json", records)
        total = sum(bool(l.get("url")) for r in records for l in r["watch_links"])
        pending = sum(not l.get("url") for r in records for l in r["watch_links"])
        missing = sum(len(r.get("offers_without_link", [])) for r in records)
        print(f"Saved {len(records)} movies; {total} direct links; {pending} unresolved redirects; {missing} offers without link -> {args.out / 'movies.json'}", flush=True)

    try:
        client = Client(args.delay)
        if not args.skip_discovery:
            discover(client, args, state, state_path)
        if args.discover_only:
            return
        urls = [film_url(u) for u in args.film_url] if args.film_url else state["urls"]
        count = 0
        for u in urls:
            f = cache / (hashlib.sha256(u.encode()).hexdigest() + ".json")
            record = read_json(f, None)
            incomplete = record and any(not l.get("url") for l in record["watch_links"])
            if record and not args.refresh and record.get("parser_version") == VERSION and (args.no_resolve or not incomplete):
                continue
            if args.limit and count >= args.limit:
                break
            count += 1
            if not record or args.refresh or record.get("parser_version") != VERSION:
                r = client.get(u)
                if r.status_code != 200:
                    print(f"Card HTTP {r.status_code}: {u}", flush=True)
                    continue
                try:
                    record = parse_movie(r.text, u)
                except ValueError as exc:
                    print(f"Parse error: {u}: {exc}", flush=True)
                    with (args.out / "errors.log").open("a", encoding="utf-8") as log:
                        log.write(f"{u}\t{exc}\n")
                    continue
                write_json(f, record)
            if not args.no_resolve:
                try:
                    resolve_links(client, record, redirects, redirect_path)
                finally:
                    write_json(f, record)
            print(f"{count}: {record['title']} ({record['year']}) — {sum(bool(l.get('url')) for l in record['watch_links'])}/{len(record['watch_links'])} links; foreign rows included", flush=True)
    except (StopCrawl, httpx.RequestError, KeyboardInterrupt) as exc:
        print(f"Stopped: {exc or 'Ctrl+C'}. Progress saved; resume with the same command.", flush=True)
    finally:
        export()


if __name__ == "__main__":
    main()
