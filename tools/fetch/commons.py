# Reference photos of downtown San Miguel from Wikimedia Commons (free licenses), to model the real places by
# their real shapes (the user, 2026-11-29: "algo similar pero correcto"). Only for looking at: they are not put in
# the game. Saves tools/raw/fotos/<name>.jpg (1280 px wide) and tools/raw/fotos/creditos.json (author, license).
# Usage: python tools/fetch/commons.py
import json, os, re, time, urllib.request, urllib.parse

OUT = os.path.join(os.path.dirname(__file__), '..', 'raw', 'fotos')
API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'lluvia-map-tool/1.0 (reference photos for a game map)'}
CATS = ['Catedral San Miguel Arcángel', 'San Miguel train station', 'San Miguel, Buenos Aires']
SKIP = re.compile(r'Interior|Escudo|Ranita|Partido de San Miguel|Joaquin|Residuos|Consultorios|panoramio', re.I)


def open_url(url):
    # Wikimedia asks to go slowly: a pause before each request, and a longer one if it says "too many".
    for wait in (2, 10, 30, 60):
        time.sleep(wait)
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
    raise SystemExit('Wikimedia sigue pidiendo esperar; probá más tarde.')


def get(params):
    return json.loads(open_url(API + '?' + urllib.parse.urlencode(dict(params, format='json'))))


os.makedirs(OUT, exist_ok=True)
files = []
for c in CATS:
    d = get({'action': 'query', 'list': 'categorymembers', 'cmtitle': 'Category:' + c, 'cmlimit': 60, 'cmtype': 'file'})
    files += [m['title'] for m in d['query']['categorymembers'] if not SKIP.search(m['title'])]
# Two of the cathedral's interior, for its shape inside.
files += ['File:Interior Parroquia Catedral San Miguel Arcángel.JPG', 'File:Interior Parroquia Catedral San Miguel Arcángel 2.JPG']
cf = os.path.join(OUT, 'creditos.json')
credits, total = (json.load(open(cf, encoding='utf8')) if os.path.exists(cf) else {}), 0
for t in dict.fromkeys(files):
    d = get({'action': 'query', 'titles': t, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': 1280})
    page = next(iter(d['query']['pages'].values()))
    if 'imageinfo' not in page:
        continue
    ii = page['imageinfo'][0]
    meta = ii.get('extmetadata', {})
    name = re.sub(r'[^\w.-]+', '_', t[5:].rsplit('.', 1)[0])[:80] + '.jpg'
    url = ii.get('thumburl') or ii['url']
    if name in credits and os.path.exists(os.path.join(OUT, name)):
        continue
    data = open_url(url)
    open(os.path.join(OUT, name), 'wb').write(data)
    total += len(data)
    strip = lambda s: re.sub(r'<[^>]+>', '', s or '').strip()
    credits[name] = {'title': t, 'page': ii.get('descriptionurl'), 'author': strip(meta.get('Artist', {}).get('value')),
                     'license': strip(meta.get('LicenseShortName', {}).get('value'))}
    print(name, len(data) // 1024, 'KB', credits[name]['license'])
    json.dump(credits, open(cf, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('Total', len(credits), 'fotos,', total // 1024, 'KB')
