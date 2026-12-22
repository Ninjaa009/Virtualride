/* scanned vegetation and rock: flora.glb + rocks.glb -> the same shape makeFlora() returns */
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export const KIND=['rain','tall','round','bush','palm','bush2','coco','banana','fern','taro'];
export const LEAF={rain:0,tall:0,round:0,bush:0,bush2:0,palm:1,coco:1,banana:1,fern:1,taro:1};
export const BARK={rain:'bark_rain',tall:'bark_tall',round:'bark_round',bush:'bark_green',bush2:'bark_bush2',palm:'bark_palm',coco:'bark_palm',banana:'bark_green',fern:'bark_green',taro:'bark_green'};
export const FILES=['leaf_trees','leaf_palms','grass_cards','bark_rain','bark_tall','bark_round','bark_green','bark_bush2','bark_palm','rock_moss_c','rock_moss_n'];
export async function loadNature(base,tick){const L=new T.TextureLoader(),G=new GLTFLoader(),X={};
  await Promise.all(FILES.map(async n=>{const t=await L.loadAsync(base+n+'.webp');t.flipY=false;/* glTF uv */if(!n.endsWith('_n'))t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;if(n==='bark_palm')t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true;X[n]=t;tick&&tick()}));
  const M={};for(const f of['flora','rocks']){const g=await G.loadAsync(base+f+'.glb');g.scene.traverse(o=>{if(o.isMesh)M[o.name]=o.geometry})}
  const empty=()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,0,0,0,0],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0],3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,0,0,0],2));g.setIndex([0,1,2]);return g};
  const F={},leaf=(k,l)=>{const g=M[`${k}_${l}_leaf`];if(g.attributes._ao){g.setAttribute('aO',g.attributes._ao);g.deleteAttribute('_ao')}return g};
  for(const k of KIND){F[k]={tex:LEAF[k],lod:[0,1].map(l=>{const lf=leaf(k,l),bk=M[`${k}_${l}_bark`]||empty();let H=0,W=0;for(const g of[lf,bk]){const p=g.attributes.position;for(let i=0;i<p.count;i++){H=Math.max(H,p.getY(i));W=Math.max(W,Math.hypot(p.getX(i),p.getZ(i)))}}return{bark:bk,leaf:lf,H,W}})}}
  F.grass=[leaf('gwild',0),leaf('gwild',1)];F.rice=[leaf('grice',0),leaf('grice',1)];
  return{flora:F,tex:X,leafT:[X.leaf_trees,X.leaf_palms],rock:M}}
