"""Puts the results in data-*.json together into data.js, pdata.js and mdata.js, which the films read. Run it in this folder: python3 build.py"""
import glob, json, sys
OUT = sys.argv[1] if len(sys.argv) > 1 else '..'
L = lambda n: json.load(open(f'data-{n}.json'))
def write(name, before, d, after): open(f'{OUT}/{name}', 'w').write(before + json.dumps(d) + after)
def rows(pattern): return sorted({r['t']: r for f in sorted(glob.glob(pattern)) for r in json.load(open(f))}.values(), key=lambda r: r['t'])

# The first six lectures
d = {n: L(n) for n in ['vcsel', 'dipoles', 'grating', 'slab', 'solar', 'tpl', 'meta', 'fix']}
g = d['tpl']['guided']; top = max(range(len(g)), key=lambda i: g[i][1]); lo = hi = top
while g[lo][1] > .5: lo -= 1
while g[hi][1] > .5: hi += 1
d['tpl']['halfWidth'] = [g[lo][0], g[hi][0]]; d['tpl']['saw'] = [[-1500, 0], [-1500, 1266], [1500, 0], [1500, 1266]]
open(f'{OUT}/data.js', 'w').write('window.DATA=' + json.dumps(d) + ';\nwindow.DATA.cone=' + open('cone.json').read().strip() + ';\n')

# The lectures about papers
ball = L('p-ball'); ball = {'curve': ball['curve'], **{k: [ball[k][0], None, ball[k][2]] for k in ('ring', 'wire', 'two')}, 'h': L('p-ball-h')}
film = {'lines': rows('data-p-film-normal-*.json'), 'air': rows('data-p-track-air-*.json'), 'wide': rows('data-p-track-wide-*.json'), 'trap': max((x for x in L('p-film-trap') if x), key=lambda x: x['max']), 'wide10': L('p-film-wide10')}
write('pdata.js', 'Object.assign(window.DATA,', {'omni': L('p-omni'), 'barsox': L('p-bars'), 'film': film, 'ball': ball, 'fins': L('p-fins'), 'holes': L('p-holes'), 'cool': L('p-cool'), 'wood': L('p-wood'), 'guided': L('p-guided'), 'wing': L('p-wing'), 'ge': L('p-ge'), 'disc': L('p-disc'), 'pillar': L('p-pillar')}, ');')

# The lectures about the methods
m = {k: L('m-' + k) for k in ['metal', 'rods', 'rods2', 'sweep', 'sweep2', 'fdtd', 'fdtd2', 'sine', 'round', 'even', 'beam', 'row']}
m['discs'] = {k: L('m-discs-' + k) for k in ['normal', 'li', 'laurent']}
for k in ['ref', 'fdfd10', 'fdfd50']: m['rods']['fields'].pop(k)
m['rods']['fields'].update({k: m['rods2'][k + '300'] for k in ['fem', 'fdfd10', 'fdfd50']}); del m['rods2']
m['rods']['fields']['li24'] = L('m-li24')
m['fdtd'] = sorted({x[0]: x for x in m['fdtd'] + m['fdtd2']}.values()); del m['fdtd2']
m['sweep']['fdfd10'] = m['sweep2']['f10']; m['sweep']['fdfd50'] = m['sweep2']['f50']; del m['sweep2']
for k in ['row0', 'row1', 'row2']: m['metal'].pop(k, None)
r = L('r-round'); m['round']['scat'] = {n: {k: [[a, round(v, 4)] for a, v in r[n][k]] for k in ('up', 'down')} for n in ('exact', 'aper')}
m['even']['fields'].update(L('m-even2'))
write('mdata.js', 'window.MDATA = ', m, ';')
