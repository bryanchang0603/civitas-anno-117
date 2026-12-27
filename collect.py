"""Run python collect.py /path/to/Anno-117-Layout-Tool/data (revision fddaff6).
Then run organize.py with the matching game assets, English strings and building data.
"""
import sys,json,collections,re
from pathlib import Path
p=Path(sys.argv[1])
def read(k):return json.loads((p/(k+'-data.json')).read_text(encoding='utf8'))
b,e,pools,n=map(read,['building','effect','asset-pool','need'])
def en(x):return (x or {}).get('english','')
def resolve(ids,visited=None):
    if visited is None:visited=set()
    out=set()
    for i in ids:
        if i in visited:continue
        visited.add(i)
        if str(i) in b:out.add(i)
        else:out.update(resolve(pools.get(str(i),{}).get('assets',[]),visited))
    return out
homes={int(k) for k,v in b.items() if en(v.get('buildingCategory')).endswith('Residence')}
def buffs(effect):
    for k in effect.get('buffs',[]):yield e['buffs'][str(k)]['properties']
def detail(i):
    eff=e['effects'][str(i)]
    if eff.get('effectScope') not in ['Radius','StreetDistance']:return []
    targets=sorted(homes&resolve(eff['targets']))
    if not targets:return []
    out=[]
    for props in buffs(eff):
        attrs={k:v.get('AmountOrPercent',0) for k,v in props.get('BuildingUpgrade',{}).get('AdditionalAttributes',{}).items()}
        if attrs:out.append(dict(id=i,targets=targets,attrs=attrs))
        for item in props.get('ResidenceUpgrade',{}).get('ProvidedNeedUpgrade',[]):
            need=n.get(str(item['ProvidedNeed']),{})
            out.append(dict(id=i,targets=targets,attrs=need.get('needAttributes',{}),product=need.get('needProduct',0)))
    return out
data={}
for k,v in b.items():
    cat=en(v.get('buildingCategory'));name=en(v.get('name'));r=v.get('radius') or {}
    if not name or not v.get('associatedRegions'):continue
    if int(k) in homes:g='Homes'
    elif name in ['Dirt Road','Paved Road','Marble Road'] or int(k)==23997:g='Roads'
    elif int(k) in (31120,9035):g='Drainage'
    elif name=='Warehouse' or cat=='Specialist Building':g='Infrastructure'
    elif r.get('type')=='StreetDistance':g='Services'
    elif r and cat not in ('Defensive Building','Harbour Building'):g='Production' if cat!='Recruitment Building' else 'Infrastructure'
    else:continue
    eff=v.get('functionalEffects') or []
    if v.get('publicServiceEffect'):eff=eff+[v['publicServiceEffect']]
    data[int(k)]=dict(id=int(k),iconPath=v.get("iconPath"),name=name,regions=v['associatedRegions'],group=g,category=cat,w=v['width'],h=v['height'],range=r.get('value',0),scope=r.get('type',''),effects=[item for i in eff for item in detail(i)],tech=[])
tech={}
for t in e['effects'].values():
    if t.get('sourceCategory')!='Tech':continue
    for props in buffs(t):
        area=props.get('AreaBuff',{})
        extra=props.get('BuildingUpgrade',{}).get('AdditionalFunctionalEffect')
        pct=area.get('RadiusEffectRangeUpgrade',0)
        need=props.get('ResidenceUpgrade',{}).get('NeedProvidedNeedAttributes',{})
        if not (extra or pct or need):continue
        ids=resolve(t.get('targets') or [x['Target'] for x in area['RadiusEffectRangeTarget']])
        for i,d in data.items():
            additions=[]
            if need:
                prod=[x['ProvidedProduct'] for x in need['ChangeNeedAttributesOf']]
                valid=set(j for a in d['effects'] if a.get('product') in prod for j in a['targets'])&ids
                if not valid:continue
                additions=[dict(id=t['guid'],targets=sorted(valid),attrs={k:v['AmountOrPercent'] for k,v in need['AdditionalNeedAttributes'].items()})]
            elif i not in ids:continue
            elif extra:additions=detail(extra)
            if not (pct or additions):continue
            name=en(t.get('name'))
            q=tech.setdefault(name,dict(name=name,desc=en(t.get('infoDescription')),buildings=[]))
            if i not in q['buildings']:q['buildings'].append(i)
            d['tech'].append(dict(name=name,id=t['guid'],pct=pct,effects=additions))
data[31120].update(scope='Marsh',range=8)
tech['Marsh Drainage']=dict(name='Marsh Drainage',buildings=[9035,31120],desc='Unlock gates and channels for marsh reclamation.')
tech['Raising Sluices']=dict(name='Raising Sluices',buildings=[9035],desc='+80 channel tiles per sluice gate (155 total).')
for t in tech.values():print(t['name'],[data[i]['name'] for i in t['buildings']])
print(len(data),collections.Counter(x['group'] for x in data.values()))
print([x['name'] for x in data.values() if not x['effects'] and x['group']=='Services'])
Path('client/data.json').write_text(json.dumps(dict(buildings=data,technologies=tech),separators=(',',':')))
