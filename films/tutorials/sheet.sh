#!/bin/sh
# sheet.sh id : two frames of every sentence
cd "$(dirname "$0")"; mkdir -p tmp; T=$(bun -e "const {plan}=await import('./plan.ts'); console.log(plan('$1').chapters.flatMap((c,i)=>c.beats.map((_,j)=>(i+1)+'.'+(j+1)+'@.5,.96')).join(' '))"); nice node draw.mjs $1 still tmp/$1.png $T 2>&1
