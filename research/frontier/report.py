"""From research/frontier: python report.py (matplotlib, standard library)."""
import csv, gzip, statistics, itertools, sys
first = "--first" in sys.argv
prefix = "before-" if first else ""
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt

def read(name):
    with gzip.open('results/'+prefix+name+'.csv.gz','rt') as f:
        return [{k:int(v) for k,v in row.items()} for row in csv.DictReader(f)]

def grouped(rows,keys):
    for key,group in itertools.groupby(rows,lambda row:tuple(row[k] for k in keys)):
        yield key,list(group)

def avg(group,key):
    return statistics.mean(r[key] for r in group)

def table(path,header,rows):
    with open('results/'+path+'.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(header); w.writerows(rows)

trip_summary=[]
for key,g in grouped(read('trips'),['stat','weapon','kits','limit']):
    ok=avg(g,'ok')
    # Wilson interval for the probability of completing outward travel alive.
    n=len(g); z=1.96; center=(ok+z*z/(2*n))/(1+z*z/n)
    radius=z*(ok*(1-ok)/n+z*z/(4*n*n))**.5/(1+z*z/n)
    value=avg(g,'itemValue')+avg(g,'cash')
    # Includes a free 60-minute extraction for failed runs.
    hourly=60*value/(avg(g,'elapsed')+60*(1-ok))
    trip_summary.append([*key,n,*[round(v,4) for v in [ok,center-radius,center+radius,avg(g,'used'),avg(g,'cash'),avg(g,'itemValue'),hourly]],*[sum(r[k] for r in g) for k in ['common','rare','legendary']]])
table('before-trips' if first else 'trip-summary',['stat','weapon','kits','limit','n','success','lo95','hi95','kitsPerStart','cashPerStart','itemValuePerStart','valuePerAwayHour','common','rare','legendary'],trip_summary)
raid_summary=[]
for key,g in grouped(read('raids'),['pop','growth','guards','aid']):
    raid_summary.append([*key,len(g),*[round(avg(g,k),4) for k in ['active','won','seconds','wounded','cash','drop']]])
table('before-raids' if first else 'raid-summary',['pop','growth','guards','aid','n','active','won','duration','injuries','cash','commonDrop'],raid_summary)
if first:
    sys.exit(0)
fig,axs=plt.subplots(1,3,figsize=(12,3.8),layout='constrained')
for w,label in enumerate(['Common','Rare','Legendary'],1):
    rows=[r for r in trip_summary if r[:3]==[2,w,2]]
    for ax,col in zip(axs,[5,8,11]):
        ax.plot([r[3]/60 for r in rows],[r[col] for r in rows],'.-',label=label)
for ax,title in zip(axs,['Safe return probability','Kits spent per departure','Voucher-equivalent / away hour']):
    ax.set(title=title,xlabel='Planned hours',xticks=[1,2,4,8]);ax.grid(alpha=.2)
axs[0].legend();fig.savefig('results/exploration.png',dpi=150);plt.close(fig)
fig,ax=plt.subplots(figsize=(6,3.5),layout='constrained')
for guard in range(3):
    rows=[r for r in raid_summary if r[0]>=12 and r[2:4]==[guard,1]]
    ax.plot([r[0] for r in rows],[r[6] for r in rows],'o-',label=str(guard)+' gate guards')
ax.set(title='Defense with one reserve sent to gate',xlabel='Population',ylabel='Repelled fraction',ylim=(-.05,1.05))
ax.legend();ax.grid(alpha=.2);fig.savefig('results/raids.png',dpi=150)

with gzip.open('results/campaign.csv.gz','rt') as f:
    raw=list(csv.DictReader(f))
cols=['trips','losses','used','netExpeditionCash','equipValue','missedWorkHours','raids','escapes','unableMinutes']
campaign=[]
for policy,group in itertools.groupby(raw,lambda row:row['policy']):
    g=list(group)
    campaign.append([policy,len(g),*[round(statistics.mean(float(r[k]) for r in g),3) for k in cols],
                     min(int(r['minFit']) for r in g)])
table('campaign-summary',['policy','vaults',*cols,'minFitAcrossAll'],campaign)
