"""After collect.py, run python organize.py assets.xml texts_english.xml building-data.json.
These three local source files are not part of the deployed planner.
"""
from collections import defaultdict
from functools import lru_cache
from html import unescape
from pathlib import Path
import json,re,sys

def organize(xml,translations,source,buildings):
    text={i:unescape(s) for i,s in re.findall(r'<LineId>(-?\d+)</LineId>\s*<Text>(.*?)</Text>',translations,re.S)}
    assets={}
    for m in re.finditer(r'<Asset>\s*(?:<Template>[^<]+</Template>\s*)?(?:<BaseAssetGUID>[^<]+</BaseAssetGUID>\s*)?<Values>\s*<Standard>\s*<GUID>(\d+)</GUID>',xml):
        assets[int(m[1])]=xml[m.start():xml.find('</Asset>',m.start())]
    @lru_cache(None)
    def field(i,key):
        asset=assets.get(i,'')
        m=re.search(fr'<{key}>(.*?)</{key}>',asset,re.S)
        if m:return m[1]
        base=re.search(r'<BaseAssetGUID>(\d+)',asset)
        return field(int(base[1]),key) if base else ''
    def title(i):return text.get(field(i,'OasisId'),field(i,'Name'))
    def category(i):return text.get(field(i,'ProductCategory'),'')
    def recipe(i,key):
        return [int(j)for j in re.findall(r'<Product>(\d+)</Product>',field(i,'Factory'+key))]
    # Include suppliers without a house effect, which collect.py's original radius filter omits.
    for k,v in source.items():
        i=int(k)
        if k in buildings or not v.get('associatedRegions') or not recipe(i,'Outputs'):continue
        assert not v.get('functionalEffects') and not v.get('publicServiceEffect')
        buildings[k]=dict(id=i,name=v['name']['english'],regions=v['associatedRegions'],group='Production',
                          category=v['buildingCategory']['english'],w=v['width'],h=v['height'],iconPath=v['iconPath'],
                          scope='',range=0,effects=[],tech=[])
    # Match each residence's own Need records, including regional variants of one product.
    needs=defaultdict(lambda:defaultdict(set))
    for b in buildings.values():
        if b['group']!='Homes':continue
        level=int(field(b['id'],'PopulationLevel'))
        workers=int(field(level,'ConnectedWorkforce'))
        tier=int((field(level,'PopulationTier') or 'Level1').removeprefix('Level'))
        b['resident']=dict(tier=tier,portrait=level,workforce=workers,
                           portraitPath=field(level,'IconFilename'),workforcePath=field(workers,'IconFilename'))
        for n in re.findall(r'<Need>(\d+)</Need>',field(b['id'],'NeedsList')):
            prod=int(field(int(n),'NeedProduct'))
            kind=field(int(n),'NeedCategoryType') or 'Public'
            for r in b['regions']:needs[r][prod].add({'Public':'Public Service','Wonders':'Marvels'}.get(kind,kind))
    inputs=defaultdict(lambda:defaultdict(set))
    outputs=defaultdict(set)
    alluses=defaultdict(set)
    for b in buildings.values():
        if b['group']!='Production':continue
        for prod in recipe(b['id'],'Outputs'):
            for r in b['regions']:
                inputs[r][prod].update(recipe(b['id'],'Inputs'))
                outputs[r].add(prod)
                alluses[prod].update(needs[r][prod])
    for n in needs.values():
        for prod,x in n.items():alluses[prod].update(x)
    # Direct consumer goods are final even when harvested, e.g. sardines.
    groups=defaultdict(lambda:defaultdict(lambda:defaultdict(set)))
    def raw(r,prod,kind,final,seen):
        if prod in seen:return
        seen.add(prod)
        groups[r][prod][(kind,'raw')].add(title(final))
        for j in inputs[r].get(prod,()):raw(r,j,kind,final,seen)
    for r,prods in outputs.items():
        for prod in prods:
            classes=needs[r][prod] or alluses[prod]
            if category(prod)=='Construction Material':classes={'Construction'}
            for kind in classes:
                groups[r][prod][(kind,'final')]
                for j in inputs[r][prod]:raw(r,j,kind,prod,set())
    # Only use out-of-province recipes for goods with no local outlet.
    for r,prods in outputs.items():
        for prod in prods:
            if groups[r][prod]:continue
            for other in outputs:
                if other==r:continue
                for (kind,stage),uses in groups[other][prod].items():
                    if stage=='raw':groups[r][prod][(kind,stage)].update(uses)
    for b in buildings.values():
        r=b['regions'][0]
        if b['group']=='Production':
            out=recipe(b['id'],'Outputs')
            if not out:
                b['catalog']=dict(classes=[dict(need='Infrastructure',stage='final')],kind='Support')
                continue
            prod,=out
            paths=groups[r][prod]
            if not paths:paths[('Industry','raw')]
            b['catalog']=dict(product=title(prod),productId=prod,kind=category(prod),
                inputs=[title(j)for j in recipe(b['id'],'Inputs')],
                classes=[dict(need=k,stage=s,**({'supplies':sorted(uses)} if uses else {}))for (k,s),uses in sorted(paths.items())])
        elif b['group']=='Services':
            classes=set()
            for f in b['effects']:
                if f.get('product'):classes.update(needs[r][f['product']])
            if not classes:
                classes=[{'Shrine':'Worship','City Watch':'Public safety','Amenity':'Public safety',
                          'Monument— Marvel':'Marvels','Marvel':'Marvels','Public Service':'Public Service',
                          'Infrastructure Building':'Public Service'}[b['category']]]
            b['catalog']=dict(kind='Service',classes=[dict(need=k,stage='final')for k in sorted(classes)])
if __name__=='__main__':
    assets,translations,source=map(Path,sys.argv[1:])
    file=Path('client/data.json')
    data=json.loads(file.read_text())
    organize(assets.read_text(),translations.read_text(),json.loads(source.read_text()),data['buildings'])
    file.write_text(json.dumps(data,separators=(',',':')))
