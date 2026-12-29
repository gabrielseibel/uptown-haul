"""Poly Haven scans (CC0) -> small web textures: brightness around 1 (stored as value / 2.2) and normal map.  python tools/textures.py SCAN_FOLDER"""
import json, os, sys
import numpy as np
from PIL import Image
src = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex'); avg = json.load(open(os.path.join(src, 'averages.json')))
for slug, a in avg.items():
    if slug == 'rusty_metal_02': continue
    n = 1024 if slug in ('asphalt_02', 'withered_grass', 'weathered_planks') else 512
    l = ((np.asarray(Image.open(f'{src}/{slug}_diff.jpg').convert('RGB'), float) / 255) ** 2.2) @ [.30, .59, .11]; v = np.clip(l / l.mean(), .25, 2.2) / 2.2
    Image.fromarray((v ** (1 / 2.2) * 255).round().astype('uint8')).resize((n, n), Image.LANCZOS).save(f'{out}/{slug}.webp', quality=78)
    Image.open(f'{src}/{slug}_nor.jpg').convert('RGB').resize((n, n), Image.LANCZOS).save(f'{out}/{slug}_n.webp', quality=80)
