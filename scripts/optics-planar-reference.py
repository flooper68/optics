"""Generate independent tmm==0.2.0 fixtures. Run in a temporary Python venv."""
import json, math, importlib.metadata
import tmm
assert importlib.metadata.version('tmm') == '0.2.0'
cases=[]
for pol in ['s','p']:
    for name,indices,depths,angle in [
        ('film',[1,1.7,1.45],[137],.52),
        ('bragg-cavity',[1]+[2.3,1.5]*5+[1]+[1.5,2.3]*5+[1],[550/(4*2.3),550/6]*5+[275]+[550/6,550/(4*2.3)]*5,0),
        ('lossy-cavity',[1]+[2.3+.01j,1.5]*3+[1]+[1.5,2.3+.01j]*5+[1],[550/(4*2.3),550/6]*3+[275]+[550/6,550/(4*2.3)]*5,.1),
        ('50-pair-mirror',[1]+[2.1,1.45]*50+[1.5],[550/(4*2.1),550/(4*1.45)]*50,0),
        ('absorbing',[1,2+.3j,1.5],[83],.7),
        ('evanescent',[1.5,1,1.5],[300],.9),
        ('stack',[1,2.1,1.4,2.1,1.5],[65,100,78],.3),
        ('asymmetric-cavity',[1,2,1.4,2,1,2,1.4,1.5],[69,98,69,275,69,98],0),
    ]:
        result=tmm.coh_tmm(pol,indices,[math.inf,*depths,math.inf],angle,550)
        fields=[]
        for layer,thickness in enumerate(depths,1):
            local=tmm.position_resolved(layer,thickness*.37,result)
            fields.append(dict(layer=layer,z=thickness*.37,e2=float(sum(abs(local[k])**2 for k in ['Ex','Ey','Ez']))))
        cases.append(dict(fields=fields,name=name,pol=pol,indices=[[complex(n).real,complex(n).imag] for n in indices],depths=depths,angle=angle,wavelength=550,R=float(result['R']),T=float(result['T']),r=[result['r'].real,result['r'].imag],t=[result['t'].real,result['t'].imag]))
with open('src/lib/optics/fixtures/planar-tmm-0.2.0.json','w') as f:json.dump({'reference':'tmm','version':'0.2.0','cases':cases},f,indent=2)
