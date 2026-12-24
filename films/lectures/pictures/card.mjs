import sharp from 'sharp'; import { chromium } from '../../tools.mjs'; import { mkdirSync } from 'node:fs';
const D = `${import.meta.dirname}/..`, [OUT, ...only] = process.argv.slice(2); mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] }), draw = {
  'omnidirectional-mirror': `const c={now:.4}; const top=stack(0,1600,800,.036,9); for(const [t,x] of [[8,430],[30,640],[52,850],[70,1060]]) bounce(x,top,t,430,1,.4,{w:12});`,
  'broadband-grating': `live('half',[0,0,1600,900],800,470,.38,.62,3.4); lines([0,0,1600,900],800,470,.38,500);`,
  'trapped-light': `FILMS['trapped-light'][4]({...fake,now:.35}); `,
  'magnetic-sphere': `const T=1.62; fieldH('ring',[0,0,1600,900],800,450,1.65,T,13); arrowsOf('ring',800,450,1.65,372,T,{step:58,scale:20,color:C.text}); disc(800,450,A*1.65,null,C.text,4);`,
  'flat-lens': `const o={x:800,y:560,k:.33}; forest(17,17,o,(i,j)=>-.05*(i*i+j*j));`,
  'tiny-holes': `const R=[0,0,1600,900]; moving(fieldOf('x816'),R,0,160,1.45,25/360,2.4,400); rims(R,0,160,1.45);`,
  'cooling-mirror': `heaven([0,0,1600,900],1); sunAt(330,240,92,0); const y=720; box(420,y+26,900,60,AGC); box(420,y,900,26,GLASS); box(420,y+9,900,8,HAF); for(const i of [0,1,2]){const x=560+i*95; line([[430+i*30,360-i*26],[x,y-6]],SUNC,13); line([[x,y-6],[x+150,y-330]],rgba(SUNC,.75),13);} for(const i of [0,1,2]) wavy(1010+i*120,y-14,1010+i*120,110,{lam:150,amp:28,width:15,head:52,phase:i*.1});`,
  woodpile: `pile(8,{x:800,y:640,k:29},8.6);`,
  'guided-resonance': `show('hidden',[0,0,1600,900],0,1.1,1.75,3);` };
for (const [id, code] of Object.entries(draw)) { if (only.length && !only.includes(id)) continue; const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', e => console.log(id, e.message)); await p.goto(`file://${D}/lecture.html`); for (const f of ['data.js', 'pdata.js', 'engine.js', 'parts.js', `film-${id}.js`]) await p.addScriptTag({ path: `${D}/${f}` });
  const url = await p.evaluate(({ code, id }) => { g.setTransform(SCALE, 0, 0, SCALE, 0, 0); box(0, 0, W, H, C.bg); const fake = { on: () => 1, off: () => 0, w: (i, w) => w === 'cancels' ? 0 : 1, b: () => 1 }; if (id === 'trapped-light') { const keep = [frame, label]; const s = code; const old = g.fillText; g.fillText = () => {}; g.setTransform(SCALE * 1.15, 0, 0, SCALE * 1.29, -SCALE * 116, -SCALE * 168); eval(s); g.fillText = old; } else eval(code); return cv.toDataURL('image/png'); }, { code, id });
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(960, 540).webp({ quality: 88 }).toFile(`${OUT}/${id}.webp`); await p.close(); }
await b.close();
