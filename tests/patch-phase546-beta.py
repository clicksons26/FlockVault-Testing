from pathlib import Path
import subprocess
root=Path(__file__).resolve().parent.parent
index=root/'index.html';worker=root/'service-worker.js'
assert subprocess.check_output(['git','hash-object',str(index)],text=True).strip()=='b063222c9597400b52e5ead51b324994d0436134'
assert subprocess.check_output(['git','hash-object',str(worker)],text=True).strip()=='647f50b1b7eec050d397483f4caba2ee64ac60a0'
h=index.read_bytes().decode()
def rep(a,b):
 global h
 assert h.count(a)==1,repr(a)
 h=h.replace(a,b,1)
rep('<section class="panel" id="fvBackupPanel">',(root/'tests/phase546-production-panel.html').read_text().strip()+'\n<section class="panel" id="fvBackupPanel">')
rep('<script src="./acquisitions.js"></script>','<script src="./acquisitions.js"></script><script src="./production-center.js"></script>')
rep('const fvBackupCenter=window.fvInitBackupCenter','const fvProduction=window.fvInitProduction?.(()=>({api,ctx,me,manager}));\nconst fvBackupCenter=window.fvInitBackupCenter')
rep('fvAcquisitions?.sync();fvBackupCenter?.sync();','fvAcquisitions?.sync();fvProduction?.sync();fvBackupCenter?.sync();')
rep("Business:[","Business:[['fv546ProductionPanel','Production & profitability'],")
rep("const managerOnly=new Set(['fv545AcquisitionPanel'","const managerOnly=new Set(['fv546ProductionPanel','fv545AcquisitionPanel'")
rep("if(id==='fv545AcquisitionPanel')window.fv545AcqRefresh?.();","if(id==='fv545AcquisitionPanel')window.fv545AcqRefresh?.();if(id==='fv546ProductionPanel')window.fv546ProductionRefresh?.();")
sw=worker.read_bytes().decode()
assert sw.count('fv-testing-shell-v1-545-acquisitions')==1 and sw.count("'./acquisitions.js'")==1
sw=sw.replace('fv-testing-shell-v1-545-acquisitions','fv-testing-shell-v1-546-production').replace("'./acquisitions.js'","'./acquisitions.js','./production-center.js'")
index.write_bytes(h.encode());worker.write_bytes(sw.encode())
print('Integrated read-only production report into the exact BETA source.')
