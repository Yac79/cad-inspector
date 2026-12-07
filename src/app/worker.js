import { OcctKernel } from "occt-wasm";

self.addEventListener('unhandledrejection',e=>{postMessage({type:'WBOOT_FAILURE',message:'unhandledrejection: '+String(e.reason?.stack||e.reason)})});
self.addEventListener('error',e=>{postMessage({type:'WBOOT_FAILURE',message:'Worker error: '+e.message+' @ '+e.filename+':'+e.lineno})});
self.postMessage({type:'BOOT_CLASSIC',diagnostic:'Classic Blob Worker evaluated'});
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// CAD Inspector FIX6 - geometry worker. Kernel and shape handles stay here.
let WK=null, DOC=null, SHAPE=null, FACES=[], EDGES=[], VERTICES=[], GENERATION=0;
let OWN_COLOR_ROOT=false;
const neutral=[.59,.66,.73];
function resetGeometry(){
  FACES=[];EDGES=[];VERTICES=[];
  if(DOC){if(OWN_COLOR_ROOT&&SHAPE)try{WK.release(SHAPE)}catch(_){} OWN_COLOR_ROOT=false;try{DOC.close()}catch(e){} DOC=null;SHAPE=null}
  else if(SHAPE&&WK){try{WK.release(SHAPE)}catch(e){} SHAPE=null}
}
function colorsFor(roots,input){
  const colors=FACES.map(()=>({rgb:neutral,hex:'#96a8ba',source:'fallback'}));
  const rank=new Int8Array(FACES.length), conflicts=new Map();
  let ambiguous=0,labels=0;
  const valid=i=>i?.hasColor&&i.color.length===3&&i.color.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
  const hex=c=>'#'+c.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');
  const give=(idx,i,p,source)=>{
    if(p<rank[idx])return;
    const h=hex(i.color), prev=conflicts.get(idx);
    if(p===rank[idx]&&(prev===p||colors[idx].rgb.some((x,k)=>Math.abs(x-i.color[k])>1e-8))){
      if(prev!==p)ambiguous++;conflicts.set(idx,p);colors[idx]={rgb:neutral,hex:'#96a8ba',source:'ambiguous XCAF'};return;
    }
    conflicts.delete(idx);rank[idx]=p;colors[idx]={rgb:i.color,hex:h,source};
  };
  const leaf=(h,domain)=>{const out=[];for(const idx of domain)if(WK.isSame(FACES[idx],h))out.push(idx);return out};
  const within=(h,domain)=>{
    const direct=leaf(h,domain);if(direct.length)return direct;
    const fs=WK.getSubShapes(h,'face');try{return [...new Set(fs.flatMap(f=>leaf(f,domain)))]}finally{fs.forEach(f=>WK.release(f))}
  };
  const domain=FACES.map((_,i)=>i);
  const read=(root,scope,stack)=>{
    if(stack.has(root)||!scope.length)return;
    stack=new Set(stack).add(root);
    const i=DOC.getLabelInfo(root);const ref=i.isComponent?DOC.getReferredLabel(root):null;
    const proto=ref===null?i:DOC.getLabelInfo(ref);
    if(valid(proto)){labels++;for(const n of scope)give(n,proto,1,'XCAF body/component (inherited)')}
    if(i.isComponent&&valid(i)){labels++;for(const n of scope)give(n,i,3,'XCAF instance')}
    for(const l of DOC.getSubShapes(ref??root)){
      const sub=DOC.getLabelInfo(l);if(!valid(sub)||!sub.shapeHandle)continue;labels++;
      const direct=leaf(sub.shapeHandle,scope);
      if(direct.length===1){give(direct[0],sub,4,'XCAF face (explicit)');continue}
      if(direct.length>1){ambiguous++;continue}
      const contained=within(sub.shapeHandle,scope);
      if(contained.length)for(const n of contained)give(n,sub,2,'XCAF sub-body (inherited)');
      else ambiguous++;
    }
    if(proto.isAssembly)for(const child of DOC.getChildren(ref??root)){
      const c=DOC.getLabelInfo(child);if(!c.shapeHandle)continue;
      const ordered=within(c.shapeHandle,scope);
      if(ordered.length)read(child,ordered,stack);else if(valid(c))ambiguous++;
    }
  };
  if(DOC)for(const r of roots){const i=DOC.getLabelInfo(r);if(i.shapeHandle)read(r,roots.length===1?domain:within(i.shapeHandle,domain),new Set())}
  const matched=colors.filter(c=>c.source==='XCAF face (explicit)').length;
  const applied=colors.filter(c=>c.source!=='fallback'&&c.source!=='ambiguous XCAF').length;
  const hasStyles=typeof input==='string'&&/\b(?:OVER_RIDING_STYLED_ITEM|STYLED_ITEM)\s*\(/i.test(input);
  return {entries:colors,mapped:applied>0,source:DOC?'XCAF':'fallback',matched,ambiguous,applied,labels,hasStyles};
}
// Visibility metadata only: leave baseline geometry, colors and IDs intact.
function navigator14(roots,wire){
 const leaves=[],owned=[]; const own=(h,t)=>{const a=WK.getSubShapes(h,t);owned.push(...a);return a};
 const index=items=>{const m=new Map();for(let i=0;i<items.length;i++){const k=WK.hashCode(items[i],2147483647);if(!m.has(k))m.set(k,[]);m.get(k).push(i)}return h=>(m.get(WK.hashCode(h,2147483647))||[]).filter(i=>WK.isSame(items[i],h))};
 const ids=(a,f)=>[...new Set(a.flatMap(f))];
 try{
 const face=index(FACES),edge=index(EDGES),vert=index(VERTICES);
 const add=(h,kind,fs)=>{const n=leaves.length;leaves.push({h,fs,es:ids(own(h,'edge'),edge),vs:ids(own(h,'vertex'),vert)});return {leaf:n,name:kind+' '+(n+1)}};
 const collect=(h,scope)=>{
   const covered=new Set(),out=[];
   for(const [type,name] of [['solid','Body'],['shell','Shell'],['face','Surface']]){
     const shapes=WK.getShapeType(h)===type?[h]:own(h,type);
     for(const k of shapes){const f=(type==='face'?face(k):ids(own(k,'face'),face)).filter(i=>scope.has(i));if(!f.length||f.every(i=>covered.has(i)))continue;out.push(add(k,name,f));f.forEach(i=>covered.add(i))}
   }
   return out;
 };
 const group=(label,scope,seen)=>{
   if(seen.has(label))return [];
   const i=DOC.getLabelInfo(label),h=i.shapeHandle;if(!h)return [];
   const ref=DOC.getReferredLabel(label)??label,info=DOC.getLabelInfo(ref),next=new Set(seen).add(label);
   const children=[],claimed=new Set();
   if(info.isAssembly)for(const l of DOC.getChildren(ref)){
     const c=DOC.getLabelInfo(l);if(!c.shapeHandle)continue;
     const set=new Set(ids(own(c.shapeHandle,'face'),face).filter(f=>scope.has(f)&&!claimed.has(f)));if(!set.size)continue;
     const nodes=group(l,set,next);if(nodes.length){children.push(...nodes);set.forEach(f=>claimed.add(f))}
   }
   children.push(...collect(h,new Set([...scope].filter(f=>!claimed.has(f)))));
   return children.length?[{name:i.name||info.name||(i.isComponent?'Instance':'Component'),children}]:[];
 };
 let nodes=[];const all=new Set(FACES.map((_,i)=>i));
 if(DOC)for(const r of roots){const h=DOC.getLabelInfo(r).shapeHandle;if(h)nodes.push(...group(r,new Set(ids(own(h,'face'),face)),new Set()))}
 const claimed=new Set(leaves.flatMap(l=>l.fs));if(claimed.size!==all.size)nodes.push(...collect(SHAPE,new Set([...all].filter(i=>!claimed.has(i)))));
 if(nodes.length===1&&nodes[0].children)nodes=nodes[0].children;
 const key=(p,i,j)=>{const a=[p[i],p[i+1],p[i+2]].map(Math.fround).join(','),b=[p[j],p[j+1],p[j+2]].map(Math.fround).join(',');return a<b?a+'|'+b:b+'|'+a};
 const sOwners=[],gOwners=[];
 if(leaves.length===1){for(let i=0;i<wire.edgeGroups.length;i+=3){const n=Math.max(0,wire.edgeGroups[i+1]/3-1);gOwners.push([0]);for(let j=0;j<n;j++)sOwners.push([0])}}
 else{
 const map=new Map();
 for(let k=0;k<leaves.length;k++){
   const w=WK.wireframe(leaves[k].h,{deflection:.12,source:'curve'});
   for(let i=0;i<w.edgeGroups.length;i+=3){const a=w.edgeGroups[i],n=w.edgeGroups[i+1];for(let j=a+3;j<a+n;j+=3){const z=key(w.points,j-3,j);if(!map.has(z))map.set(z,new Set());map.get(z).add(k)}}
 }
 for(let i=0;i<wire.edgeGroups.length;i+=3){const a=wire.edgeGroups[i],n=wire.edgeGroups[i+1],owners=new Set();for(let j=a+3;j<a+n;j+=3){const v=[...(map.get(key(wire.points,j-3,j))||[])];sOwners.push(v);v.forEach(x=>owners.add(x))}gOwners.push([...owners])}
 }
 return {nodes,edgeSize:EDGES.length,leaves:leaves.map(({fs,es,vs})=>({fs,es,vs})),sOwners,gOwners};
 }finally{for(const h of owned)try{WK.release(h)}catch(_){}}
}

function edgeSegments(shape){
  const w=WK.wireframe(shape,{deflection:.12,source:'curve'}),p=w.points,g=w.edgeGroups;
  let count=0;
  for(let i=0;i<g.length;i+=3){let start=g[i],n=g[i+1];if(start%3||n%3||start+n>p.length)throw Error('Invalid edge offsets');count+=Math.max(0,n/3-1)}
  const segments=new Float32Array(count*6);let pos=0;
  for(let i=0;i<g.length;i+=3){const start=g[i],n=g[i+1];for(let j=1;j<n/3;j++){
    let a=start+(j-1)*3,b=start+j*3;
    for(let c=0;c<3;c++)segments[pos++]=p[a+c];
    for(let c=0;c<3;c++)segments[pos++]=p[b+c];
  }}
  return {segments,edgeCount:w.edgeCount};
}
// STEP AP214 independent geometric curves: narrowly scoped reader, not a second solid importer.
// Does not change the OpenCascade geometry, shape IDs, or B-Rep measurements.
function independentCurves23(step){
 const result={items:[],unsupported:0,diagnostics:[]};
 if(typeof step!=='string'||!step.includes('GEOMETRIC_CURVE_SET'))return result;
 if(!/SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/i.test(step)){
   result.diagnostics.push('Independent curves skipped: unsupported or ambiguous length units');return result;
 }
 const data=step.match(/\bDATA\s*;([\s\S]*?)\bENDSEC\s*;/i)?.[1]||'';
 const entities=new Map();const re=/#(\d+)\s*=\s*([A-Z][A-Z_0-9]*)\s*\(([\s\S]*?)\)\s*;/g;
 for(const m of data.matchAll(re))entities.set(+m[1],{kind:m[2],body:m[3]});
 const refs=s=>[...s.matchAll(/#(\d+)/g)].map(m=>+m[1]);
 const get=(id,kind)=>{const e=entities.get(id);return e&&(!kind||e.kind===kind)?e:null};
 const vec=id=>{const e=get(id);if(!e)return null;const a=e.body.match(/\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/);if(!a)return null;const v=a.slice(1).map(Number);return v.every(Number.isFinite)?v:null};
 const unit=v=>{if(!v)return null;const n=Math.hypot(...v);return n>1e-12?v.map(x=>x/n):null};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
 const circle=(id)=>{
   const e=get(id,'CIRCLE');if(!e)return null;const ids=refs(e.body),radius=Number(e.body.match(/,\s*([-+\d.eE]+)\s*$/)?.[1]);
   if(ids.length!==1||!Number.isFinite(radius)||radius<=0)return null;
   const a=get(ids[0],'AXIS2_PLACEMENT_3D'),v=refs(a?.body||'');if(v.length<3)return null;
   const center=vec(v[0]),axis=unit(vec(v[1])),xraw=unit(vec(v[2]));if(!center||!axis||!xraw)return null;
   const x=unit(xraw.map((q,i)=>q-dot(xraw,axis)*axis[i]));if(!x)return null;
   const y=unit(cross(axis,x));if(!y)return null;
   return {id,type:'circle',radius,center,axis,x,y};
 };

 const independent26=(id)=>{
  const e=get(id);if(!e)return null;
  if(e.kind==='CARTESIAN_POINT'){
    const point=vec(id);return point?{id,type:'point',point,marker:'plus'}:null;
  }
  if(e.kind==='TRIMMED_CURVE'){
    const v=refs(e.body);if(v.length!==1)return null;
    const arcCircle=circle(v[0]);
    if(arcCircle){
      const pars=[...e.body.matchAll(/PARAMETER_VALUE\(\s*([-+\d.eE]+)\s*\)/g)].map(m=>Number(m[1]));
      const sense=e.body.match(/,\s*\.(T|F)\.\s*,\s*\.PARAMETER\.\s*$/)?.[1];
      if(pars.length!==2||!pars.every(Number.isFinite)||!sense)return null;
      let sweep=pars[1]-pars[0];if(sense==='F')sweep=-sweep;
      if(Math.abs(sweep)<1e-12||Math.abs(sweep)>2*Math.PI+1e-7)return null;
      return {...arcCircle,id,type:'arc',startAngle:pars[0],sweep};
    }
    const line=get(v[0],'LINE');if(!line)return null;
    const ids=refs(line.body);if(ids.length!==2)return null;
    const origin=vec(ids[0]),vector=get(ids[1],'VECTOR');const directionId=refs(vector?.body||'')[0];const dir=unit(vec(directionId));
    const mag=Number(vector?.body.match(/,\s*([-+\d.eE]+)\s*$/)?.[1]);
    const pars=[...e.body.matchAll(/PARAMETER_VALUE\(\s*([-+\d.eE]+)\s*\)/g)].map(m=>Number(m[1]));
    if(!origin||!dir||!Number.isFinite(mag)||mag<=0||pars.length!==2||!pars.every(Number.isFinite))return null;
    const endpoints=pars.map(t=>origin.map((x,i)=>x+dir[i]*mag*t));
    const length=Math.hypot(...endpoints[0].map((x,i)=>x-endpoints[1][i]));
    if(!(length>1e-10))return null;
    return {id,type:'line',start:endpoints[0],end:endpoints[1],direction:dir,length};
  }
  return null;
 };
 const styles=new Map();
 for(const [id,e] of entities)if(e.kind==='STYLED_ITEM'){
   const r=refs(e.body);if(r.length>=2){const target=r.at(-1);if(!styles.has(target))styles.set(target,r.slice(0,-1))}
 }
 const styleFor=id=>{
   let color='#9eb5ca',dash='none',width=1.5;
   const visited=new Set();const queue=[...(styles.get(id)||[])];
   while(queue.length){const ref=queue.shift();if(visited.has(ref))continue;visited.add(ref);const e=get(ref);if(!e)continue;
     if(e.kind==='COLOUR_RGB'){const n=e.body.match(/,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*$/);if(n){const v=n.slice(1).map(Number);if(v.every(x=>Number.isFinite(x)&&x>=0&&x<=1))color='#'+v.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')}}
     if(e.kind==='DRAUGHTING_PRE_DEFINED_CURVE_FONT')dash=/dashed/i.test(e.body)?'6 4':'none';
     if(e.kind==='CURVE_STYLE'){const m=e.body.match(/POSITIVE_LENGTH_MEASURE\(\s*([-+\d.eE]+)\s*\)/);if(m)width=Math.max(1,Math.min(3,Number(m[1])*8))}
     queue.push(...refs(e.body));
   }
   return {color,dash,width};
 };
 const sets=new Set();
 for(const e of entities.values())if(e.kind==='GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION')for(const id of refs(e.body))if(get(id,'GEOMETRIC_CURVE_SET'))sets.add(id);
 const seen=new Set();
 for(const id of sets)for(const c of refs(get(id).body)){
   if(seen.has(c))continue;seen.add(c);
   const geom=circle(c)||independent26(c);
   if(!geom){result.unsupported++;continue}
   const style=styleFor(c);if(geom.type==='point')style.dash='none';result.items.push({...geom,...style});
 }
 if(result.unsupported)result.diagnostics.push(result.unsupported+' independent curve(s) not supported');
 return result;
}

async function importGeometry(input, job, tessellation){
  const quality=tessellation&&Number.isFinite(tessellation.linear)&&tessellation.linear>0&&Number.isFinite(tessellation.angularDeg)&&tessellation.angularDeg>0? tessellation:{linear:.05,angularDeg:5};
  resetGeometry();GENERATION=job;
  const stage=name=>postMessage({type:'PROGRESS',job,stage:name});
  stage('Importing STEP / XCAF');
  let roots=[],doc=null,combined=false;
  const stepText=typeof input==='string'?input:new TextDecoder().decode(input);
  const independent23=independentCurves23(stepText);
  try{
    doc=WK.importXCAFFromSTEP(stepText);
    roots=doc.getRoots();const hs=roots.map(r=>doc.getLabelInfo(r).shapeHandle);
    if(!hs.length||hs.some(h=>!h))throw Error('Incomplete XCAF roots');
    SHAPE=hs.length===1?hs[0]:WK.makeCompound(hs);combined=hs.length>1;DOC=doc;
  }catch(e){if(doc)try{doc.close()}catch(_){};DOC=null;roots=[];SHAPE=WK.importStep(input)}
  OWN_COLOR_ROOT=combined;
  stage('Enumerating B-Rep faces');
  FACES=WK.getSubShapes(SHAPE,'face');if(!FACES.length)throw Error('No B-Rep faces');
  let colors;
  try{colors=colorsFor(roots,stepText)}catch(e){colors={...colorsFor([],stepText),error:true}}
  stage('Tessellating B-Rep');
  const mesh=WK.meshBatch(FACES,{linearDeflection:quality.linear,angularDeflection:quality.angularDeg*Math.PI/180});
  if(!mesh.triangleCount)throw Error('No triangles generated');
  stage('Topological edges');
  const edge=edgeSegments(SHAPE);
  stage('Preparing display data');
  EDGES=WK.getSubShapes(SHAPE,'edge');VERTICES=WK.getSubShapes(SHAPE,'vertex');
  const vertices=VERTICES.map((v,i)=>({id:i,point:WK.vertexPosition(v)}));
  // Curve groups originate from the same OCCT shape, but edge index equivalence
  // is not assumed unless edge group counts agree. Geometry-only candidates
  // are resolved to a real B-Rep edge by projection in the Worker.
  const wire=WK.wireframe(SHAPE,{deflection:quality.linear,source:'curve'});
  const edgeGroups=[];
  for(let g=0;g<wire.edgeGroups.length;g+=3){const start=wire.edgeGroups[g],count=wire.edgeGroups[g+1];
    if(start%3||count%3||start+count>wire.points.length)continue;
    const pts=[];for(let i=start;i<start+count;i+=3)pts.push(wire.points[i],wire.points[i+1],wire.points[i+2]);
    const groupIndex=g/3, indexed=wire.edgeGroupsIndexed?.[groupIndex];
    if(pts.length>=6)edgeGroups.push({id:groupIndex,edgeId:indexed>=0?indexed:groupIndex,points:pts});
  }

  const kinds=FACES.map(f=>WK.surfaceData(f).kind);
  let navigator=null;try{navigator=navigator14(roots,wire)}catch(e){stage('Part Navigator: '+e.message)}
  const packet={navigator,independent23,type:'COMPLETE',job,mesh,colors,kinds,edgeCount:edge.edgeCount,edgeSegments:edge.segments,faceCount:FACES.length,vertices,edgeGroups};
  const buffers=[mesh.positions.buffer,mesh.normals.buffer,mesh.indices.buffer,mesh.shapeOffsets.buffer,edge.segments.buffer];
  postMessage(packet,[...new Set(buffers)]);
}
// BUILD11: the kernel gives the scalar minimum; accept witnesses only on the selected topology.
const b11Finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const b11Dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const b11Tol=d=>Math.max(1e-6,Math.min(1e-4,Math.abs(d)*1e-7));
const b11Dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const b11Add=(a,b,t)=>({x:a.x+t*b.x,y:a.y+t*b.y,z:a.z+t*b.z});
const b11Cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
function b11Axes(a,b){
  const p=a.point,q=b.point;
  if(![p,q,a.axis,b.axis].every(b11Finite))return null;
  const unit=v=>{const n=Math.hypot(v.x,v.y,v.z);return n>0?b11Add({x:0,y:0,z:0},v,1/n):null};
  const u=unit(a.axis),v=unit(b.axis);if(!u||!v)return null;
  const n=b11Cross(u,v),nn=b11Dot(n,n),w=b11Add(q,p,-1);
  let x,y;
  if(nn<=1e-28){
    x=b11Add(p,u,b11Dot(w,u)/2);y=b11Add(q,v,b11Dot(b11Add(x,q,-1),v));
  }else{
    x=b11Add(p,u,b11Dot(b11Cross(w,v),n)/nn);
    y=b11Add(q,v,b11Dot(b11Cross(w,u),n)/nn);
  }
  if(!b11Finite(x)||!b11Finite(y))return null;
  const delta=b11Add(y,x,-1),value=b11Dist(x,y);
  if(!Number.isFinite(value)||Math.max(Math.abs(b11Dot(delta,u)),Math.abs(b11Dot(delta,v)))>b11Tol(value))return null;
  return {value,points:[x,y],method:'B-Rep infinite axes'};
}
function b11On(shape,p){
  if(!b11Finite(p))return false;
  const vertex=WK.makeVertex(p.x,p.y,p.z);
  try{const d=WK.distanceBetween(vertex,shape);return Number.isFinite(d)&&d>=0&&d<=1e-6}finally{WK.release(vertex)}
}
function b11Witness(a,b,A,B,d){
  const tol=b11Tol(d), owned=[];
  const info=(shape,ref)=>{
    const pointKind=['vertex','independent-point','point-face','point-edge','center','midpoint'].includes(ref.kind);
    const curveKind=['edge','independent-curve'].includes(ref.kind);
    const edges=ref.kind==='face'?WK.getSubShapes(shape,'edge'):curveKind?[shape]:[];
    if(ref.kind==='face')owned.push(...edges);
    const seeds=[];
    const add=p=>{if(b11Finite(p))seeds.push(p)};
    if(ref.kind==='face'){
      try{const bounds=WK.uvBounds(shape);const {uMin,uMax,vMin,vMax}=bounds;
        for(const i of [.5,.15,.85])for(const j of [.5,.15,.85])add(WK.pointOnSurface(shape,uMin+(uMax-uMin)*i,vMin+(vMax-vMin)*j));
      }catch(_){}
    }
    add(ref.point);
    for(const e of edges.slice(0,32))try{const c=WK.curveData(e);for(const k of [0,1,.5,.25,.75,.125,.375,.625,.875])add(WK.curvePointAtParam(e,c.first+(c.last-c.first)*k));}catch(_){}
    const closest=(p,withBoundary)=>{
      if(pointKind)return b11Finite(ref.point)?ref.point:null;
      let best=null,score=Infinity;
      const offer=q=>{if(!b11Finite(q))return;const d=b11Dist(p,q);if(d<score){score=d;best=q}};
      if(ref.kind==='face')try{offer(WK.projectPointOnFace(shape,p))}catch(_){}
      if(curveKind||withBoundary)for(const e of edges.slice(0,32))try{offer(WK.projectPointOnEdge(e,p).point)}catch(_){}
      return best;
    };
    return {seeds,closest};
  };
  try{
    const x=info(a,A),y=info(b,B);
    const good=(p,q)=>b11Finite(p)&&b11Finite(q)&&Math.abs(b11Dist(p,q)-d)<=tol&&b11On(a,p)&&b11On(b,q);
    for(const withBoundary of [false,true])for(const flip of [false,true]){
      const [i,j]=flip?[y,x]:[x,y];
      for(const seed of i.seeds){
        let p=seed;
        for(let k=0;k<14;k++){
          const q=j.closest(p,withBoundary);if(!q)break;
          if(flip?good(q,p):good(p,q))return flip?[q,p]:[p,q];
          const next=i.closest(q,withBoundary);if(!next||b11Dist(p,next)<1e-10)break;p=next;
        }
      }
    }
    return null;
  }finally{for(const e of owned)try{WK.release(e)}catch(_){}}
}

// FIX4: deterministic closest-point candidates for a point against trimmed B-Rep topology.
// All candidates are checked against the original face/edge and OCC minimum.
function fix4PointWitness(p,target,kind,d){
  const owned=[], candidates=[];
  const offer=q=>{if(!b11Finite(q))return;const error=Math.abs(b11Dist(p,q)-d);
    if(error>b11Tol(d))return;
    if(!b11On(target,q))return;
    candidates.push({q,error});
  };
  try{
    if(kind==='face'){
      try{offer(WK.projectPointOnFace(target,p))}catch(_){}
      try{
        const edges=WK.getSubShapes(target,'edge');owned.push(...edges);
        for(const edge of edges){
          try{offer(WK.projectPointOnEdge(edge,p).point)}catch(_){}
          try{const c=WK.curveData(edge);for(const t of [0,1,.5])offer(WK.curvePointAtParam(edge,c.first+(c.last-c.first)*t))}catch(_){}
        }
      }catch(_){}
    }else if(kind==='edge'||kind==='independent-curve'){
      try{offer(WK.projectPointOnEdge(target,p).point)}catch(_){}
    }
    candidates.sort((a,b)=>a.error-b.error||a.q.x-b.q.x||a.q.y-b.q.y||a.q.z-b.q.z);
    return candidates.length?candidates[0].q:null;
  }finally{for(const e of owned)try{WK.release(e)}catch(_){}}
}

// Bounded witness recovery on original parametric geometry, after the BUILD11 path.
function recoverWitness12(a,b,A,B,d){
  const until=performance.now()+6500, tol=b11Tol(d), owned=[];
  let count=0,rejected=false,expired=false;
  const room=()=>{if(count>=4800||performance.now()>=until){expired=true;return false}return true};
  const dist=(p,h)=>{if(!room()||!b11Finite(p))return Infinity;count++;const v=WK.makeVertex(p.x,p.y,p.z);try{const n=WK.distanceBetween(v,h);return Number.isFinite(n)&&n>=0?n:Infinity}finally{WK.release(v)}};
  const own=(h,t)=>{const es=WK.getSubShapes(h,t);owned.push(...es);return es};
  const collect=(h,r)=>{
    const face=r.kind==='face',edges=face?own(h,'edge'):[h],v=own(h,'vertex').map(x=>WK.vertexPosition(x));
    const curves=[];for(const e of edges)try{const {first,last}=WK.curveData(e);if(Number.isFinite(first)&&Number.isFinite(last)&&last>first)curves.push({e,at:t=>WK.curvePointAtParam(e,first+(last-first)*t)})}catch(_){}
    let uv=null;if(face)try{const z=WK.uvBounds(h);if(Object.values(z).every(Number.isFinite))uv=(u,v)=>{const x=z.uMin+(z.uMax-z.uMin)*u,y=z.vMin+(z.vMax-z.vMin)*v;if(!['in','on'].includes(WK.classifyPointOnFace(h,x,y)))return null;return WK.pointOnSurface(h,x,y)}}catch(_){}
    return {h,face,curves,v,uv};
  };
  const accept=(p,q,x,y)=>{
    if(!b11Finite(q)||Math.abs(b11Dist(p,q)-d)>tol)return null;
    if(b11On(x.h,p)&&b11On(y.h,q))return [p,q];rejected=true;return null;
  };
  const partner=(p,x,y)=>{
    if(y.face)try{const z=accept(p,WK.projectPointOnFace(y.h,p),x,y);if(z)return z}catch(_){}
    for(const v of y.v){const z=accept(p,v,x,y);if(z)return z}
    for(const c of y.curves)try{const z=accept(p,WK.projectPointOnEdge(c.e,p).point,x,y);if(z)return z}catch(_){}
    // Recover an interior/boundary candidate from the differential of squared
    // point-to-trimmed-shape distance. Every candidate still needs validation.
    for(const step of [.02,.004,.001]){
      const q={};for(const k of ['x','y','z']){const lo={...p,[k]:p[k]-step},hi={...p,[k]:p[k]+step};const dl=dist(lo,y.h),dh=dist(hi,y.h);q[k]=p[k]-(dh-dl)*(dh+dl)/(4*step)}
      const z=accept(p,q,x,y);if(z)return z;
      try{if(y.face){const t=accept(p,WK.projectPointOnFace(y.h,q),x,y);if(t)return t}}catch(_){}
      for(const c of y.curves)try{const t=accept(p,WK.projectPointOnEdge(c.e,q).point,x,y);if(t)return t}catch(_){}
    }
    return null;
  };
  try{
    const sides=[collect(a,A),collect(b,B)];
    const sources=[];
    for(let side=0;side<2;side++){
      const x=sides[side],y=sides[1-side],order=p=>side?p.slice().reverse():p;
      const test=(p,n)=>Math.abs(n-d)<=tol?partner(p,x,y):null;
      for(const p of x.v){if(!room())break;const z=test(p,dist(p,y.h));if(z)return {points:order(z),status:'WITNESS_OK'}}
      for(const c of x.curves){if(!room())break;count++;const n=WK.distanceBetween(c.e,y.h);if(Number.isFinite(n)&&Math.abs(n-d)<=tol)sources.push({side,at:([t])=>c.at(t),dim:1})}
      if(x.uv)sources.push({side,at:([u,v])=>x.uv(u,v),dim:2});
    }
    sources.sort((a,b)=>a.dim-b.dim);
    for(const {side,at,dim} of sources){
      if(!room())break;
      const x=sides[side],y=sides[1-side];
      const score=t=>{if(!room())return {t,n:Infinity};try{const p=at(t);return {t,p,n:dist(p,y.h)}}catch(_){return {t,n:Infinity}}};
      const samples=[];const grid=dim===1?16:6;
      for(let i=0;i<=grid;i++)for(let j=0;j<=(dim===1?0:grid);j++)samples.push(score(dim===1?[i/grid]:[i/grid,j/grid]));
      samples.sort((a,b)=>a.n-b.n);
      for(let s of samples.slice(0,dim===1?3:5)){
        if(!Number.isFinite(s.n))continue;
        let step=1/grid;
        for(let iter=0;iter<72&&step>=1e-8&&room();iter++){
          if(Math.abs(s.n-d)<=tol){const z=partner(s.p,x,y);if(z)return {points:side?z.reverse():z,status:'WITNESS_OK'}}
          let best=s;
          for(let i=-1;i<=1;i++)for(let j=dim===1?0:-1;j<=(dim===1?0:1);j++){
            if(!i&&!j)continue;
            const t=s.t.map((v,k)=>Math.max(0,Math.min(1,v+step*(k?j:i))));
            if(t.every((v,k)=>v===s.t[k]))continue;
            const q=score(t);if(q.n<best.n)best=q;
          }
          if(best===s)step/=2;else s=best;
        }
      }
    }
    return {points:null,status:expired?'WITNESS_LIMIT':rejected?'WITNESS_INVALID':'WITNESS_MISSING'};
  }finally{for(const e of owned)try{WK.release(e)}catch(_){}}
}

self.onmessage=async ({data:m})=>{
  const job=m.job||0;
  try{
    if(m.type==='INIT'){
      const trace=(id,detail='')=>postMessage({type:'WBOOT',job,id,detail,time:performance.now()});
      trace('WBOOT-002','INIT received');
      const bytes=m.wasm instanceof Uint8Array?m.wasm:new Uint8Array(m.wasm);
      trace('WBOOT-003','WASM '+bytes.byteLength+' byte');
      if(bytes.byteLength<1024||bytes[0]!==0||bytes[1]!==97||bytes[2]!==115||bytes[3]!==109)throw Error('Invalid WASM signature');
      const valid=WebAssembly.validate(bytes);trace('WBOOT-004','WebAssembly.validate='+valid);
      if(!valid)throw Error('Unsupported or invalid WASM');
      trace('WBOOT-005','Diagnostic compilation started');
      const compiled=await WebAssembly.compile(bytes);
      trace('WBOOT-006','Compilation completed: '+(compiled instanceof WebAssembly.Module));
      trace('WBOOT-007','Initializing OpenCascade');
      WK=await OcctKernel.init({wasm:bytes});
      trace('WBOOT-008','Kernel ready');
      postMessage({type:'READY',job});trace('WBOOT-009','READY sent');return;
    }
    if(!WK)throw Error('Kernel not initialized');
    if(m.type==='IMPORT'){await importGeometry(m.data,job,m.tessellation);return}
    if(m.type==='RESOLVE'){
      if(job!==GENERATION)return;
      const point=m.point;
      // An edge can be picked exactly on the boundary, where no face is hit.
      if(m.kind==='edge'&&m.edge!=null){
        const e=EDGES[m.edge];if(!e||!point)throw Error('Invalid edge');
        let p=point;try{const proj=WK.projectPointOnEdge(e,point);if(proj?.point)p=proj.point}catch(_){}
        postMessage({type:'ENTITY_RESULT',job,request:m.request,data:{kind:'edge',edgeId:m.edge,point:p}});return;
      }
      const face=FACES[m.face];if(!face||!point)throw Error('Invalid entity');
      const kind=m.kind;let entity=null;
      if(kind==='face')entity={kind,id:m.face,point:WK.projectPointOnFace(face,point)};
      else if(kind==='point-face')entity={kind,id:m.face,point:WK.projectPointOnFace(face,point)};
      else if(kind==='axis'){
        const d=WK.surfaceData(face);if(d.kind==='cylinder'||d.kind==='cone'||d.kind==='torus')entity={kind,id:m.face,point:d.location,axis:d.axis};
      }else if(kind==='edge'||kind==='point-edge'||kind==='center'||kind==='midpoint'){
        const list=WK.getSubShapes(face,'edge');let best=Infinity,bestEdge=null,bestProj=null;
        for(const edge of list){try{const proj=WK.projectPointOnEdge(edge,point);const pp=proj.point;
          const d=Math.hypot(pp.x-point.x,pp.y-point.y,pp.z-point.z);
          if(d<best){best=d;bestEdge=edge;bestProj=pp}}catch(e){}}
        if(bestEdge){const id=EDGES.findIndex(e=>WK.isSame(e,bestEdge));
          if(id>=0){if(kind==='center'){const d=WK.curveData(bestEdge);if(d.kind==='circle')entity={kind,id,point:d.center,radius:d.radius,axis:d.axis}}
          else if(kind==='midpoint'){const d=WK.curveData(bestEdge);if(d.kind==='line'){const verts=WK.getSubShapes(bestEdge,'vertex');if(verts.length===2){const a=WK.vertexPosition(verts[0]),b=WK.vertexPosition(verts[1]);entity={kind,id,point:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}}}}}
          else entity={kind,id,point:bestProj};}}
      }else if(kind==='vertex'){
        let best=Infinity,bestId=-1,pp=null;
        for(let i=0;i<VERTICES.length;i++){const v=WK.vertexPosition(VERTICES[i]);const d=Math.hypot(v.x-point.x,v.y-point.y,v.z-point.z);if(d<best){best=d;bestId=i;pp=v}}
        if(bestId>=0)entity={kind,id:bestId,point:pp};
      }
      postMessage({type:'ENTITY_RESULT',job,request:m.request,data:entity});return;
    }
    if(m.type==='EDGE_CURVATURE9'){
      if(job!==GENERATION)return;const e=EDGES[m.edge];if(!e)throw Error('Invalid edge');
      const d=WK.curveData(e);postMessage({type:'EDGE_CURVATURE9_RESULT',job,request:m.request,data:{kind:d.kind,radius:d.kind==='circle'?d.radius:null,direction:d.kind==='line'?d.direction:null,axis:d.axis||null,center:d.center||null,point:d.point||null}});return;
    }
    if(m.type==='EDGE_ANGLE_REF'){
      if(job!==GENERATION)return;const e=EDGES[m.edge];if(!e)throw Error('Invalid edge');
      const d=WK.curveData(e);
      const out={kind:d.kind,radius:d.kind==='circle'?d.radius:null,direction:d.kind==='line'?d.direction:null,axis:d.axis||null,center:d.center||null,point:d.point||null,line:d.kind==='line',planar:!!d.axis,tangent:null,projected:null};
      if(m.point){
        try{const proj=WK.projectPointOnEdge(e,m.point);if(proj?.point){out.projected=proj.point;out.tangent=proj.tangent}}catch(_){}
        if(!out.tangent&&Number.isFinite(d.first)&&Number.isFinite(d.last)&&d.last>d.first){
          let best=Infinity,near=null,param=null;
          for(let i=0;i<=32;i++){
            const t=d.first+(d.last-d.first)*i/32;
            try{const p=WK.curvePointAtParam(e,t);const q=m.point;const dist=(p.x-q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2;
              if(dist<best){best=dist;near=p;param=t}}catch(_){}
          }
          if(near&&param!=null){
            out.projected=near;
            try{out.tangent=WK.curveTangent(e,param)}catch(_){}
          }
        }
      }
      // Non-analytic curves can still be geometrically straight or planar.
      // Fit exact samples; accept Line only for collinear samples, Plane only
      // when every sample lies on the fitted plane.
      if(!out.axis&&!out.direction&&['bspline','bezier','offset','other'].includes(d.kind)){
        const pts=[];
        for(let i=0;i<=32;i++)try{
          const p=WK.curvePointAtParam(e,d.first+(d.last-d.first)*i/32);
          if(p&&[p.x,p.y,p.z].every(Number.isFinite))pts.push(p);
        }catch(_){}
        if(pts.length>=3){
          const lo={x:Infinity,y:Infinity,z:Infinity},hi={x:-Infinity,y:-Infinity,z:-Infinity};
          for(const p of pts){
            lo.x=Math.min(lo.x,p.x);lo.y=Math.min(lo.y,p.y);lo.z=Math.min(lo.z,p.z);
            hi.x=Math.max(hi.x,p.x);hi.y=Math.max(hi.y,p.y);hi.z=Math.max(hi.z,p.z);
          }
          const diag=Math.hypot(hi.x-lo.x,hi.y-lo.y,hi.z-lo.z);
          const a=pts[0],b=pts[pts.length-1];
          const u={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},len=Math.hypot(u.x,u.y,u.z);
          let straight=false;
          if(len>1e-12){
            let max=0;
            for(const p of pts){
              const w={x:p.x-a.x,y:p.y-a.y,z:p.z-a.z};
              const cr={x:u.y*w.z-u.z*w.y,y:u.z*w.x-u.x*w.z,z:u.x*w.y-u.y*w.x};
              max=Math.max(max,Math.hypot(cr.x,cr.y,cr.z)/len);
            }
            if(max<=Math.max(1e-9,diag*1e-6)){
              out.line=true;out.direction={x:u.x/len,y:u.y/len,z:u.z/len};straight=true;
            }
          }
          if(!straight&&pts.length>=7){
            const center=pts.reduce((a,p)=>({x:a.x+p.x/pts.length,y:a.y+p.y/pts.length,z:a.z+p.z/pts.length}),{x:0,y:0,z:0});
            const pick=i=>pts[Math.min(pts.length-1,Math.max(0,Math.round(i)))];
            const p0=pick(0),p1=pick(pts.length/3),p2=pick(2*pts.length/3);
            const v1={x:p1.x-p0.x,y:p1.y-p0.y,z:p1.z-p0.z},v2={x:p2.x-p0.x,y:p2.y-p0.y,z:p2.z-p0.z};
            let nx=v1.y*v2.z-v1.z*v2.y,ny=v1.z*v2.x-v1.x*v2.z,nz=v1.x*v2.y-v1.y*v2.x;
            const nlen=Math.hypot(nx,ny,nz);
            if(nlen>1e-12){
              nx/=nlen;ny/=nlen;nz/=nlen;
              let max=0;
              for(const p of pts)max=Math.max(max,Math.abs((p.x-p0.x)*nx+(p.y-p0.y)*ny+(p.z-p0.z)*nz));
              if(max<=Math.max(1e-9,diag*1e-6)){
                out.axis={x:nx,y:ny,z:nz};out.center=center;out.planar=true;
              }
            }
          }
        }
      }
      postMessage({type:'EDGE_ANGLE_REF_RESULT',job,request:m.request,data:out});return;
    }
    if(m.type==='EDGE_GEOMETRY'){
      if(job!==GENERATION)return;const edge=EDGES[m.edge];if(!edge)throw Error('Invalid edge');
      const poly=WK.wireframe(edge,{deflection:.12,source:'curve'});
      postMessage({type:'EDGE_GEOMETRY_RESULT',job,request:m.request,data:Array.from(poly.points)});return;
    }
    // BUILD10: B-Rep-only witness recovery. Samples are seeds on exact OCCT curves,
    // never mesh vertices; candidates are accepted only against OCCT's minimum.
    const witness10=(ea,eb,distance)=>{
      const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
      const length=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
      const tol=Math.max(1e-6,Math.abs(distance)*1e-6);
      const sample=(edge)=>{
        const c=WK.curveData(edge),out=[];
        if(!Number.isFinite(c.first)||!Number.isFinite(c.last)||c.last<c.first)return out;
        const n=32;
        for(let i=0;i<=n;i++){
          try{const pt=WK.curvePointAtParam(edge,c.first+(c.last-c.first)*i/n);if(finite(pt))out.push(pt)}catch(_e){}
        }
        return out;
      };
      let best=null,bestError=Infinity;
      const test=(a,b)=>{if(!finite(a)||!finite(b))return;
        const err=Math.abs(length(a,b)-distance);
        if(err<bestError){bestError=err;best=[a,b]}
      };
      const refine=(seed,source,target,reverse)=>{
        try{
          let p=seed,q=null;
          for(let k=0;k<5;k++){
            q=WK.projectPointOnEdge(target,p).point;
            if(!finite(q))return;
            const next=WK.projectPointOnEdge(source,q).point;
            if(!finite(next))return;
            p=next;
          }
          q=WK.projectPointOnEdge(target,p).point;
          if(!finite(q))return;
          test(...(reverse?[q,p]:[p,q]));
        }catch(_e){}
      };
      for(const pt of sample(ea))refine(pt,ea,eb,false);
      if(bestError>tol)for(const pt of sample(eb))refine(pt,eb,ea,true);
      if(bestError<=tol&&best){
        // Validate that the witnesses belong to their exact B-Rep edges.
        try{
          const pa=WK.projectPointOnEdge(ea,best[0]).point;
          const pb=WK.projectPointOnEdge(eb,best[1]).point;
          if(length(pa,best[0])<=tol&&length(pb,best[1])<=tol)return best;
        }catch(_e){}
      }
      return null;
    };
    if(m.type==='MEASURE_ENTITY'){
      if(job!==GENERATION)return;
      const A=m.a,B=m.b;
      const isPoint=e=>b11Finite(e.point)&&['point-face','point-edge','center','midpoint','vertex','independent-point'].includes(e.kind);
      // BUILD28: resolve independent STEP entities to temporary exact OCC topology.
      // Never approximate trimmed arcs with an untrimmed circle.
      const shape=e=>{
        if(e.kind==='face')return FACES[e.id];
        if(e.kind==='edge')return EDGES[e.edgeId??e.id];
        if(e.kind!=='independent-curve'||!e.geometry)return null;
        const g=e.geometry;
        const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
        let h=null;
        if(g.type==='line'&&valid(g.start)&&valid(g.end))h=WK.makeLineEdge(g.start,g.end);
        else if(g.type==='circle'&&valid(g.center)&&valid(g.axis)&&Number.isFinite(g.radius)&&g.radius>0)h=WK.makeCircleEdge(g.center,g.axis,g.radius);
        else if(g.type==='arc'&&valid(g.arcStart)&&valid(g.arcMid)&&valid(g.arcEnd))h=WK.makeArcEdge(g.arcStart,g.arcMid,g.arcEnd);
        if(h!=null)temp.push(h);
        return h;
      };
      const xyz=p=>({x:p.x,y:p.y,z:p.z}),norm=b11Dist,tolerance=d=>Math.max(1e-6,Math.abs(d)*1e-6);
      let value=null,points=null,method='',temp=[],witnessIssue='WITNESS_MISSING';
      const vertex=p=>{const h=WK.makeVertex(p.x,p.y,p.z);temp.push(h);return h};
      try{
        if(A.kind==='axis'&&B.kind==='axis'){
          const r=b11Axes(A,B);if(r)({value,points,method}=r);
        }else if((A.kind==='axis'&&isPoint(B))||(B.kind==='axis'&&isPoint(A))){
          const e=A.kind==='axis'?A:B,p=e===A?B.point:A.point;
          const n=b11Dot(e.axis,e.axis);
          if(n>0){const q=b11Add(e.point,e.axis,b11Dot(b11Add(p,e.point,-1),e.axis)/n);value=b11Dist(p,q);points=e===A?[q,p]:[p,q];method='B-Rep infinite axis';}
        }else if(A.kind==='axis'||B.kind==='axis'){
          // Distance from an infinite B-Rep axis to a trimmed edge, face or
          // independent curve. A long line edge that covers the full bbox
          // projection represents the infinite axis exactly for bounded topology.
          const axis=A.kind==='axis'?A:B,other=A.kind==='axis'?B:A,target=shape(other),axisIsA=axis===A;
          if(target!=null&&b11Finite(axis.point)&&b11Finite(axis.axis)){
            const an=Math.hypot(axis.axis.x,axis.axis.y,axis.axis.z);
            if(an>0){
              const u={x:axis.axis.x/an,y:axis.axis.y/an,z:axis.axis.z/an};
              const bb=WK.getBoundingBox(target,{precise:false});
              const corners=[];
              for(const x of [bb.xmin,bb.xmax])for(const y of [bb.ymin,bb.ymax])for(const z of [bb.zmin,bb.zmax])corners.push({x,y,z});
              let lo=Infinity,hi=-Infinity;
              for(const c of corners){const t=b11Dot(b11Add(c,axis.point,-1),u);if(t<lo)lo=t;if(t>hi)hi=t;}
              const diag=Math.hypot(bb.xmax-bb.xmin,bb.ymax-bb.ymin,bb.zmax-bb.zmin);
              const margin=Math.max(1e-6,diag*1e-3);
              if(Number.isFinite(lo)&&Number.isFinite(hi)){
                const line=WK.makeLineEdge(b11Add(axis.point,u,lo-margin),b11Add(axis.point,u,hi+margin));
                temp.push(line);
                value=WK.distanceBetween(line,target);method='B-Rep infinite axis';
                if(Number.isFinite(value)&&value>=0){
                  try{
                    const w=b11Witness(line,target,{kind:'edge'},other,value);
                    if(w)points=axisIsA?[w[0],w[1]]:[w[1],w[0]];
                  }catch(_witnessError){}
                }
              }
            }
          }
        }else{
          const a=isPoint(A)?vertex(A.point):shape(A),b=isPoint(B)?vertex(B.point):shape(B);
          if(a!=null&&b!=null){
            value=WK.distanceBetween(a,b);method='OpenCascade B-Rep';
            if(Number.isFinite(value)&&value>=0)try{
              if(isPoint(A)&&isPoint(B))points=[A.point,B.point];
              else if(isPoint(A)||isPoint(B)){
                const flip=isPoint(B),p=flip?B.point:A.point,target=flip?a:b,ref=flip?A:B;
                // FIX4: projection can throw on a trimmed face/edge. Do not let
                // that exception bypass the exact witness recovery for independent points.
                let q=null;
                try{q=ref.kind==='face'?WK.projectPointOnFace(target,p):WK.projectPointOnEdge(target,p).point}catch(_projectionError){}
                if(b11Finite(q)&&b11On(target,q)&&Math.abs(norm(p,q)-value)<=tolerance(value))points=flip?[q,p]:[p,q];
                // Retain the source STEP coordinate as the point-side witness.
                // The other endpoint must lie on the actual trimmed topology.
                if(!points){
                  try{const recovered=fix4PointWitness(p,target,ref.kind,value);
                    if(recovered)points=flip?[recovered,p]:[p,recovered];
                  }catch(_fix4Error){}
                }
                if(!points){
                  try{points=b11Witness(a,b,A,B,value)}catch(_witnessError){points=null}
                }
                if(!points){
                  try{const recovered=recoverWitness12(a,b,A,B,value);points=recovered.points;witnessIssue=recovered.status}
                  catch(_recoveryError){witnessIssue='WITNESS_ERROR'}
                }
                if(points){
                  const fixed=flip?1:0;
                  if(!b11Finite(points[fixed])||norm(points[fixed],p)>tolerance(value)){
                    points=null;witnessIssue='WITNESS_INVALID';
                  }else points[fixed]=p;
                }
              }else{
if(['edge','independent-curve'].includes(A.kind)&&['edge','independent-curve'].includes(B.kind)){
           try {const ca=WK.curveData(a),cb=WK.curveData(b);
           if(ca.kind==='circle'&&cb.kind==='circle'){
             const v=(p,q)=>({x:p.x-q.x,y:p.y-q.y,z:p.z-q.z});
             const dot=(p,q)=>p.x*q.x+p.y*q.y+p.z*q.z;
             const mag=p=>Math.hypot(p.x,p.y,p.z);
             const axis=ca.axis,delta=v(cb.center,ca.center);
             const na=mag(axis),nb=mag(cb.axis);
             const aligned=na>0&&nb>0&&Math.abs(dot(axis,cb.axis)/(na*nb))>1-1e-7;
             const axial=dot(delta,axis)/(na*na);
             const off=v(delta,{x:axis.x*axial,y:axis.y*axial,z:axis.z*axial});
             if(aligned&&mag(off)<1e-6&&Math.abs(ca.radius-cb.radius)<1e-6){
               const direction=ca.xDirection,nd=mag(direction);
               if(nd>0){
                 const pa={x:ca.center.x+ca.radius*direction.x/nd,y:ca.center.y+ca.radius*direction.y/nd,z:ca.center.z+ca.radius*direction.z/nd};
                 const pb=WK.projectPointOnEdge(b,pa).point;
                 const pa2=WK.projectPointOnEdge(a,pb).point;
                 if(Math.abs(norm(pa2,pb)-value)<=tolerance(value)&&norm(pa2,pa)<1e-5)points=[xyz(pa2),xyz(pb)];
               }
             }
           }
           }catch(_witnessError){points=null;}
           if(!points){try{points=witness10(a,b,value)}catch(_e){points=null}}
           if(!points){try{points=b11Witness(a,b,A,B,value)}catch(_e){points=null}}
         }
         
                // FIX5: the exact distance is available even when a curve-to-face
                // closest-point pair is not. The bounded topology-aware fallback
                // must cover curve/face as well as face/face, in either order.
                if(!points&&(A.kind==='face'||B.kind==='face')){
                  try{points=b11Witness(a,b,A,B,value)}catch(_witnessError){witnessIssue='WITNESS_ERROR'}
                }
                if(!points&&(A.kind==='face'||B.kind==='face')){
                  try{
                    const recovered=recoverWitness12(a,b,A,B,value);
                    points=recovered.points;
                    witnessIssue=recovered.status;
                  }catch(_recoveryError){witnessIssue='WITNESS_ERROR'}
                }
              }
            }catch(_){points=null;}
          }
        }
      }finally{for(const h of temp)WK.release(h);}
      if(!Number.isFinite(value)||value<0)value=null;
      if(points&&(!points.every(b11Finite)||value===null||Math.abs(b11Dist(...points)-value)>tolerance(value))){points=null;witnessIssue='WITNESS_INVALID'}
      postMessage({type:'ENTITY_MEASURE_RESULT',job,request:m.request,data:{value,method,points,witnessStatus:points?'WITNESS_OK':witnessIssue}});return;
    }
    if(m.type==='FACE'){if(job!==GENERATION)return;const i=m.face;
      if(i<0||i>=FACES.length)throw Error('Invalid face');
      postMessage({type:'FACE_RESULT',job,request:m.request,face:i,data:WK.surfaceData(FACES[i])});return;
    }
    if(m.type==='DISTANCE'){if(job!==GENERATION)return;
      const a=FACES[m.a],b=FACES[m.b];if(!a||!b)throw Error('Invalid faces');
      postMessage({type:'DISTANCE_RESULT',job,request:m.request,value:WK.distanceBetween(a,b)});return;
    }
    if(m.type==='CURVATURE'){if(job!==GENERATION)return;
      const f=FACES[m.face],uv=WK.uvFromPoint(f,m.point),c=WK.surfaceCurvature(f,uv.u,uv.v);
      postMessage({type:'CURVATURE_RESULT',job,request:m.request,data:c});return;
    }
    if(m.type==='SURFACE_NORMAL'){if(job!==GENERATION)return;
      const f=FACES[m.face],uv=WK.uvFromPoint(f,m.point),n=WK.surfaceNormal(f,uv.u,uv.v);
      postMessage({type:'SURFACE_NORMAL_RESULT',job,request:m.request,data:{normal:[n.x,n.y,n.z],point:m.point}});return;
    }
    if(m.type==='RESET'){resetGeometry();postMessage({type:'RESET_DONE',job});return}
  }catch(e){postMessage({type:'ERROR',job,request:m.request||0,message:String(e?.message||e),stack:String(e?.stack||'')})}
};

