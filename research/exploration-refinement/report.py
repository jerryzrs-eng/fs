"""Render the review report from versioned CSVs. No game rules are simulated here."""
import csv
import json
from pathlib import Path

root=Path(__file__).resolve().parent
def read(name):
    with (root/'results'/(name+'.csv')).open() as stream:
        return list(csv.DictReader(stream))
td={(r['arm'],r['scenario']):r for r in read('trip-summary')}
rr=read('recall-summary')
cc=read('campaign-summary')
lines=[]
def prose(s):
    lines.append(s.strip()+'\n')
def table(headers,rows):
    lines.append('| '+' | '.join(headers)+' |')
    lines.append('| '+' | '.join(['---']*len(headers))+' |')
    for row in rows:
        lines.append('| '+' | '.join(str(v) for v in row)+' |')
    lines.append('')
def f(r,k):
    return float(r[k])
def nums(r,keys):
    return [f'{f(r,k):.2f}' for k in keys.split()]
def tr(label,arm='candidate'):
    return td[arm,label]
def campaign(n,role,rhythm,trained,mode,day=90,clinic=True,rotation=False):
    return next(r for r in cc if r['n']==str(n) and r['role']==role and r['rhythm']==rhythm
        and r['kitPolicy']==trained and r['mode']==mode and r['day']==str(day) and
        r['clinic']==str(clinic) and bool(r['rotation'])==rotation and not r['underpowered'])
prose('''# 废土探索收益、培养价值与异常恢复

当前候选继续保留 4 券整备费和一小时默认时限。普通枪、满血、待命的首趟可以选两小时：本样本中两小时平均实领 6.79 券，一小时为 3.38 券。派走唯一工人时，少收的批次和断电损失足以改变这个选择。受伤徒手居民即使只去一小时也有明显阵亡风险。

对照组是 #37 固定源码 b09c98f，实验组是本分支 45256d1 的纯模型。每组 22,016 人次，含 41 种配置和 512 个配对种子；另有 8,192 趟长程幸运对照。两组比较均使用真实复活、领取和 schema 7 存档。参数尚待维护者验收。[固定输入、公式和复现](README.md)

## 首趟时限与正式模型差异

普通居民七维 2、一级、100 HP、信标短铳和两包药。以下现金已扣整备与实付复活，引用空闲工位；药的替代成本另计。抵达生命为生还者均值。''')
rows=[]
for arm,z in [('baseline','#37'),('candidate','候选')]:
    for label,title in [('hours-1','1 小时'),('reference','2 小时'),('hours-3','3 小时召回'),('hours-4','4 小时'),('hours-8','8 小时')]:
        r=tr(label,arm)
        rows.append([z,title,f"{100*f(r,'survival'):.1f}%",*nums(r,'fights returnHP_alive medUsed cash fieldNet items outboundMin returnMin')])
table(['模型','时限','生还','战斗/趟','抵达 HP','耗药','毛券','现金净额','装备/趟','去程分','返程分'],rows)
prose('3 小时行使用正式召回命令。4/8 小时在末次遭遇结清后自动返程。8 券上限使较长行程主要增加掉落机会和药耗。标准满血普通枪的两小时组中 512/512 生还，单组 Wilson 95% 下界为 99.26%；不能据此保证零风险。[原始单趟汇总](results/trip-summary.csv)')
prose('''## 培养、装备与事件

#37 的遭遇分支为工棚、驿站、野生生物，生物有两种外观及正式回合配置。非战斗节点以常规搜索为主，每次另写一条踪迹。候选加入中继箱、碎石坡、背风站棚和空营地。遭遇战优先按原概率及原武器区间结算。未发生战斗或驿站交易时，工棚、中继箱、碎石坡、休整、空营地按 5/2/2/1/1 加权。开局记一次踪迹，此后记录具体结果。失败检修和空营地没有收入。碎石坡失足损失至多 7 HP，至少留 1 HP，低生命可用随行药或折返。休整最多回 4 HP。''')
rows=[]
details={'S':'行囊格数。两小时样本很少装满','P':'发现装备概率','E':'基础耐力 × 等级成长；一级同血量没有额外防护','C':'驿站交易机会','I':'中继箱修复概率','A':'碎石坡通行成功率','L':'已发现装备的品质抽取'}
for stat,desc in details.items():
    a=tr('stat-'+stat); control=tr('reference')
    rows.append([stat,desc,*[f"{f(a,k)-f(control,k):+.3f}" for k in ['cash','items','finalHP']]])
table(['单属性 2→8','影响','Δ 毛券','Δ 装备','Δ 结束 HP'],rows)
rows=[]
for k,t in [('weapon-none','徒手'),('reference','普通枪'),('weapon-arcCarbine','稀有枪'),('weapon-beaconCaster','传奇枪'),('outfit-workGloves','工作手套'),('outfit-surveyCoat','勘探夹克'),('outfit-valleyMantle','巡守披风'),('level-12','等级 12'),('trained-endurance-12','等级 12、耐力 8'),('veteran','等级 12、七维 8'),('wounded','45 HP 普通枪'),('injured-unarmed-1h','45 HP 徒手一小时无药'),('injured-unarmed-med','同条件带两包药'),('long-unarmed-0','徒手八小时无药'),('long-unarmed-4','徒手八小时带四包药')]:
    r=tr(k);rows.append([t,f"{100*f(r,'survival'):.1f}%",*nums(r,'returnHP_alive medUsed revive cash items')])
table(['条件（未注明沿用标准）','生还','抵达 HP','耗药','复活券/次出发','实领券','装备/次出发'],rows)
rare=[tr('long-luck-'+str(n),'candidate-rarity') for n in [2,8]]
prose('七维和服装沿用 effectiveStat；武器品质通过 weaponDamage 的 min/max 起效。最大生命沿用基础 E 和等级，服装 E 不增加最大生命。较强武器缩短回合、减少挨打。长程徒手的连续用药会延后低血折返，携药数量不等价于更高生还。每个幸运组 4,096 名持传奇武器的八小时探索者，幸运 2/8 分别获得稀有装备 %d/%d 件、传奇 %d/%d 件。传奇样本仍少。'%(round(f(rare[0],'rare')*4096),round(f(rare[1],'rare')*4096),round(f(rare[0],'legendary')*4096),round(f(rare[1],'legendary')*4096)))
prose('''## 岗位机会成本与主动召回

复核 #36 的同一窗口，10 人站点唯一电站工人离岗两小时探索加一小时返程。每半小时领取，少 48 券、132 电；窗口末领取一次，少 8 券、22 电。派待命人员的直接差为零。各岗位使用同一名外勤做配对。[240 对生产流水](results/opportunity.json)

下表另用统一的四小时观察期，普通枪、满血、两包药、每半小时收取。下次实际访问时手动复岗。电站离岗会使餐厅和净水站停电，因此全站损失可高于单电站测量。每组 64 个同种子对照，单位为每次出发。''')
rows=[]
for role,title in [('idle','待命'),('power','唯一电站'),('diner','唯一餐厅'),('water','唯一净水')]:
    for mode,label in [('auto1','1h 自动'),('auto2','2h 自动'),('recall45','45 分召回'),('recall90','90 分召回')]:
        r=next(i for i in rr if (i['role'],i['interval'],i['profile'],i['mode'])==(role,'30','armed-full',mode))
        rows.append([title,label,*nums(r,'offPostMinutes lost_production lost_power lost_food lost_water gross netAfterMedicine')])
table(['岗位','命令','返岗/可用分','少收券','少收电','少收食','少收水','毛券','成本后净券'],rows)
prose('![同种子的岗位净收益与主动召回生存率](results/recall.png)')
prose('在同一个四小时窗口内，满血待命者提前至 45 分钟召回会少拿战果；唯一电站工人则可提早行动，减少断供损失。复岗时刻晚于模型抵达时刻。对 45 HP 徒手待命者，以下是主动召回的保命与医疗价值。')
rows=[]
for mode,label in [('auto1','1h 自动'),('auto2','2h 自动'),('recall45','45 分召回'),('recall90','90 分召回')]:
    r=next(i for i in rr if (i['role'],i['interval'],i['profile'],i['mode'])==('idle','30','unarmed-wounded',mode))
    rows.append([label,f"{100*f(r,'survival'):.1f}%",*nums(r,'kits gross fees revive revivalLiability net netAfterMedicine')])
table(['策略','生还','耗药','毛券','整备','实付复活','待付复活','净券','补药占岗后净券'],rows)
prose('诊室没有现金购药。三小时内用原本可发电的同一工人生产并保留药包，每半小时领取时制得 4 包，少收 16 券、132 电，相当于每包 4 券和 33 电。只在末尾领取时制得 1 包，两岗均发 8 券，另少收 22 电。表中最后一列按相同领取频率扣药的边际券成本，电量单独保留。若已有闲置医护与库存，则使用不扣替代岗位成本的净额。满仓物资按实际领取记账。同种子两小时满装备仓组平均发现 %.3f 件，平均本次实领 %.3f 件。[医疗对照](results/medicine.json) · [全部召回对照](results/recall-summary.csv)'%(f(tr('full-store'),'items'),f(tr('full-store'),'banked')))
prose('''## 7、30、90 天联合经营

14 组人口、设施、活跃度与培养方案，各自比较三种探索策略及六个固定种子，共 252 个站点轨迹、756 个可读档核对点。下表为 10 人、低活跃、普通培养、从待命岗位派遣的六局平均。现金单位为券。''')
rows=[]
for day in [7,30,90]:
    for mode,label in [('none','留守'),('occasional','偶尔'),('active','积极')]:
        r=campaign(10,'idle','low','basic',mode,day)
        rows.append([day,label,*nums(r,'starts prod gross fees fieldKits fieldRevive loot orders cash deltaCash')])
table(['天','策略','派遣','生产券','外勤毛券','整备','随行耗药','外勤复活','入库装备','订货件数','钱包','较留守差额'],rows)
prose('下表为第 90 天积极探索与同配置留守组的配对结果。生产损失为留守减探索，可能因事故、人员调配及在岗时间变化而为负。订货支出差额额外受现金、存货和动作预算影响。只把恰好满足既定需求且当时可合法订货的掉落记为替代价值。')
rows=[]
for title,n,role,rhythm,policy,clinic,rotation in [
    ('6 人主电工',6,'generator','low','basic',False,False),('10 人主电工',10,'generator','high','basic',True,False),
    ('10 人无诊室',10,'idle','high','basic',False,False),('10 人有诊室',10,'idle','high','basic',True,False),
    ('10 人已培养',10,'idle','high','trained',True,False),('32 人基础培养',32,'idle','high','basic',True,False),
    ('32 人已培养',32,'idle','high','trained',True,False),('32 人三人轮换',32,'idle','high','trained',True,True)]:
    r=campaign(n,role,rhythm,policy,'active',clinic=clinic,rotation=rotation)
    rows.append([title,*nums(r,'starts alive gross fees fieldRevive lostProduction fieldNet usedLootValue deltaOrderSpend deltaCash')])
table(['场景','趟数','生存人口','外勤毛券','整备','外勤复活','少收生产券','外勤净券含岗位','适配掉落价值','少付订货券','钱包差额'],rows)
prose('''长期收入的主项仍是生产。小站派出唯一工人可能同时损失发电与食水生产。药房能支撑连续出勤，也受工位、供电、领取和基地伤员消耗制约。积极策略有时因伤势、库存或人手不足而很少出发；表中展示实际趟数。装备掉落能满足部分订购，型号和时点不匹配时仍需订购。当前设定每趟最多 8 券、整备 4 券、滚动 24 小时最多派 4 次；即使每日满配额、全数领券，外勤一日毛券至多 32，扣整备最多 16。高活跃站点钱包的累积须结合原生产与外袭账本解释。完整数据可逐行复核最终钱包，避免重复扣诊室或把装备当现金。[全部轨迹](results/campaign-summary.csv)

## 恢复、事务与交接

- 全员阵亡、满床、钱包 82 券、外勤行囊 8 券，同时装备满仓。旧救援报价允许紧急救援；真实部分领取可将钱包补足 90 券。75 券钱包加 8 券行囊和 7 券外袭奖励同样可复活。在外仍生还的居民和存活返程者继续计入全局存活。遗体在途只限制该目标，基地内其他合法死者仍可救援。
- 独立适配在副本中按正式 Action 领取可兑现的券，保留剩余物资。全灭时若可先领钱，先领再按完整钱包重报。只有无法变现的装备时不阻挡救援。13 个对照验证输入存档原样，并用原 #37 reader 双向核对。该适配供 #38 维护者整合，未进入生产包。[可执行示例](recovery.mjs) · [逐例报价](results/recovery.json)
- 按 1/6/12/24/72 小时测多人行程、分段编解码、时钟倒退、离线跨越 12 小时与 32 个事件的边界。复用基地战斗、装备锁、重复召回/领取与双客户端争用回归，新增碎石坡耗药时的写入失败与重试。实际进攻中的入口、返程后无岗位的居民以及满库先领券再腾仓均有测试。[时钟与资格](../../tests/exploration-refinement.test.ts) · [事务](../../tests/storage.test.ts)
- 完整探索画面和 iPhone 实机验收由后续统一集成接手；当前 Classic 可检查岗位提示、随行装备与余药、可取消的召回、部分领取及阵亡接回。[表现层交接](../../docs/V040_PRESENTATION.md) · [生产浏览器用例](../../tests/browser/exploration.spec.ts)''')
(root/'REPORT.md').write_text('\n'.join(lines))
