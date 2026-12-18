#!/usr/bin/env python3
"""Aplică imagini hires numite <fbid>.jpg (din folderul dat) direct pe postările Facebook cu fbid= în url."""
import sys,os,glob,json
sys.path.insert(0,os.path.dirname(__file__))
import associate_hires as A
from PIL import Image
src=sys.argv[1];root=A.ROOT
sp,head,D,tail=A.load_social();by={}
for it in D['items']:
    if it.get('src')=='facebook':
        import re
        m=re.search(r'fbid=(\d+)',it.get('url',''))
        if m: by[m.group(1)]=it
os.makedirs(f'{root}/media/fb/t',exist_ok=True);dims={};n=0;miss=0
for f in glob.glob(src+'/*.jpg'):
    i=os.path.basename(f)[:-4]
    if i not in by: miss+=1;continue
    im=Image.open(f).convert('RGB');im.save(f'{root}/media/fb/{i}.webp','WEBP',quality=74,method=6)
    t=im.copy();t.thumbnail((420,420));t.save(f'{root}/media/fb/t/{i}.webp','WEBP',quality=62,method=6)
    it=by[i];it['full']=f'media/fb/{i}.webp';it['img']=f'media/fb/t/{i}.webp'
    big=max(im.size)>=800
    if big: it.pop('lo',None)
    else: it['lo']=1
    dims[f'media/fb/{i}.webp']=list(im.size);dims[f'media/fb/t/{i}.webp']=list(t.size);n+=1
open(sp,'w',encoding='utf-8').write(head+json.dumps(json.dumps(D,ensure_ascii=False,separators=(',',':')),ensure_ascii=False)+tail+'\nwindow.EDART_DIM=Object.assign(window.EDART_DIM||{},'+json.dumps(dims)+');\n')
tot=sum(1 for i in D['items'] if i.get('src')=='facebook');wi=sum(1 for i in D['items'] if i.get('src')=='facebook' and i.get('img'))
print('aplicate',n,'fără post',miss,'| FB cu imagine',wi,'/',tot)
