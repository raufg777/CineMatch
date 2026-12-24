"""Collect public movie metadata after checking reuse permissions. Python 3.10+."""
import argparse, json, time, hashlib, re, sys
from pathlib import Path
from urllib.parse import urlparse, urljoin
from urllib.robotparser import RobotFileParser
import xml.etree.ElementTree as ET
import requests
from bs4 import BeautifulSoup

BASE = 'https://kinocheck.ru'
AGENT = 'CineMatch-Education/1.0'
HOSTS = {
    'ivi.ru',
    'okko.tv',
    'kion.ru',
    'kinopoisk.ru',
    'wink.ru',
    'start.ru',
    'premier.one',
    'amediateka.ru',
    'kinoflex.ru',
    'tvoe.live'
}

def parse(html, url):
    soup = BeautifulSoup(html, 'html.parser')
    movie = None
    for script in soup.find_all('script', type='application/ld+json'):
        try: data = json.loads(script.get_text())
        except (ValueError, TypeError): continue
        for item in (data if isinstance(data,list) else [data]):
            if isinstance(item,dict) and item.get('@type') == 'Movie': movie = item; break
        if movie: break
    if not movie or not movie.get('name'): raise ValueError('Movie JSON-LD missing')
    # Nuxt payload is a flattened reference table; decode only the public title object.
    extra = {}
    script = soup.find('script', id='__NUXT_DATA__')
    if script:
        try:
            pool = json.loads(script.get_text())
            def resolve(i, seen=frozenset()):
                if type(i) is not int or i < 0 or i >= len(pool) or i in seen: return None
                v = pool[i]; seen = seen | {i}
                if isinstance(v,dict): return {k:resolve(x,seen) for k,x in v.items()}
                if isinstance(v,list):
                    if v and isinstance(v[0],str): return resolve(v[1],seen) if len(v)==2 else None
                    return [resolve(x,seen) for x in v]
                return v
            for i,v in enumerate(pool):
                if isinstance(v,dict) and {'russianTitle','providers','canonicalPath'} <= v.keys():
                    candidate=resolve(i)
                    if candidate.get('russianTitle') == movie['name'] and urlparse(candidate.get('canonicalPath') or '').path == urlparse(url).path: extra=candidate; break
        except (ValueError, TypeError, AttributeError, RecursionError): pass
    providers = [p for p in extra.get('providers',[]) or [] if isinstance(p,dict)]
    by_url = {p.get('watchUrl'):p for p in providers if p.get('watchUrl')}
    links = []
    seen = set()
    def add(target, name, p):
        if not isinstance(target,str): return
        parsed = urlparse(target)
        if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password: return
        if target in seen: return
        host = parsed.hostname
        if not any(host == h or host.endswith('.'+h) for h in HOSTS):
            print(f'Notice: provider {name}: new domain {host}; verify before publishing', file=sys.stderr, flush=True)
        seen.add(target)
        links.append({'provider':name,'url':target,'last_checked_at':p.get('lastCheckedAt'),'access_type':p.get('accessType'),'price':p.get('price'),'currency':p.get('currency')})
    # Prefer explicit available offers in the public Nuxt payload.
    for p in providers:
        if p.get('status') == 'available':
            add(p.get('watchUrl'), p.get('name') or p.get('slug'), p)
    # Supplement with public JSON-LD WatchAction offers.
    for a in movie.get('potentialAction',[]) or []:
        if not isinstance(a,dict) or a.get('@type')!='WatchAction': continue
        target=a.get('target'); offer=a.get('expectsAcceptanceOf') or {}
        if not isinstance(target,str): continue
        p=by_url.get(target,{})
        if p and p.get('status') != 'available': continue
        if offer.get('availability') not in (None,'https://schema.org/InStock','http://schema.org/InStock'): continue
        add(target,p.get('name') or (offer.get('seller') or {}).get('name') or a.get('name'),p)
    year=extra.get('year') or str(movie.get('datePublished',''))[:4]
    genres=movie.get('genre') or []
    return {'source':'kinocheck','source_url':url,'source_id':extra.get('id'),'title':movie['name'],'original_title':extra.get('originalTitle'),'year':int(year) if str(year).isdigit() else None,'genres':genres if isinstance(genres,list) else [genres],'description':extra.get('description') or movie.get('description'),'poster_url':urljoin(BASE,movie['image']) if isinstance(movie.get('image'),str) else None,'external_rating':(movie.get('aggregateRating') or {}).get('ratingValue'),'ratings':extra.get('rating'),'duration_minutes':extra.get('durationMinutes'),'watch_links':links,'parser_version':2}

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--limit',type=int,default=20,help='0 = all movies'); p.add_argument('--delay',type=float,default=3); p.add_argument('--out',type=Path,default=Path('kinocheck_data')); p.add_argument('--permission-confirmed',action='store_true'); p.add_argument('--refresh',action='store_true'); args=p.parse_args()
    if not args.permission_confirmed: p.error('Check site terms and obtain any necessary permission, then use --permission-confirmed')
    if args.limit<0 or args.delay<3: p.error('limit >= 0; delay >= 3 seconds')
    args.out.mkdir(parents=True,exist_ok=True); cache=args.out/'records'; cache.mkdir(exist_ok=True)
    session=requests.Session(); session.headers['User-Agent']=AGENT
    def get(url):
        time.sleep(args.delay); r=session.get(url,timeout=30,allow_redirects=False)
        if r.status_code in (401,403,429,503) or 300<=r.status_code<400: raise SystemExit(f'Stopped: HTTP {r.status_code} {url}; Retry-After={r.headers.get("Retry-After")}')
        r.raise_for_status(); return r
    robots=RobotFileParser(); robots.parse(get(BASE+'/robots.txt').text.splitlines())
    sitemap=BASE+'/sitemap.xml'
    if not robots.can_fetch(AGENT,sitemap): raise SystemExit('Sitemap disallowed')
    root=ET.fromstring(get(sitemap).content)
    urls=list(dict.fromkeys(x.text for x in root.findall('.//{*}loc') if x.text and urlparse(x.text).netloc=='kinocheck.ru' and urlparse(x.text).path.startswith('/title/') and '-movie-' in urlparse(x.text).path))
    if args.limit: urls=urls[:args.limit]
    print(f'Movies selected: {len(urls)}',flush=True)
    def export():
        records=[json.loads(f.read_text(encoding='utf-8')) for f in sorted(cache.glob('*.json'))]
        dest=args.out/'movies.json'; tmp=dest.with_suffix('.tmp'); tmp.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8'); tmp.replace(dest)
        print(f'Saved {len(records)} movies; {sum(len(r["watch_links"]) for r in records)} links: {dest}',flush=True)
    try:
        for n,url in enumerate(urls,1):
            path=cache/(hashlib.sha256(url.encode()).hexdigest()+'.json')
            if path.exists() and not args.refresh:
                try:
                    if json.loads(path.read_text(encoding='utf-8')).get('parser_version') == 2: continue
                except (ValueError, OSError): pass
            if not robots.can_fetch(AGENT,url): print('Disallowed:',url); continue
            try:
                record=parse(get(url).text,url); tmp=path.with_suffix('.tmp'); tmp.write_text(json.dumps(record,ensure_ascii=False),encoding='utf-8'); tmp.replace(path)
                print(f'{n}/{len(urls)} {record["title"]}: {len(record["watch_links"])} links',flush=True)
            except (requests.RequestException,ValueError) as e:
                print('Error:',url,e,flush=True)
                with (args.out/'errors.log').open('a',encoding='utf-8') as f: f.write(f'{url}\t{e}\n')
                if isinstance(e,requests.RequestException): break
    finally: export()

if __name__=='__main__': main()
