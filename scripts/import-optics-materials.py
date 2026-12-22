"""Offline importer for the six explicitly supported source records.
Raw files are pinned, committed and hashed; simulations never fetch upstream data.
"""
import json,re,hashlib,pathlib,math
root=pathlib.Path('public/optics-material-sources')
manifest=json.loads((root/'manifest.json').read_text())
materials=[]
for item in manifest['datasets']:
 raw=(root/item['file']).read_bytes()
 assert hashlib.sha256(raw).hexdigest()==item['sha256'],item['file']
 text=raw.decode();content=text.split('DATA:',1)[1]
 if 'type: formula 1' in content:
  coefficients=list(map(float,re.search(r'coefficients: (.+)',content)[1].split()))
  lo,hi=map(float,re.search(r'wavelength_range: (.+)',content)[1].split())
  model={'kind':'sellmeier','coefficients':coefficients,'assumeTransparent':False}
 else:
  assert 'type: tabulated nk' in content
  rows=[list(map(float,line.split())) for line in content.split('data: |',1)[1].splitlines() if re.match(r'^\s+[0-9]',line)]
  assert all(len(r)==3 and all(math.isfinite(v) for v in r) and r[1]>=0 and r[2]>=0 for r in rows)
  assert all(a[0]<b[0] for a,b in zip(rows,rows[1:]))
  lo,hi=rows[0][0],rows[-1][0]
  model={'kind':'tabulated-nk','samples':[[w*1000,n,k] for w,n,k in rows],'interpolation':'linear-nk'}
 materials.append({'id':item['id'],'name':item['name'],'model':model,'validity':{'wavelengthMinNm':lo*1000,'wavelengthMaxNm':hi*1000},'provenance':{'kind':'source','title':item['title'],'authors':item['authors'],'url':item['doi'],'revision':manifest['revision'],'licence':'CC0-1.0 (database)','notes':item['conditions']+' '+item['kind']+' Source files use µm; wavelength converted to nm. No extrapolation.'}})
pathlib.Path('src/data/optics-material-library.json').write_text(json.dumps(materials,indent=2)+'\n')
print('Imported',len(materials),'pinned material records.')
