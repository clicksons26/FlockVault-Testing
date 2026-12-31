from pathlib import Path
p=Path('index.html');s=p.read_bytes().decode('utf-8')
section='''<section class="panel fv46off" id="fv615Panel"><h2>Bulk edit birds</h2><p>Select active birds, choose the fields to update, then review the exact changes before saving.</p><style>
#fv615Panel{min-width:0;overflow-wrap:anywhere}#fv615Panel [hidden],#fv615FlockOpen[hidden],#fv615ProfileOpen[hidden]{display:none!important}
#fv615Panel .fv615-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
#fv615Panel .fv615-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}#fv615Panel .fv615-actions>button{flex:1 1 140px}
#fv615Panel button{min-height:44px;white-space:normal;max-width:100%}#fv615Panel input:not([type=checkbox]),#fv615Panel select{width:100%;box-sizing:border-box;min-width:0}
#fv615Panel .fv615-list{display:grid;gap:5px;max-height:410px;overflow:auto;padding:4px;border:1px solid var(--fv605-border,#c1cfc0);border-radius:9px}
#fv615Panel .fv615-bird,#fv615Panel .fv615-check{display:flex;align-items:center;gap:10px;margin:0;padding:8px;cursor:pointer}
#fv615Panel .fv615-bird{border-bottom:1px solid var(--fv605-border,#c1cfc0);min-height:44px}#fv615Panel .fv615-bird>span{min-width:0;flex:1}#fv615Panel .fv615-bird>span>span,#fv615Panel .fv615-bird strong{display:block}
#fv615Panel input[type=checkbox]{width:20px;height:20px;flex:0 0 20px;margin:0}
#fv615Panel .fv615-field{border:1px solid var(--fv605-border,#c1cfc0);border-radius:8px;padding:8px;min-width:0}
#fv615Panel .fv615-preview{max-height:460px;overflow:auto}#fv615Panel .fv615-preview-row{border-bottom:1px solid var(--fv605-border,#c1cfc0);padding:8px 0}#fv615Panel .fv615-preview-row p{margin:4px 0}
</style><div id="fv615Body"></div></section>'''
pairs=[
 ('<p id="fv6142BirdEditStatus" role="status" aria-live="polite"></p>','<button type="button" id="fv615FlockOpen" class="secondary" hidden>Bulk edit birds</button><p id="fv6142BirdEditStatus" role="status" aria-live="polite"></p>'),
 ('<button type="button" id="fvRenameLoad">🔄 Load saved birds</button>','<button type="button" id="fvRenameLoad">🔄 Load saved birds</button> <button type="button" id="fv615ProfileOpen" class="secondary" hidden>Bulk edit birds</button>'),
 ('<section class="panel hidden" id="registrationPanel">',section+'<section class="panel hidden" id="registrationPanel">'),
 ("['fvRenameBirdPanel','Edit bird profiles'],['loss454'", "['fvRenameBirdPanel','Edit bird profiles'],['fv615Panel','Bulk edit birds'],['loss454'"),
 ("const managerOnly=new Set(['fv613Panel'", "const managerOnly=new Set(['fv615Panel','fv613Panel'"),
 ('function fvAccountUpdate(){window.fv6142EditorSync?.();','function fvAccountUpdate(){window.fv615Sync?.();window.fv6142EditorSync?.();'),
 ('<script src="./bird-profile-editor.js"></script>','<script src="./bird-profile-editor.js"></script><script src="./bulk-bird-editor.js"></script>')
]
for a,b in pairs:
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
p.write_bytes(s.encode('utf-8'))
