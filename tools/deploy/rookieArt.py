"""Read the public art origin and check the release's assets without Cloudflare credentials."""

from html.parser import HTMLParser
import re
import sys
from urllib.request import Request, urlopen

from tools.stargrim import art


class Page(HTMLParser):
    """Read only the game's own art preconnect, never an arbitrary link on the page."""

    origin = None

    def handle_starttag(self, tag, attrs):
        link = dict(attrs)
        if tag == 'link' and link.get('rel') == 'preconnect':
            href = link.get('href') or ''
            if re.fullmatch(r'https://stargrim-art\.[a-z0-9-]+\.workers\.dev', href):
                self.origin = href


def main():
    page = Page()
    with urlopen(Request('https://stargrim.com/play/', headers={'User-Agent': 'stargrim-art'}), timeout=30) as reply:
        page.feed(reply.read().decode('utf-8'))
    if not page.origin:
        sys.exit("Cannot find the art service on Stargrim's live page.")
    rows = art.table(art.TABLE.read_text(encoding='utf-8') + art.GUNS.read_text(encoding='utf-8'))
    paths = sorted({art.key(source, sha) for _, source, sha, _ in rows})
    missing = art.unserved(page.origin, paths)
    if missing:
        sys.exit(f'Wait for the main deploy. Missing {len(missing)} of {len(paths)} assets, including {missing[0]}.')
    print(page.origin)


if __name__ == '__main__':
    main()
