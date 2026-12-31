#!/usr/bin/env python3
"""Offline preflight. Use the trusted main-branch copy for a candidate tree."""
import hashlib, json, re, sys, argparse, base64
from pathlib import Path
def sha(b):
 return hashlib.sha256(b.encode() if isinstance(b,str) else b).hexdigest()
def span(s,a,b):
 if s.count(a)!=1:raise ValueError('missing or duplicate anchor '+a)
 i=s.index(a)
 return s[i:s.index(b,i+len(a))]
def check(root):
 site=root/'sekigahara'
 def file(n):
  p=site/n
  if p.is_symlink() or site.resolve() not in p.resolve().parents:raise ValueError(n)
  return p.read_bytes()
 s=file('index.html').decode();d=file('direct.js').decode();w=file('select.wgsl').decode()
 lib=file('data/bins.js').decode()
 out={}
 skin=file('skin/skin.js').decode()
 draw=file('draw.wgsl').decode()
 out['hada-atlas']=sha(file('img/hada_map.jpg'))
 out['hada-traits']=sha(span(s,'nV={"ishida":','const Xp=new Ae'))
 out['hada-webgl']=sha(span(s,'C.tHada.value=await',',mt={H:rt')+span(s,'if(lord){ hV=mix','vec3 e2=texture(tHada,q,1.6)'))
 out['hada-upload']=sha(span(skin,' function uploadCanvas(tex,label)',' let lastInst,'))
 out['hada-detail']=sha(span(draw,'fn portraitHash61(', '@fragment fn fs(v:Fragment'))
 out['hada-compute']=sha(span(draw,'fn portraitUV(','}')+span(draw[draw.index('fn material('):],'let cell=v.crest.w-1.;','let oil=max('))
 for source,must in [(s,'C.tHada.value=await new ag().loadAsync("img/hada_map.jpg?v=897cc6ca")'),(s,'vH0=texelFetch(tLord,ivec2(5,'),(s,'texture(tHada,q).rgb'),(skin,'@binding(8) var ftPortrait:'),(skin,'o.crest=vec4f(hv.x,hv.z,hv.w,l5.w)'),(skin,'l5=ftUnit[origin+5u]'),(skin,'.concat(maps)'),(draw,'textureSampleGrad(ftPortrait,ftPortraitSampler,q,')]:
  if must not in source:raise ValueError('missing '+must)
 if 'float ana=' in s or 'nostril' in draw or '1.5004,.0030' in draw or 'Y-1.5004' in s:raise ValueError('old nose shading')
 out['list128-chief']=sha(span(file('list128.wgsl').decode(),'  if(b.z==7.){',' let word=x>>5u;'))
 out['skin-kit']=sha(span(file('skin/skin.js').decode(),' if(typ==7u){\n  let origin=', ' if(typ==4u||typ==7u||hero||shadow)'))
 out['expression']=sha(span(file('draw.wgsl').decode(),'@vertex fn vsSpeaking(', 'fn shadeTroop('))
 for must in ["import './skin/skin.js?v=kit141'","['common','select','draw'].map(get)","get('list128')"]:
  if must not in d:raise ValueError('missing '+must)

 for k in ['head','hands']:
  blob,=re.findall('"'+k+r'"\s*:\s*"([^"]+)"',lib)
  out[k]=sha(base64.b64decode(blob,validate=True))
 for label,source,a,b in [
 ('faces-hair-kits',s,'const{sin:Ye,cos:Dn','const W8='),
 ('heads-loader',s,'function iD(n="head")','function oa(n,t=!1)'),
 ('declaration',s,'function R0(n,t,e,i,s,o,a={})','function '),
 ('webgl-kit',s,'u.prepKit=A0=>','u.lordIds=Object.keys(zc)'),
 ('compute-kit',s,'chiefHigh:id=>','},duelEnds:'),
 ('compute-refs',d,' function kitGeometry(who,high)',' const listMode='),
 ('compute-bind',d,'  const kitCmd=shadow===2?mid.cmd:shadow?zCmd:cmd;', '  if(!shadow)drawCoat(pass,coat61);'),
 ('compute-lod',w,' var chiefLevel=5u;', ' if(shadow){'),
 ('compute-dispatch',w,' // One block per chief.', ' lanes[x]=band;'),
 ('webgl-lod',s,'chiefClose=A0==="main"', 'Se===16&&U1.push'),
 ('compute-distance',d,' const chiefLod=E.Q.lod','q.writeBuffer(view,0,params);'),
 ('portrait-src',s,'faceSrc=id=>',',OSAKA=')]:
  out[label]=sha(span(source,a,b))
 for text in ['i.src="data/bins.js"','await ae.loadHero(','Un.own=eV(ln.id)','YM(X0,rt,!1,pt)','mt={H:rt,saihai:pt}','u.lordIds=Object.keys(zc)','./direct.js']:
  if text not in s:raise ValueError('missing reference '+text)
 units=span(s,'UNITS=[{id:"ishida"','],ReplayPoints=')
 out['cast']=re.findall(r'\{id:"(\w+)",name:"([^"]+)"(?:,portrait:"([^"]+)")?',units)
 out['portraits']={x.name:sha(file('img/faces/'+x.name)) for x in sorted((site/'img/faces').glob('*'))if x.is_file()}
 for who,name,p in out['cast']:
  if (p or who+'.jpg')not in out['portraits']:raise ValueError('no portrait '+who)
 mood='mood140-b13b70d0308e.txt'
 if mood not in s or sha(file(mood))!='b13b70d0308e05dd4cebec27688410ff5314a4077a18c7ba89374b4298bc82db':
  raise ValueError('Mood140 expression asset mismatch')
 # Pack119 is valid only with its verified model sources and worker.
 # Regenerate and compare all three arrays before updating these pins.
 if 'pack119-' in d:
  if out['faces-hair-kits']!='775f20b92436debea5dc6f0c0efb24668072cbae47c2e1b6f72b05f8ad16ba73':
   raise ValueError('Pack119 face source changed')
  for path,digest in {
   'kit71-8964c17b4ab4d63c.mjs': '8964c17b4ab4d63ccfc1eeb217021674ee0273b955403b10a2501f1ca5112041',
   'skin/skin.js': 'c7850945f7db708ed95d633d43cfc2e0cef5b40c452f867bfe0b3b9520b49c7a',
   'data/bins.js': 'fc9c01568291bdcfc37b20880175958c6480aa35aef110c16ae464012598f89e',
   'sakon119-82f7ddf82d9e1a61.bin': '82f7ddf82d9e1a610174fccaa5599ddfb56f41f871eaa0b93abaf4ab734002b9',
   'pack119-10a9c7099ef4089b.mjs': '10a9c7099ef4089bcbe4c31f41849bc30c292c71a2f3d622ca985f2ee3886da2',
  }.items():
   if sha(file(path))!=digest or ('119-' in path and path not in d):
    raise ValueError('Pack119 source or asset mismatch: '+path)
 return json.loads(json.dumps(out))
if __name__=='__main__':
 ap=argparse.ArgumentParser()
 ap.add_argument('root',type=Path);ap.add_argument('--propose',metavar='FULL_SHA')
 args=ap.parse_args()
 try:
  now=check(args.root)
  if args.propose:
   if not re.fullmatch('[a-f0-9]{40}',args.propose):raise ValueError('full commit required')
   print(json.dumps(dict(commit=args.propose,approved_hada_upstream='3ea7aa54bfc6613b2d99e38e5a892a9f4bf31cc0',fingerprints=now),ensure_ascii=False,indent=2));sys.exit(0)
  base=json.loads(Path(__file__).with_name('manifest.json').read_text())
  if base.get('approved_hada_upstream')!='3ea7aa54bfc6613b2d99e38e5a892a9f4bf31cc0':raise ValueError('unexpected skin source')
  old=base['fingerprints']
  diff=[k for k in sorted(set(now)|set(old))if now.get(k)!=old.get(k)]
  if 'portraits'in diff:diff.extend(k for k in set(old['portraits'])|set(now['portraits'])if old['portraits'].get(k)!=now['portraits'].get(k))
  if diff:raise ValueError(', '.join(diff))
  print('PASS',base['commit'],len(now['cast']),'unit definitions',len(now['portraits']),'portraits')
 except Exception as e:sys.exit('BLOCK officer audit: '+str(e))
