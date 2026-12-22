"""Independent 2D reference: SciPy full-layer exponential + physical boundary solve.

python3 scripts/rcwa-2d-reference.py > src/lib/rcwa-2d-reference.json
Requires NumPy/SciPy. This checks the browser's scattering-doubling algorithm
against a direct propagation solve at moderate thickness, not experimental data.
"""
import json
import numpy as np
from scipy.linalg import expm

base = dict(wavelength=633, periodX=700, periodY=700, thickness=220, fillX=.5, fillY=.5,
            pillarIndex=2, gapIndex=1, incidentIndex=1, substrateIndex=1.5,
            theta=0, phi=0, polarization='s', harmonics=1)
cases = [base, {**base, 'theta': 23, 'phi': 37, 'polarization': 'p'},
         {**base, 'periodX': 830, 'periodY': 570, 'fillX': .35, 'fillY': .65,
          'theta': 18, 'phi': 52, 'polarization': 'circular', 'thickness': 170}]
results = []
for s in cases:
    M = s['harmonics']; orders = [(m, n) for n in range(-M, M+1) for m in range(-M, M+1)]
    N = len(orders); phi = np.deg2rad(s['phi']); theta = np.deg2rad(s['theta'])
    kx = np.array([s['incidentIndex']*np.sin(theta)*np.cos(phi)+m*s['wavelength']/s['periodX'] for m,n in orders])
    ky = np.array([s['incidentIndex']*np.sin(theta)*np.sin(phi)+n*s['wavelength']/s['periodY'] for m,n in orders])
    eps = np.eye(N)*s['gapIndex']**2
    for i,(m,n) in enumerate(orders):
        for j,(p,q) in enumerate(orders):
            eps[i,j] += (s['pillarIndex']**2-s['gapIndex']**2)*s['fillX']*np.sinc((m-p)*s['fillX'])*s['fillY']*np.sinc((n-q)*s['fillY'])
    x = np.diag(kx); y = np.diag(ky); inv = np.linalg.inv(eps); I = np.eye(N); O = np.zeros((N,N))
    G = np.block([[O,O,x@inv@y,I-x@inv@x], [O,O,y@inv@y-I,-y@inv@x],
                  [-x@y,x@x-eps,O,O], [eps-y@y,y@x,O,O]])
    def basis(index, sign):
        B = np.zeros((4*N,2*N), dtype=complex)
        q = np.sqrt((index**2-kx**2-ky**2).astype(complex))
        for i in range(N):
            rho = np.hypot(kx[i],ky[i]); ux,uy = (kx[i]/rho,ky[i]/rho) if rho > 1e-12 else (np.cos(phi),np.sin(phi))
            B[[i,N+i,2*N+i,3*N+i],i] = [-uy,ux,-sign*q[i]*ux,-sign*q[i]*uy]
            B[[i,N+i,2*N+i,3*N+i],N+i] = [sign*q[i]*ux/index,sign*q[i]*uy/index,-index*uy,index*ux]
        return B,q
    incoming,qr = basis(s['incidentIndex'],1); reflected,_ = basis(s['incidentIndex'],-1); transmitted,qt = basis(s['substrateIndex'],1)
    c = np.zeros(2*N,dtype=complex); center=N//2
    if s['polarization']=='s': c[center]=1
    elif s['polarization']=='p': c[N+center]=1
    else: c[center]=1/np.sqrt(2); c[N+center]=1j/np.sqrt(2)
    U = expm(1j*G*2*np.pi*s['thickness']/s['wavelength'])
    solution = np.linalg.solve(np.column_stack((-U@reflected,transmitted)), U@incoming@c)
    r=solution[:2*N]; t=solution[2*N:]; flux=s['incidentIndex']*np.cos(theta)
    results.append(dict(settings=s, orders=[dict(m=m,n=n,reflection=float((abs(r[i])**2+abs(r[N+i])**2)*qr[i].real/flux),
        transmission=float((abs(t[i])**2+abs(t[N+i])**2)*qt[i].real/flux)) for i,(m,n) in enumerate(orders)]))
print(json.dumps(results,indent=2))
