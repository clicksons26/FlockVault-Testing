from pathlib import Path
import subprocess
root=Path(__file__).resolve().parent.parent
index=root/'index.html';worker=root/'service-worker.js'
assert subprocess.check_output(['git','hash-object',str(index)],text=True).strip()=='78712502941fa7308c7ac632b07491c5c1d8351f'
assert subprocess.check_output(['git','hash-object',str(worker)],text=True).strip()=='58abfd065a144082fa173a9cd70a7a5256865fa9'
h=index.read_bytes().decode()
def rep(a,b):
 global h
 assert h.count(a)==1,repr(a)
 h=h.replace(a,b,1)
rep('<section class="panel" id="fvBackupPanel">',(root/'tests/phase551-quick-panel.html').read_text().strip()+'\n<section class="panel" id="fvBackupPanel">')
rep('<script src="./task-center.js"></script>','<script src="./task-center.js"></script><script src="./quick-log.js"></script>')
rep('<section class="panel hidden" id="commandCenter"><h2>🌿 Farm Command Center</h2>','<section class="panel hidden" id="commandCenter"><h2>🌿 Farm Command Center</h2><div class="card" id="fv551Dashboard" hidden><h3>Quick log</h3><div class="fv551-grid" id="fv551DashActions"></div><button type="button" id="fv551All">All quick log actions</button></div>')
rep('<strong>FlockVault · Farm menu</strong><div id="fv46groups">','<strong>FlockVault · Farm menu</strong><button type="button" id="fv551Nav" hidden>✍️ Quick log</button><div id="fv46groups">')
rep("Home:[['commandCenter','Dashboard'],","Home:[['commandCenter','Dashboard'],['fv551QuickPanel','Quick log'],")
rep("const managerOnly=new Set(['fv550TaskPanel'","const managerOnly=new Set(['fv551QuickPanel','fv550TaskPanel'")
rep("let signature='initial';function sync(){","const quick=window.fvInitQuickLog?.(bridge);let signature='initial';function sync(){")
rep("$('fv46nav').hidden=!signed;document.body.classList.toggle('fv46',signed);","$('fv46nav').hidden=!signed;quick?.sync(signed);document.body.classList.toggle('fv46',signed);")
# The persistent shortcut is also an active navigation indicator.
rep("function render(){const g=$('fv46groups'),sub=$('fv46sub');","function render(){$('fv551Nav').setAttribute('aria-current',String(selected==='fv551QuickPanel'));const g=$('fv46groups'),sub=$('fv46sub');")
sw=worker.read_bytes().decode()
assert sw.count('fv-testing-shell-v1-550-tasks')==1 and sw.count("'./task-center.js'")==1
sw=sw.replace('fv-testing-shell-v1-550-tasks','fv-testing-shell-v1-551-quicklog').replace("'./task-center.js'","'./task-center.js','./quick-log.js'")
index.write_bytes(h.encode());worker.write_bytes(sw.encode())
print('Integrated Quick Log into exact BETA baseline; existing entry forms unchanged.')
