import json
from scipy.integrate import quad
from math import pi
f=lambda w:9*.3*w*w/((9-w*w)**2+(.3*w)**2)
rows=[]
for a,b in [(.1,8),(2,4)]:
 for w in [2.5,3,3.5]:
  val=2/pi*quad(lambda v:f(v)/(v+w),a,b,weight='cauchy',wvar=w,epsabs=1e-11)[0]
  rows.append(dict(start=a,end=b,omega=w,expected=val))
json.dump({'reference':'scipy.integrate.quad cauchy-weight, scipy 1.13.1','rows':rows},open('src/lib/optics/fixtures/kk-scipy.json','w'),indent=2)
