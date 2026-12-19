from pathlib import Path
p=Path('index.html');s=p.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
sub('<section class="panel fv46off" id="fv570Panel" hidden>',Path('tests/phase571-breeding-panel.html').read_text()+'\n<section class="panel fv46off" id="fv570Panel" hidden>')
sub('<script id="fv46script">','<script src="breeding-planner.js"></script><script id="fv46script">')
sub("['fvBreedingPanel','Breeding & broody hens'],","['fv571Panel','Breeding season planner'],['fvBreedingPanel','Breeding & broody hens'],")
sub("managerOnly=new Set(['fv570Panel',","managerOnly=new Set(['fv571Panel','fv570Panel',")
sub("selected=id;if(id==='fv570Panel')","selected=id;if(id==='fv571Panel')window.fv571PlannerRefresh?.();if(id==='fv570Panel')")
sub('const grow=window.fvInitGrowoutCenter?.(bridge);','const planner=window.fvInitBreedingPlanner?.(bridge);const grow=window.fvInitGrowoutCenter?.(bridge);')
sub('grow?.sync(signed);document.body','grow?.sync(signed);planner?.sync(signed);document.body')
p.write_text(s)
p=Path('service-worker.js');s=p.read_text()
sub("'fv-testing-shell-v1-570-growout-5631-push-test'","'fv-testing-shell-v1-571-breeding-5631-push-test'")
sub("'./growout-center.js',","'./growout-center.js','./breeding-planner.js',")
p.write_text(s)
