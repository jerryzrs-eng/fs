# Fallout Shelter 机制研究

本报告讨论普通避难所，只有明确点名处涉及生存模式。证据分三层：官方帮助或游戏内文字支持玩家可见规则；社区拆包和有对照的实测支持特定版本的行为；个人观察用于提出待验证的问题。下列原作结论与岚谷数值实验分别取证。

|场景|可据此设计的行为|证据与限度|
|---|---|---|
|内部事故|火、蟑螂、鼹鼠和辐射蝎在内部发生。失控房会把风险带给其他房间，蝎可换房；电梯作为通路。加速生产失败也能触发内部事故。|Wiki 提供事故分类。长期 FAQ 汇总拆包和计时实验，指出房宽、当前房等级及居民平均等级共同影响强度。单用起火房等级解释后续伤害会高估确定性。[事故词条](https://fallout.fandom.com/wiki/Incident) · [FAQ §6.2–6.4](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-6:-Incidents)|
|外敌与时机|掠夺者、尸鬼、死亡爪从门口进入。人口影响候选敌种；常规自然事故的社区核对表给出掠夺者 14、尸鬼 41、死亡爪 61 人，生存模式死亡爪为 36。开门或电台招人还可能触发额外检查。|拆包给出比较条件，玩家报告补充临界值及版本差异。接连开关门的计数有反例，不能由单次频率推出固定倒计时。[FAQ §6.10–6.16](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-6:-Incidents) · [拆包笔记](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/issues/7)|
|入口与路径|升级大门给调度争取时间，门内可放两人；敌人能沿本层推进、折返和乘梯。第一间有人房和首层尽头是否有梯，会改变拦截机会。|游戏帮助与社区攻略支持入口防守。Reddit 对回访时是否二次交战有布局相关、甚至冲突的观察；没有找到能覆盖所有布局与敌种的官方优先级。本研究用确定性图搜索回答岚谷的路径问题。[游戏文本](https://fallout.fandom.com/wiki/Fallout_Shelter_localization) · [多梯布局玩家记录](https://www.reddit.com/r/falloutshelter/comments/1hpmj1l) · [首层折返讨论](https://www.reddit.com/r/foshelter/comments/1ff03bv)|
|房内自动战斗|同房就位后持续自动结算；动画开火时点与实际扣血可以不同。武器、生命以及宠物战斗加成有影响；扑火靠人手。可把其他房的人调入，原岗位因此减员。|FAQ 作者统一生命后，用全 1 与全 10 属性居民计时比较火、蟑螂、鼹鼠，未发现直接 SPECIAL 伤害增益。E 在升级时积累的生命会间接改变结果。[实验说明](https://www.reddit.com/r/foshelter/comments/8lyinz/testing_for_strength_and_damage/) · [FAQ §6.1、6.6](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-6:-Incidents)|
|个体探索|派出单人，带武器、服装、治疗针和消辐宁，日志记录遭遇与发现。普通外出与弹出的可选地点分开处理，后者进入主动战斗。越远一般风险、优质发现机会越高。|游戏文本列出派遣、可选地点、满包折返。社区记录常规容量为 100 个占仓物品，配方不占同一上限；25 名探索者和任务小队名额分开。[游戏内文字存录](https://fallout.fandom.com/wiki/Fallout_Shelter_localization) · [容量实测](https://www.reddit.com/r/foshelter/comments/4btgaf/explorer_carry_limit_does_not_include_recipes/) · [FAQ §10](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-10:-The-Wasteland)|
|遭遇与掉落|许多日志事件检定居民等级、装备伤害及一项 SPECIAL。野外可得瓶盖、普通/稀有装备、杂物和配方；常规探索中的传奇杂物、传奇配方与传奇成品装备要分别统计。|FAQ 指出现行常规废土不掉传奇武器或服装；不同更新改变传奇杂物产量。Bethesda 确认废土配方要带回才能用。岚谷容许极低概率的传奇成品属于原创决定。[事件拆解](https://www.reddit.com/r/foshelter/comments/1daltwd/the_wasteland_detailed/) · [FAQ §10.6、10.12](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-10:-The-Wasteland) · [Bethesda 制作说明](https://help.bethesda.net/app/answers/detail/a_id/34931/)|
|医疗、死亡与返程|外出低血自动用针，单针恢复最大生命的一半；辐射造成的生命上限损失另需消辐宁。普通模式可付瓶盖复活，生存模式永久死亡。召回后安全返程，耗时约外出一半，到门口领取。|治疗效果、自动使用和半程时间有多方支持；具体触发血线受实现影响。岚谷的 45% 治疗线和免费失联救援属于实验参数。[治疗针](https://fallout.fandom.com/wiki/Stimpak_%28Fallout_Shelter%29) · [玩家 FAQ](https://fallout.fandom.com/wiki/Resources:Fallout_Shelter_FAQ) · [长期战术攻略](https://steamcommunity.com/sharedfiles/filedetails/?id=904883576) · [Bethesda 生存模式](https://help.bethesda.net/app/answers/detail/a_id/34968/)|
|任务|18 人并建监督者办公室后开启；派 1–3 人旅行，到场按房间探索，队员自动开始攻击。玩家可集火、选治疗对象、择机触发暴击，目标完成后回家结算。|开启条件有官方帮助。1.6 官方 YouTube 宣传片说明任务更新背景；人数、重新选敌和暴击取自可交叉核对的攻略，视频介绍不能验证隐藏公式。[Bethesda 开启条件](https://help.bethesda.net/app/answers/detail/a_id/34926/) · [Bethesda 更新影片](https://www.youtube.com/watch?v=KaHdKlSsg54) · [FAQ §20](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-20:-Quests)|

## SPECIAL 要按场景解释

|属性|所内经营|常规探索与主动任务|
|---|---|---|
|S 力量|发电岗位|部分外出事件检查 S；所内自动战斗的直接力量增伤未获计时实验支持。|
|P 感知|净水岗位|部分事件检查 P；任务中降低暴击指示器移动速度。|
|E 耐力|装瓶产线；升级时影响新增生命|累计生命影响三类战斗的容错；外出 E≥11 的辐射抗性结论限常规探索。|
|C 魅力|电台、配对|部分事件检查 C，包括普通模式有价值的杂物事件；任务可设属性准入。|
|I 智力|治疗针、抗辐药生产|部分事件检查 I；没有证据支持所内灭火速度按 I 增长。|
|A 敏捷|食物生产|部分难事件检查 A；主动任务里加快普通攻击。|
|L 幸运|收取额外瓶盖、影响加速成功|提高野外瓶盖收益，在任务中加快暴击蓄积。|

服装可临时增加属性。训练、升级时生命成长、战斗中的直接判定应分别建模。任务中的 P/A/L 作用不能迁移成所内攻速或暴击公式。[属性 FAQ](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-2:-SPECIAL) · [探索 FAQ](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-10:-The-Wasteland) · [任务 FAQ](https://github.com/therabidsquirel/The-Fallout-Shelter-FAQ/wiki/Section-20:-Quests)

## 实测数据如何影响取舍

Akitoru 在 Android 虚拟机普通模式 1.16 做了 2,000 次探索，每组 100 次。主要对照使用 50 级、644 HP、同一强武器、25 针和 25 消辐宁，以每旅行日传奇杂物件数为结果。该研究支持将返程周转时间纳入收益比较；满级强装样本不能给出新手死亡率，也不能推出岚谷传奇武器概率。本文采用配对种子，另行交叉改变属性、武器、药量和时限。[玩家实验、方法与数据表](https://www.reddit.com/r/foshelter/comments/1dcw1s6)

用门口示警保留调人时间、用安全返程给玩家明确止损点，是基于上述证据的设计推断。原作没有为岚谷的房间图、建设券报价或离线协议提供可直接套用的数值。
