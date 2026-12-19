const P='../';
const C=require(P+'js/cube.js'),V=require(P+'js/vision.js'),R=require(P+'js/free.js'),K=require(P+'js/corner.js');
const SEED=+process.env.SEED||(Date.now()%1e9);(function(){let a=SEED;Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};})();process.on('exit',c=>{if(c)console.log('seed:',SEED);});
const mv=C.ALL_MOVES;
function scramble(){let x=C.solved();for(let j=0;j<40;j++)x=C.applyMove(x,mv[Math.floor(Math.random()*mv.length)]);return x;}
const n=[1,-1,0].map(q=>q/Math.SQRT2);
const R180=v=>{const d=n[0]*v[0]+n[1]*v[1]+n[2]*v[2];return v.map((q,i)=>2*d*n[i]-q);};
// pinhole kamera a (1,1,1) irányból
function camera(Dc,focal,W,H){
  const s3=Math.sqrt(3), Cp=[Dc/s3,Dc/s3,Dc/s3], f=[-1/s3,-1/s3,-1/s3];
  const up0=[0,1,0]; // right = f x up0
  const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  let r=cr(f,up0); const rl=Math.hypot(...r); r=r.map(q=>q/rl); const up=cr(r,f);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return p=>{const v=[p[0]-Cp[0],p[1]-Cp[1],p[2]-Cp[2]]; const z=dot(v,f); return [W/2+focal*dot(v,r)/z, H/2-focal*dot(v,up)/z];};
}
function render(state,rot,Dc,focal,W,H,tint,noise,inset){
  const proj=camera(Dc,focal,W,H), data=new Uint8ClampedArray(W*H*4);
  for(let i=0;i<W*H;i++){data[i*4]=43;data[i*4+1]=43;data[i*4+2]=48;data[i*4+3]=255;}
  const view=[1,1,1].map(q=>q/Math.sqrt(3));
  const faceCorners=(pos,normal)=>{ // a cella 4 sarka a kocka saját terében (oldal=2, cella=2/3)
    const ax=normal.findIndex(q=>q!==0), t=[0,1,2].filter(a=>a!==ax); const cs=[]; const h=(1-inset)/3;
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a,b])=>{ const p=[0,0,0]; p[ax]=normal[ax]; p[t[0]]=pos[t[0]]*2/3+a*h; p[t[1]]=pos[t[1]]*2/3+b*h; cs.push(p); }); return cs; };
  for(let idx=0;idx<54;idx++){
    const fl=C.FL[idx]; const nv=rot(fl.normal); if(nv[0]+nv[1]+nv[2]<=0.5) continue; // csak a nézőnek fordított lapok
    const pts=faceCorners(fl.pos,fl.normal).map(p=>proj(rot(p)));
    const col=V.NOMINAL[state[idx]].map((v,k)=>v*tint[k]+(Math.random()-0.5)*noise);
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]); const x0=Math.max(0,Math.floor(Math.min(...xs))),x1=Math.min(W-1,Math.ceil(Math.max(...xs))),y0=Math.max(0,Math.floor(Math.min(...ys))),y1=Math.min(H-1,Math.ceil(Math.max(...ys)));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){ // konvex négyszög: minden él ugyanarra az oldalra
      let sgn=0,ok=true; for(let k=0;k<4;k++){ const a=pts[k],b=pts[(k+1)%4]; const c=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]); if(c===0)continue; const s=c>0?1:-1; if(sgn===0)sgn=s; else if(s!==sgn){ok=false;break;} }
      if(ok){const o=(y*W+x)*4;data[o]=col[0];data[o+1]=col[1];data[o+2]=col[2];}
    } }
  return {data,proj};
}
function trial(Dc,focal,dxy,dscale,dm,patch){
  const st=scramble(),W=480,H=480,faces=[];
  [v=>v.slice(),R180].forEach(rot=>{
    const tint=[0.9+Math.random()*0.2,0.9+Math.random()*0.2,0.9+Math.random()*0.2];
    const {data,proj}=render(st,rot,Dc,focal,W,H,tint,8,0.12);
    // a felhasználó a sablont a kocka sziluettjéhez igazítja: középpont = a legközelebbi csúcs, L = a hat sziluett-csúcs átlagos sugara
    const O=proj(rot([1,1,1])); const hexV=[[-1,1,1],[-1,1,-1],[1,1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]].map(p=>proj(rot(p)));
    // a sziluett csúcsai: (1,1,-1),(−1,1,−1)... egyszerűen: a három közeli él végpontjai és a három távoli sarok
    const near=[[-1,1,1],[1,-1,1],[1,1,-1]].map(p=>proj(rot(p)));
    const far=[[-1,-1,1],[-1,1,-1],[1,-1,-1]].map(p=>proj(rot(p)));
    const rad=p=>Math.hypot(p[0]-O[0],p[1]-O[1]);
    const L=(near.concat(far).map(rad).reduce((a,b)=>a+b,0)/6)*(1+(Math.random()-0.5)*2*dscale);
    const geo=K.geometry(O[0]+(Math.random()-0.5)*2*dxy,O[1]+(Math.random()-0.5)*2*dxy,L,{d:dm});
    if(patch) geo.patch=patch; K.sample(data,W,H,geo).forEach(f=>faces.push(f));
  });
  for(let i=5;i>0;i--){const j=Math.floor(Math.random()*(i+1));[faces[i],faces[j]]=[faces[j],faces[i]];}
  const r=R.solveFaces(faces,{strict:true}); return !r.ok?'fail:'+r.reason:(r.state.join('')===st.join('')?(r.status==='valid'?'ok':'fixme-ok'):(r.status==='valid'?'WRONG':'fixme-wrong'));
}
// valódi perspektíva (pinhole kamera, matricaperem 12%, eltérő fény): a sablon feltételezett kameratávolsága (d) × a valódi távolság (Dc, a kocka félélének többszöröse)
const trials=+process.env.TRIALS||10; let ok=true; const table={};
for(const dm of [Infinity,10,6.5,5]){
  const row=[];
  for(const [Dc,focal] of [[12,1900],[8,1300],[6,950],[5,800],[4,640]]){
    let good=0,wrong=0,fail=0; for(let t=0;t<trials;t++){const r=trial(Dc,focal,6,0.04,dm); if(r==='ok'||r==='fixme-ok')good++; else if(r.includes('wrong')||r==='WRONG')wrong++; else fail++;}
    row.push('Dc'+Dc+': '+good+'/'+wrong+'/'+fail); table[dm+'_'+Dc]={good,wrong,fail};
  }
  console.log('sablon d='+dm+'  (jó/téves/elutasított)  '+row.join('   '));
}
// az alapértelmezett modell (d=6,5): tipikus távolságoknál (Dc 6..12) nagyrészt pontos, téves állást nem ad
for(const Dc of [12,8,6]) { const r=table['6.5_'+Dc]; ok = ok && r.good>=trials*0.8 && r.wrong===0; }
for(const Dc of [5,4]) { const r=table['6.5_'+Dc]; ok = ok && r.wrong<=Math.ceil(trials*0.1); }
console.log(ok?'perspektíva: rendben':'perspektíva: HIBA'); process.exit(ok?0:1);
