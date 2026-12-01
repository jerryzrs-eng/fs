// Adult gestures in the original 32 × 54 local space. Every tuple is one authored key pose:
// near wrist x/y, prop angle, torso lean, body lift (+down), head tilt.
const clips={}
function clip(id,label,fps,mode,poses,feet='stand',loop=true){
  clips[id]={label,fps,mode,poses,feet,loop}
}
clip('idle','待机',3,'carry',[[7,36,14,0,0,0],[9,33,2,-2,-1,-2],[7,36,16,1,0,2],[14,30,-5,0,0,-3]])
clip('walk','行走',7,'carry',[[4,35,24,2,0,2],[8,32,12,0,-1,0],[18,33,-5,-2,0,2],[11,32,4,0,-1,0]],'stride')
clip('turn','转身',6,'carry',[[7,35,12,0,0,0],[11,34,30,3,-1,5],[12,33,20,-3,-1,-4],[8,35,12,0,0,0]],'pivot',false)
clip('lift','乘梯',3,'stow',[[12,29,0,0,0,-4],[12,29,0,-1,-1,-2],[13,30,0,0,0,3],[10,32,0,1,0,1]])
clip('evade','避险',5,'empty',[[11,30,0,-6,3,-7],[13,22,0,-12,6,-10],[12,20,0,-15,7,-11],[11,25,0,-9,4,-6]],'brace')
clip('power','发电站 · 扳手',5,'wrench',[[12,32,20,2,0,3],[17,25,-34,6,-1,5],[22,30,26,12,1,7],[12,33,14,1,0,-3]])
clip('diner','餐厅 · 翻锅',5,'pan',[[11,32,12,0,0,4],[18,32,8,6,1,6],[18,24,-38,-5,-1,-8],[14,29,-8,0,0,-4]])
clip('water','净水 · 转阀',4,'valve',[[14,29,-25,3,0,4],[20,28,0,8,1,7],[19,33,42,11,2,10],[12,33,12,1,0,2]])
clip('medical','医疗 · 检查',4,'medical',[[12,28,-38,0,0,-4],[16,26,-10,5,0,4],[20,29,12,7,1,7],[14,27,-22,3,0,1]])
clip('guard','守卫',4,'ready',[[12,32,8,0,0,0],[14,30,0,1,-1,-5],[16,30,-5,3,0,-3],[13,31,4,0,0,3]])
clip('fire','灭火',7,'extinguisher',[[11,33,8,2,1,4],[16,30,-8,7,2,4],[19,31,0,10,3,7],[17,34,12,7,2,6]],'brace')
clip('train-S','S 力量 · 举重',5,'barbell',[[12,31,10,0,0,2],[15,32,-6,-3,4,-6],[15,23,-10,1,0,-4],[15,16,-2,1,-2,-7]],'brace')
clip('train-P','P 感知 · 观测',4,'scope',[[11,32,-25,0,0,1],[15,24,-22,2,-1,-4],[19,21,-12,6,0,-6],[15,28,15,2,0,4]])
clip('train-E','E 耐力 · 慢跑',8,'empty',[[9,27,0,8,0,2],[16,26,0,6,-2,1],[19,29,0,7,0,3],[13,30,0,5,-2,0]],'stride')
clip('train-C','C 魅力 · 演说',4,'mic',[[11,33,0,0,0,1],[14,26,-25,-3,-1,-4],[17,23,-18,3,-1,-6],[12,27,-35,-4,0,3]])
clip('train-I','I 智力 · 探针',4,'probe',[[10,31,-45,0,0,6],[16,30,8,4,1,8],[19,32,25,7,2,9],[13,24,-58,-3,-1,-6]])
clip('train-A','A 敏捷 · 折返',7,'empty',[[8,29,0,12,3,4],[15,25,0,14,-1,1],[21,24,0,8,-4,-6],[11,33,0,4,2,5]],'vault')
clip('train-L','L 幸运 · 抛签',4,'token',[[11,32,0,1,0,4],[14,26,-24,-4,-1,-7],[17,25,0,0,-1,-12],[15,29,6,4,1,4]])
clip('unarmed','徒手',8,'fist',[[12,29,0,-5,1,-4],[7,28,0,-12,2,-8],[23,26,0,13,0,7],[14,29,0,4,1,2]],'brace',false)
clip('melee','近战挥击',8,'strike',[[11,30,-24,-4,1,-2],[11,22,-83,-12,1,-7],[22,30,37,14,2,7],[12,32,22,3,1,4]],'brace',false)
clip('pistol','单手发射',8,'strike',[[13,32,14,-2,1,-4],[19,28,-2,5,0,-2],[17,25,-17,-7,1,-6],[14,30,6,0,1,0]],'brace',false)
clip('rifle','双手持械',7,'strike',[[13,32,16,-1,1,1],[16,28,2,4,0,-3],[14,26,-8,-5,1,-4],[15,30,9,1,1,2]],'brace',false)
clip('heavy','重型持械',6,'strike',[[11,33,20,-4,2,2],[15,31,4,7,3,-1],[12,28,-13,-9,4,-7],[13,32,12,2,2,4]],'brace',false)
clip('hit','受击',7,'empty',[[12,31,0,0,0,0],[8,25,0,-16,1,-10],[10,28,0,-9,3,-7],[10,33,0,-2,1,-2]],'brace',false)
clip('death','倒地',5,'empty',[[11,32,0,0,0,2],[10,29,0,-8,3,-8],[7,32,0,-9,4,-7],[9,35,0,-3,3,-4]],'fall',false)
export const ACTIONS=clips
export const familyAction={'近战':'melee','手枪':'pistol','步枪':'rifle','重型':'heavy'}
export const originalRows={idle:0,walk:1,power:2,'train-S':4,'train-P':5,'train-A':6,'train-I':7,'train-E':8,'train-C':9,'train-L':10,diner:17,water:18,guard:19,fire:20}
export function resolve(catalog,app,requested){
  let id=Object.hasOwn(ACTIONS,requested)?requested:'idle'
  if(app.life!=='adult'){
    const preg=app.life==='pregnant'
    if(id==='death')return {id,row:16,columns:[preg?3:1],special:true,terminal:true}
    if(!['idle','walk','lift','turn','evade',...(preg?['power']:[])].includes(id))id='evade'
    const row=id==='evade'?16:id==='walk'?(preg?12:15):id==='power'?13:preg?11:14
    return {id,row,columns:id==='evade'?(preg?[2,3]:[0,1]):[0,1,2,3],special:true}
  }
  if(['melee','pistol','rifle','heavy'].includes(id)){
    const weapon=catalog.weapons.find(w=>w.id===app.weapon)
    id=weapon?familyAction[weapon.family]:'unarmed'
  }
  return {id,columns:[0,1,2,3],special:false}
}
export function poseIndex(time,action,length,repeat=false){
  const frame=Math.floor(Math.max(0,time)*ACTIONS[action].fps/1000)
  return ACTIONS[action].loop||repeat?frame%length:Math.min(length-1,frame)
}
