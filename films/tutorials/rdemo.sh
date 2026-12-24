#!/bin/sh
# rdemo.sh scale [from-to-part …] : records the demo in parts and joins what is there
cd "$(dirname "$0")"; S=$1; shift; P="$*"; [ -z "$P" ] && P="0-3-1 4-7-2 8-8-3 9-9-4 10-10-5 11-11-6"; mkdir -p takes/demo tmp
[ "$P" = join ] || printf '%s\n' $P | xargs -P 3 -I{} sh -c "for i in 1 2 3; do PART={} node rec.mjs demo $S > tmp/q-demo-{}.log 2>&1 && break; echo again {}; done"
node -e "
const fs=require('fs'),d='takes/demo',R={1:[0,3],2:[4,7],3:[8,8],4:[9,9],5:[10,10],6:[11,11]};const T={beats:[]};for(const k in R){const f=d+'/take-'+k+'.json';if(!fs.existsSync(f)){console.log('missing part',k);continue}const t=JSON.parse(fs.readFileSync(f));if(k==1)T.first=t.first;for(let i=R[k][0];i<=R[k][1];i++)T.beats[i]=t.beats[i];}for(let i=0;i<12;i++)T.beats[i]??=[];fs.writeFileSync(d+'/take.json',JSON.stringify(T));console.log(T.beats.map(b=>b.length).join(' '))"
for p in $P; do grep -h FAILED tmp/q-demo-$p.log; done; true
