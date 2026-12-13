"""Tiny HTML report helper for PROJECT_AUDIT step reports (self-contained, printable, light/dark)."""
import html, os
CSS = '''<style>:root{--ink:#2B2160;--bg:#FFF8EC;--card:#fff;--line:#EFE6D6;--ok:#11806A;--okw:#E5FAF3;--bad:#C0392B;--badw:#FFE6E3;--part:#A66A00;--partw:#FFF3D6;--blk:#4b4f66;--blkw:#eceef4}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--ink:#ECE8FF;--bg:#17132E;--card:#221C40;--line:#3A3260;--okw:#123A2F;--badw:#3D1820;--partw:#3A2C0C;--blkw:#2a2d40;--ok:#7FE0C4;--bad:#FF9AAB;--part:#FFD27A;--blk:#c4c9da}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Segoe UI",system-ui,sans-serif}.w{max-width:1000px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:26px 0 8px;border-top:1px solid var(--line);padding-top:12px}.tbl{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13.5px;background:var(--card)}td,th{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
code{font:12.5px Consolas,monospace;overflow-wrap:anywhere}pre{font:12.5px/1.5 Consolas,monospace;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px;white-space:pre-wrap}
.b{display:inline-block;border-radius:999px;padding:1px 10px;font-weight:700;font-size:13px}.PASS{background:var(--okw);color:var(--ok)}.FAIL{background:var(--badw);color:var(--bad)}.PARTIAL{background:var(--partw);color:var(--part)}.BLOCKED,.NOT{background:var(--blkw);color:var(--blk)}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.g figure{margin:0}.g img{width:100%;border:1px solid var(--line);border-radius:8px}.g figcaption{font-size:12px;overflow-wrap:anywhere}
@media print{body{background:#fff}table,figure{break-inside:avoid}}</style>'''
def b(v): k = v.split()[0].upper(); return '<span class="b %s">%s</span>' % (k if k in ("PASS","FAIL","PARTIAL","BLOCKED","NOT") else "PARTIAL", html.escape(v))
def ul(xs): return '<ul>' + ''.join('<li>%s</li>' % x for x in xs) + '</ul>'
def tbl(rows, head=None): return '<div class="tbl"><table>' + ('<tr>' + ''.join('<th>%s</th>' % h for h in head) + '</tr>' if head else '') + ''.join('<tr>' + ''.join('<td>%s</td>' % c for c in r) + '</tr>' for r in rows) + '</table></div>'
def shots(paths, base):
    return '<div class="g">' + ''.join('<figure><img loading="lazy" src="%s" alt="%s"><figcaption>%s</figcaption></figure>' % (os.path.relpath(p, base).replace("\\", "/"), html.escape(os.path.basename(p)), html.escape(os.path.relpath(p, base).replace("\\", "/"))) for p in paths if os.path.exists(p)) + '</div>'
def page(path, title, verdict, date, sections):
    body = ''.join('<h2>%s</h2>%s' % (h, c) for h, c in sections)
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    open(path, 'w', encoding='utf8').write('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>%s</title>%s</head><body><div class="w"><h1>%s</h1><p>%s · Verdict: %s</p>%s</div></body></html>' % (html.escape(title), CSS, html.escape(title), date, b(verdict), body))
