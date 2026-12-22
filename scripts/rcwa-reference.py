"""Regenerate RCWA fixtures with the original NanoEM solver (requires NumPy).

Usage: python3 scripts/rcwa-reference.py /path/to/nanoem-repository > src/lib/rcwa-reference.json
Reference commit (private repository): afb3b5ec2b2286a9a497dbc353138bef742287db
Numba decorators are disabled; the original numerical function bodies run unchanged.
"""
import contextlib
import io
import json
import pathlib
import sys
import types
import numpy as np

sys.dont_write_bytecode = True
sys.modules['numba'] = types.SimpleNamespace(njit=lambda *args, **kwargs: lambda fn: fn)
sys.path.insert(0, str(pathlib.Path(sys.argv[1]) / 'python'))
from lib.functions.calc_coherent_point import jit_calc_coherent_point

base = dict(wavelength=633, period=700, thickness=250, fill=.5, angle=0,
            ridgeIndex=2, grooveIndex=1, incidentIndex=1, substrateIndex=1.5, harmonics=7)
cases = [base, {**base, 'angle': 23, 'fill': .35},
         {**base, 'wavelength': 532, 'period': 950, 'thickness': 480, 'ridgeIndex': 2.4},
         {**base, 'angle': -31, 'incidentIndex': 1.3, 'substrateIndex': 1.7, 'harmonics': 4}]
output = []
for case in cases:
    n = case['harmonics']; size = 2*n+1
    perms = np.zeros((1, 2, 9), dtype=complex)
    for j, index in enumerate([case['ridgeIndex'], case['grooveIndex']]):
        perms[0, j, [0, 4, 8]] = index**2
    ny = case['incidentIndex'] * np.sin(np.deg2rad(case['angle']))
    with contextlib.redirect_stdout(io.StringIO()):
        s = jit_calc_coherent_point(case['wavelength'], ny, 0, n, case['incidentIndex'],
                                   case['substrateIndex'], case['period'], 1, perms,
                                   np.array([case['fill']]), np.array([case['thickness']]))
    for pol, offset in [('TE', 0), ('TM', size)]:
        orders = []
        for i in range(size):
            kx = ny + (i-n)*case['wavelength']/case['period']
            incident = case['incidentIndex'] * np.cos(np.deg2rad(case['angle']))
            qr = np.sqrt(complex(case['incidentIndex']**2-kx**2)).real
            qt = np.sqrt(complex(case['substrateIndex']**2-kx**2)).real
            r = abs(s[offset+i, 2*size+offset+n])**2 * qr/incident
            t = abs(s[2*size+offset+i, 2*size+offset+n])**2 * qt/incident
            orders.append(dict(order=i-n, reflection=float(r), transmission=float(t)))
        output.append(dict(settings={**case, 'polarization': pol}, orders=orders))
print(json.dumps(output, indent=2))
