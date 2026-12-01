import {ACTIONS,resolve} from './actions.js'
import {FOOT,H,W,Renderer,preset,parseAppearance} from './renderer.js'
export async function validate(cat){
  const failures=[],grips=[]
  const check=(ok,message)=>{if(!ok&&failures.length<100)failures.push(message)}
  check(cat.looks.length===18&&cat.coats.length===30&&cat.weapons.length===30,'资源数量不匹配')
  check(cat.frame.width===W&&cat.frame.height===H&&cat.frame.origin.join()===FOOT.join()&&FOOT[0]===40&&FOOT[1]===66,'脚底不匹配')
  const r=new Renderer(cat,2)
  await r.prepare('B',true)
  const pixels=(ctx,x,y,w,h)=>ctx.getImageData(x,y,w,h).data
  const src=r.sources.get('parts'),srcCtx=src.getContext('2d')
  const atlas=srcCtx.getImageData(0,0,src.width,src.height)
  const alpha=(x,y)=>atlas.data[(Math.floor(y)*atlas.width+Math.floor(x))*4+3]
  for(const [id,rect] of Object.entries(cat.parts)){
    const [x,y,w,h]=rect
    check(rect.every(Number.isInteger)&&x>=0&&y>=0&&w>0&&h>0&&2*(x+w)<=src.width&&2*(y+h)<=src.height,'非法裁片 '+id)
    let filled=false
    for(let b=2*y;b<2*(y+h)&&!filled;b++)for(let a=2*x;a<2*(x+w);a++)if(alpha(a,b)>32){filled=true;break}
    check(filled,'透明空层 '+id)
  }
  const required=new Set(['bib','strap','spray','flash',...cat.weapons.map(w=>w.id),...cat.coats.map(w=>w.id),
    ...cat.looks.filter(v=>v.id.startsWith('crew-')).map(v=>v.id)])
  for(let i=0;i<6;i++){
    for(const prefix of ['torso','hair','sleeve','arm','hand'])required.add(prefix+i)
    for(let skin=0;skin<6;skin++)required.add('face'+i+'-'+skin)
  }
  for(let i=0;i<3;i++){required.add('boot'+i);required.add('leg'+i)}
  for(const i of [1,3,5])required.add('back'+i)
  for(const a of Object.values(ACTIONS))if(!['empty','fist','carry','stow','ready','strike'].includes(a.mode))required.add('tool-'+a.mode)
  for(const id of required)check(cat.parts[id],'缺少图层 '+id)
  if(failures.length){r.dispose();return {ok:false,failures}}
  for(const w of cat.weapons){
    const [x,y]=cat.parts[w.id]
    for(const [kind,pos] of [['主手',w.grip||[22,23]],...(['步枪','重型'].includes(w.family)?[['托手',w.support||(w.family==='重型'?[39,16]:[40,13])]]:[])]){
      const a=alpha((x+pos[0])*2,(y+pos[1])*2)
      if(a<32){
        let best,dist=Infinity
        for(let j=-5;j<=5;j+=.5)for(let i=-5;i<=5;i+=.5){
          const d=i*i+j*j
          if(d<dist&&alpha((x+pos[0]+i)*2,(y+pos[1]+j)*2)>180){best=[pos[0]+i,pos[1]+j];dist=d}
        }
        grips.push({id:w.id,kind,pos,best})
        check(false,'握点落在空白 '+w.id+' '+kind)
      }
    }
  }
  for(const [id,a] of Object.entries(ACTIONS)){
    check(a.poses.length===4&&a.fps>0&&a.poses.every(p=>p.length===6&&p.every(Number.isFinite)),'非法关键帧 '+id)
    for(const [x,y] of a.poses)check(x>=0&&x<=32&&y>=12&&y<=42,'主手坐标越界 '+id)
  }
  const cv=document.createElement('canvas');cv.width=W;cv.height=H
  const g=cv.getContext('2d',{willReadFrequently:true})
  const borderCases=[]
  let renders=0,referenceFrames=0
  try{
    for(let n=0;n<30;n++){
      const app=preset(cat,n%18)
      app.coat=cat.coats[n].id;app.weapon=cat.weapons[n].id
      app.hair=n%6;app.skin=Math.floor(n/3)%6;app.armor=n%2?'bib':'none'
      parseAppearance(cat,app)
      for(const id of Object.keys(ACTIONS)){
        const a=resolve(cat,app,id)
        const hashes=new Set()
        for(let k=0;k<4;k++){
          g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);g.translate(...FOOT)
          r.draw(g,app,id,k,false,'B')
          const data=pixels(g,0,0,W,H)
          let count=0,border=0,hash=0
          for(let j=3;j<data.length;j+=4){
            const value=data[j]
            if(value>32){
              count++;const px=(j-3)/4
              if(px<W||px>=W*(H-1)||px%W===0||px%W===W-1)border++
            }
            hash=(hash*31+value)|0
          }
          hashes.add(hash);renders++
          check(count>100,'透明人物 '+id+'/'+k)
          if(border>0&&borderCases.length<60)borderCases.push([n,id,k,border])
        }
        check(hashes.size>=2,'动作帧无变化 '+a.id)
      }
    }
    for(let i=0;i<6;i++){
      const tex=r.sources.get('person-'+i+'-anim')
      check(tex.width===256&&tex.height===2268,'原图集尺寸 '+i)
      for(let row=0;row<21;row++)for(let col=0;col<4;col++){
        const raw=pixels(tex.getContext('2d'),col*64,row*108,64,108)
        check(raw.some((v,i)=>i%4===3&&v>32),'原图集空帧 '+[i,row,col]);referenceFrames++
      }
    }
    for(const life of ['child','pregnant']){
      const app={...preset(cat,0),life},a=resolve(cat,app,'heavy')
      check(a.special&&a.row===16&&a.columns.join()===(life==='child'?'0,1':'2,3'),'特殊体型动作不匹配 '+life)
    }
    const probe=preset(cat,0)
    let rejected=0
    for(const frame of [-1,4,.5,NaN]){try{r.draw(g,probe,'idle',frame,false,'B')}catch(e){if(e instanceof RangeError)rejected++}}
    check(rejected===4,'接受了非法帧')
    check(resolve(cat,probe,'unknown').id==='idle','未知动作缺省映射错误')
    check(!borderCases.length,'帧触碰裁剪边界')
    return {ok:!failures.length,parts:Object.keys(cat.parts).length,actions:Object.keys(ACTIONS).length,renders,referenceFrames,failures,grips,borderCases}
  }finally{r.dispose()}
}
