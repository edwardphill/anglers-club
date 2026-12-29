#!/usr/bin/env python3
"""Copies the Tennessee grouse field report (github.com/edwardphill/tn-grouse) into public/grouse/ so it is served
at /grouse. The report stays the source of truth in its own repo; run this after it changes:

    git clone --depth 1 https://github.com/edwardphill/tn-grouse /tmp/tn-grouse
    python3 scripts/sync_grouse.py /tmp/tn-grouse

Patches applied (nothing else is touched): data paths made absolute, a description, canonical link and JSON-LD in the
head, the Tennessee Valley Angler menu, the Hill House look (print, plaque, tweed, Libre Caslon) and a source line in the footer."""
import json, os, re, shutil, sys

src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/tn-grouse"
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
out = os.path.join(root, "public", "grouse")
base = os.environ.get("SITE_URL", "https://angler-club.vercel.app").rstrip("/")

html = open(os.path.join(src, "index.html"), encoding="utf-8").read()
def sub(pattern, repl, text, count=1, flags=0):
    new, n = re.subn(pattern, repl, text, count=count, flags=flags)
    if n == 0: raise SystemExit("sync_grouse: pattern not found: " + pattern)
    return new

html = html.replace("fetch('data/", "fetch('/grouse/data/").replace('href="data/', 'href="/grouse/data/')
title = re.search(r"<title>(.*?)</title>", html).group(1)
updated = re.search(r"Last updated (\d+ \w+ \d{4})", html)
desc = "A field report on the range, decline and habitat of ruffed grouse in Tennessee: Christmas Bird Count history, eBird and GBIF sightings on a map, hunting prospects and sources."
months = {m: i + 1 for i, m in enumerate("January February March April May June July August September October November December".split())}
modified = ""
if updated:
    d, m, y = updated.group(1).split(); modified = f"{y}-{months[m]:02d}-{int(d):02d}"
ld = {"@context": "https://schema.org", "@type": "Article", "headline": title, "description": desc, "inLanguage": "en-US",
      "author": {"@type": "Person", "name": "Edward Hill"}, "url": base + "/grouse", "license": "https://creativecommons.org/licenses/by/4.0/",
      "about": "Ruffed grouse (Bonasa umbellus) in Tennessee", "isBasedOn": "https://github.com/edwardphill/tn-grouse",
      **({"dateModified": modified} if modified else {})}
ld_json = json.dumps(ld).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
# The look comes from Hill House Armory (hill-house-armory.vercel.app): Audubon's Ruffed Grouse across the top, a dark
# loden plaque, a tweed band, linen paper and Libre Caslon. The print is in the public domain (National Gallery of Art,
# https://api.nga.gov/iiif/cd91542d-4392-455a-aa34-422e127d64ae); its copies are in public/grouse/img/.
CSS = r"""
@font-face{font-family:"Libre Caslon Display";src:url(/fonts/libre-caslon-display.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";src:url(/fonts/libre-caslon-text.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";font-style:italic;src:url(/fonts/libre-caslon-text-italic.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";font-weight:700;src:url(/fonts/libre-caslon-text-bold.woff2) format("woff2");font-display:swap}
:root{--loden:#2b3527;--linen:#e6e7dd;--mat:#f3f3ec;--bracken:#7d4f22;--paper:#e6e7dd;--paper-deep:#dcdece;--ink:#20251d;--ink-soft:#3f473a;--ink-mute:#525a4c;--moss:#48543f;--moss-deep:#2b3527;--rust:#a64822;--rule:#b9bcab;--rule-strong:#2b3527;--disp:"Libre Caslon Display","Libre Caslon Text",Georgia,serif;--text:"Libre Caslon Text",Georgia,serif}
html,body{font-family:var(--text);font-size:17px;line-height:1.65;font-feature-settings:"liga","kern"}
html{-webkit-text-size-adjust:100%}
:focus-visible{outline:3px solid #674b60;outline-offset:3px}
.wrap *:not(code){font-family:inherit!important}
.wrap h2,.wrap h3,.wrap .stat .num,.wrap .year-display{font-family:var(--disp)!important;font-weight:400;letter-spacing:0}
.tweed{height:18px;background-color:#3c4735;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cdefs%3E%3Cpattern id='h' width='16' height='8' patternUnits='userSpaceOnUse'%3E%3Cpath d='M0 8L8 0M-2 2L2-2M6 10L10 6M8 0L16 8M14-2L18 2' stroke='%23586550' stroke-width='1.7' fill='none'/%3E%3C/pattern%3E%3C/defs%3E%3Crect width='96' height='96' fill='url(%23h)'/%3E%3Cpath d='M0 47.5H96M47.5 0V96' stroke='%239a6b3d' stroke-opacity='.55' stroke-width='1.5' stroke-dasharray='3 1.5'/%3E%3Cpath d='M0 95H96M95 0V96' stroke='%23886a82' stroke-opacity='.5' stroke-width='1' stroke-dasharray='2 2'/%3E%3C/svg%3E")}
header.site{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:2px 32px;padding:14px clamp(18px,5vw,80px)}
header.site a{color:var(--ink);text-decoration:none;font-size:.94rem;padding:6px 0;display:inline-block;white-space:nowrap}header.site a:hover{text-decoration:underline}
header.site>a{font-family:var(--disp);font-size:1.6rem;line-height:1.2}
header.site nav{display:flex;flex-wrap:wrap;gap:0 20px}
.gr-hero{margin:0}
.gr-hero img{display:block;width:100%;height:min(74vh,760px);object-fit:cover;object-position:54% 30%}
.plaque{position:relative;background:var(--loden);color:#f0f0e6;max-width:43rem;margin:-5.5rem 18px 0 clamp(18px,5vw,80px);padding:clamp(24px,3vw,44px)}
.plaque h1.title{font-family:var(--disp);font-weight:400;color:inherit;font-size:clamp(1.95rem,3.6vw,2.9rem);line-height:1.12;letter-spacing:0;margin:0;max-width:none;text-wrap:balance}
.plaque h1.title em{font-weight:400;color:inherit}
.plaque .masthead,.plaque .byline{font-family:var(--text);font-size:.92rem;letter-spacing:0;text-transform:none;color:#d3d7c6;border:0;padding:0;max-width:none}
.plaque .masthead{margin:0 0 14px;justify-content:flex-start;gap:2px 20px}.plaque .byline{margin:18px 0 0}
.plaque .byline a{color:inherit;text-decoration-color:currentColor}
.wrap{max-width:1180px;margin:0;padding:clamp(40px,6vw,76px) clamp(18px,5vw,80px) 72px}
.masthead,.abstract,section,footer{margin-left:0;margin-right:0;max-width:44rem}
.abstract{margin-top:0;border:0;padding:0;font-size:1.06rem;line-height:1.7}
.abstract .lbl{font-family:var(--disp)!important;font-size:1.9rem;font-weight:400;letter-spacing:0;text-transform:none;color:var(--ink);line-height:1.1;margin-bottom:12px}
.stats{gap:28px;margin-bottom:64px}
.wrap .stat,.wrap .stat:first-child,.wrap .stat:nth-child(2){border:0;border-top:1px solid var(--rule);padding:14px 0 0}
.stat .num{font-size:2.9rem;line-height:1.05}.stat .lbl{letter-spacing:0;font-size:.88rem;line-height:1.45;color:var(--ink-mute)}
section{margin-bottom:60px}
.sec-num{display:none}
section h2::before{content:attr(data-n) ". "}
h2{font-size:clamp(1.9rem,3.6vw,2.6rem);line-height:1.12;margin-bottom:18px;text-wrap:balance}
h3{font-size:1.5rem;line-height:1.2;margin:30px 0 8px}
.habitat-block h3{font-size:1.5rem;font-style:normal}
p,p.lead,.habitat-block p,.wma p,.wma ul,.rec-callout .rec-body p{font-size:1rem;line-height:1.7}
a,.links strong a{color:inherit;text-decoration-color:var(--bracken);text-underline-offset:.2em}
.links strong{font-weight:700}.links div div[style]{font-size:.9rem!important;line-height:1.5}
.links .meta,.wma .meta,.wma .rank,.fig-caption,.map-meta-line,.note,footer,.pull cite{font-size:.9rem;letter-spacing:0;text-transform:none;font-weight:400;color:var(--ink-mute)}
.links .meta{margin-left:0}
.wma .rank{margin-bottom:0}.wma h3{font-size:1.6rem;margin:0 0 2px}
.fig-caption{max-width:44rem;margin-top:14px;line-height:1.55}.fig-caption .fig-label{font-weight:700}
.pull{border:0;padding:0;margin:26px 0;font-family:var(--disp)!important;font-size:1.55rem;line-height:1.35;color:var(--ink)}
.pull cite{font-family:var(--text)!important;margin-top:8px}
.note{border-left:3px solid var(--bracken);color:var(--ink-soft)}
.rec-callout{background:var(--loden);color:#ecede2;border:0;padding:clamp(20px,3vw,34px);margin:22px 0 28px}
.rec-callout .rec-body h3,.rec-callout .rec-body p,.rec-callout .rec-body em{color:inherit}.rec-callout .rec-body h3{font-weight:400;font-size:1.7rem;margin-bottom:8px}
.rec-callout .badge{display:none}
.map-wrap,.plate{background:var(--mat);border:1px solid var(--rule);padding:clamp(12px,1.8vw,22px)}
.plate{margin:0 0 60px;max-width:44rem}.plate img{display:block;width:100%;height:auto}.plate figcaption{font-size:.9rem;line-height:1.5;color:var(--ink-mute);margin-top:12px}
.year-display{font-size:3rem}
.year-meta,.slider-labels,.bar-row .name,.bar-val,.legend,.year-bar h4,.legend-block h4{font-size:.88rem;letter-spacing:0;text-transform:none}
.year-bar h4,.legend-block h4{font-weight:700;color:var(--ink)}
.play-btn,.layer-toggle,.mode-btn{font-size:.88rem;min-height:40px;padding:6px 14px;color:var(--ink)}
.play-btn,#resetBtn{border:1px solid var(--loden);color:var(--ink)}
.layer-toggle{border-color:#80877a}.mode-toggle{border-color:#80877a}
.play-btn:hover,#resetBtn:hover,.layer-toggle.on,.mode-btn.on{background:var(--loden);border-color:var(--loden);color:#f3f3ec}
.mode-btn:hover:not(.on){background:var(--paper-deep)}
input[type=range]{height:4px;background:#80877a;accent-color:var(--loden)}
input[type=range]::-webkit-slider-thumb{width:22px;height:22px;background:var(--loden)}input[type=range]::-moz-range-thumb{width:22px;height:22px;background:var(--loden)}
.bar-row{grid-template-columns:128px 1fr 32px}.bar-fill{background:var(--rust)}
.map-svg text{font-family:var(--text)}.map-svg use{fill:var(--linen);stroke:#525a4c}#grid path{stroke:var(--rule)}
.leaflet-popup-content{font-size:.88rem}.leaflet-popup-content b{font-size:1rem}
.foot{padding:clamp(22px,4vw,56px) clamp(18px,5vw,80px);height:auto}
em,cite,.map-svg text{font-feature-settings:"liga" 0,"dlig" 0}
.foot footer{font-family:var(--text);background:var(--loden);color:#e6e8da;margin:0;border:0;padding:clamp(20px,3vw,38px);display:block;max-width:44rem;font-size:.92rem;line-height:1.6}
.foot footer>div{margin-bottom:8px}.foot footer a{color:inherit;text-decoration-color:currentColor}
.foot footer nav{display:flex;flex-wrap:wrap;gap:2px 18px;margin-top:14px;padding-top:14px;border-top:1px solid #56614f}.foot footer nav a{padding:5px 0;text-decoration:none}.foot footer nav a:hover{text-decoration:underline}
@media(max-width:780px){.map-wrap{margin-left:-6px;margin-right:-6px}.leaflet-map{height:460px}}
@media(max-width:640px){
.gr-hero img{height:56vh;object-position:50% 40%}.plaque{margin:-3.5rem 18px 0}
header.site{padding-bottom:4px}header.site nav{flex-wrap:nowrap;overflow-x:auto;width:calc(100% + 36px);margin:0 -18px;padding:0 18px 6px;scrollbar-width:none}
.stats{gap:22px 18px}.stat .num{font-size:2.3rem}}
"""
head = "\n".join([
    f'<meta name="description" content="{desc}">',
    f'<link rel="canonical" href="{base}/grouse">',
    f'<meta property="og:type" content="article"><meta property="og:site_name" content="Tennessee Valley Angler"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:url" content="{base}/grouse"><meta property="og:image" content="{base}/grouse/img/ruffed-grouse-1200.jpg"><meta name="twitter:card" content="summary_large_image">',
    f'<script type="application/ld+json">{ld_json}</script>',
    '<meta name="theme-color" content="#2b3527"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png">',
]) + "\n"
html = sub(r"(<title>.*?</title>)", lambda m: m.group(1) + head, html, flags=re.S)
# the report loads its serif from Google; this page serves Libre Caslon itself
html = sub(r'<link rel="preconnect" href="https://fonts\.googleapis\.com">\s*<link rel="preconnect"[^>]*>\s*<link href="https://fonts[^>]*>', '', html)
html = sub(r"</head>", lambda m: "<style>" + CSS + "</style>\n</head>", html)
bar = '''<div class="tweed" aria-hidden="true"></div>
<header class="site"><a href="/">Tennessee Valley Angler</a><nav aria-label="Main"><a href="/stocking">Trout stocking</a> <a href="/picker">Fly Picker</a> <a href="/fly-board">Fly Board</a> <a href="/shops">Shops &amp; guides</a> <a href="/forum">Forum</a> <a href="/tennessee-master-angler">Master Angler</a> <a href="/news">News</a></nav></header>
<figure class="gr-hero"><img src="/grouse/img/ruffed-grouse-2400.jpg" srcset="/grouse/img/ruffed-grouse-1200.jpg 1200w, /grouse/img/ruffed-grouse-2400.jpg 2400w" sizes="(max-width:640px) 240vw, 100vw" width="2400" height="1510" fetchpriority="high" alt="Audubon's print of three ruffed grouse among autumn leaves, moss and berries"></figure>'''
# the title block moves out of the column and onto the plaque that overlaps the print
block = re.search(r'\s*<!-- Masthead -->.*?<div class="byline">.*?</div>\n', html, re.S)
if not block: raise SystemExit("sync_grouse: title block not found")
html = html.replace(block.group(0), "\n", 1)
html = sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + bar + '\n<div class="plaque">' + block.group(0) + "</div>", html)
# section numbers sit in the heading
html = sub(r'<div class="sec-num">(\d+)\.</div>\s*<h2>', lambda m: f'<h2 data-n="{m.group(1)}">', html, count=0)
plate = '''<figure class="plate"><img src="/grouse/img/forest-floor.jpg" loading="lazy" width="1310" height="660" alt="Detail of the print: a grouse standing on fallen leaves beside a mossy stump"><figcaption>Detail from Ruffed Grouse, 1828, engraved by Robert Havell after John James Audubon. The whole print is at the top of this page. National Gallery of Art.</figcaption></figure>

  '''
html = sub(r'(?=<section id="habitat">)', lambda m: plate, html)
html = sub(r"(<footer>)", lambda m: m.group(1) + '\n    <div>Source and data: <a href="https://github.com/edwardphill/tn-grouse">github.com/edwardphill/tn-grouse</a>. Shown here as part of Tennessee Valley Angler.</div>', html)
html = sub(r"(</footer>)", lambda m: '    <nav aria-label="Tennessee Valley Angler pages"><a href="/fly-picker">AI fly fishing picker</a> <a href="/trip-planner">Trip planner</a> <a href="/river-report-tool">River report tool</a> <a href="/clubs">Club calendar</a> <a href="/for-shops">Fly shop AI discoverability</a> <a href="/rivers">River reports</a> <a href="/shops">Fly shops</a> <a href="/guides">Fly fishing guides</a> <a href="/forum">Forum</a> <a href="/dove-fields">Public Tennessee dove fields</a> <a href="/grouse">Tennessee grouse map</a></nav>\n  ' + m.group(1), html)

# the footer sits on tweed, below the column
foot = re.search(r"\s*<footer>.*?</footer>", html, re.S)
html = html.replace(foot.group(0), "", 1)
html = sub(r"\n</div>\s*\n<script>", lambda m: '\n</div>\n<div class="tweed foot">' + foot.group(0) + "\n</div>\n\n<script>", html)

os.makedirs(os.path.join(out, "data"), exist_ok=True)
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(html)
for f in ("ebird_grouse_tn.json", "gbif_grouse_tn.json", "grouse_observations.csv"):
    shutil.copyfile(os.path.join(src, "data", f), os.path.join(out, "data", f))
print("grouse: wrote public/grouse/index.html", len(html), "bytes; modified", modified or "unknown")
