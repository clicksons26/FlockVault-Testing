from pathlib import Path
import subprocess
root=Path(__file__).resolve().parent.parent
index=root/'index.html';worker=root/'service-worker.js'
assert subprocess.check_output(['git','hash-object',str(index)],text=True).strip()=='4f0176fa3349ad03f08dd22709b8c88da76ef9ef'
assert subprocess.check_output(['git','hash-object',str(worker)],text=True).strip()=='ecd315c65777143d5dd18667e7500dcd637821d4'
h=index.read_bytes().decode()
def rep(a,b):
 global h
 assert h.count(a)==1,repr(a)
 h=h.replace(a,b,1)
rep('<section class="panel" id="fvBackupPanel">',(root/'tests/phase548-health-panel.html').read_text().strip()+'\n<section class="panel" id="fvBackupPanel">')
rep('<script src="./feed-center.js"></script>','<script src="./feed-center.js"></script><script src="./health-center.js"></script>')
rep('const fvBackupCenter=window.fvInitBackupCenter','const fvHealthCenter=window.fvInitHealthCenter?.(()=>({api,ctx,me,manager}));\nconst fvBackupCenter=window.fvInitBackupCenter')
rep('fvFeedCenter?.sync();fvBackupCenter?.sync();','fvFeedCenter?.sync();fvHealthCenter?.sync();fvBackupCenter?.sync();')
rep("Care:[['fv547FeedPanel','Feed inventory'],","Care:[['fv548HealthPanel','Farm health'],['fv547FeedPanel','Feed inventory'],")
rep("const managerOnly=new Set(['fv547FeedPanel'","const managerOnly=new Set(['fv548HealthPanel','fv547FeedPanel'")
rep("if(id==='fv547FeedPanel')window.fv547FeedRefresh?.();","if(id==='fv547FeedPanel')window.fv547FeedRefresh?.();if(id==='fv548HealthPanel')window.fv548HealthRefresh?.();")
sw=worker.read_bytes().decode()
assert sw.count('fv-testing-shell-v1-547-feed')==1 and sw.count("'./feed-center.js'")==1
sw=sw.replace('fv-testing-shell-v1-547-feed','fv-testing-shell-v1-548-health').replace("'./feed-center.js'","'./feed-center.js','./health-center.js'")
index.write_bytes(h.encode());worker.write_bytes(sw.encode())
print('Integrated health center against exact BETA baseline.')
