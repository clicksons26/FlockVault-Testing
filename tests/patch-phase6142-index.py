from pathlib import Path
p=Path('index.html')
s=p.read_bytes().decode('utf-8')
a=s.index('function fvBirdEditableCard(card,r){')
b=s.index(' const statusBox',a)
prefix="""function fvBirdEditableCard(card,r){
 if(!manager)return;
 const edit=text(card,'button','✏️ Edit bird profile');edit.type='button';
 edit.onclick=()=>{if(typeof window.fv6142OpenBirdEditor==='function')void window.fv6142OpenBirdEditor(String(r.id));else alert('Bird editor not loaded. Refresh FlockVault and try again.');};
"""
s=s[:a]+prefix+s[b:]
key="const $=id=>document.getElementById(id),root=$('fvRenameBirdPanel');if(!root)return;"
a=s.rindex('<script>',0,s.index(key));b=s.index('</script>',s.index(key))+len('</script>')
s=s[:a]+'<script src="./bird-profile-editor.js"></script>'+s[b:]
pairs=[
 ('<button id="refresh">🔄 Refresh galleries</button>','<button id="refresh">🔄 Refresh galleries</button><p id="fv6142BirdEditStatus" role="status" aria-live="polite"></p>'),
 ('window.__fvRefreshBirdViews=()=>refresh();','window.__fvRefreshBirdViews=(options)=>refresh(options);'),
 ('async function refresh(){if(!ctx)throw Error(\'Sign in first.\');const [b,p,pr]','async function refresh({preservePage=false}={}){if(!ctx)throw Error(\'Sign in first.\');const [b,p,pr]'),
 ('if(current)await openGallery(current.kind,current.id,current.label);}', 'if(current&&!preservePage)await openGallery(current.kind,current.id,current.label);}'),
 ('function fvAccountUpdate(){window.fv613Sync?.();','function fvAccountUpdate(){window.fv6142EditorSync?.();window.fv613Sync?.();')
]
for old,new in pairs:
 assert s.count(old)==1,(old,s.count(old))
 s=s.replace(old,new)
p.write_bytes(s.encode('utf-8'))
