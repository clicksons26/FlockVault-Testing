from pathlib import Path
p=Path('index.html');s=p.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
sub('<section class="panel hidden" id="fvRenameBirdPanel">',Path('tests/phase570-growout-panel.html').read_text()+'\n<section class="panel hidden" id="fvRenameBirdPanel">')
sub('<script id="fv46script">','<script src="growout-center.js"></script><script id="fv46script">')
sub("Flock:[['viewer','Flock & pens'],","Flock:[['viewer','Flock & pens'],['fv570Panel','Grow-out planner'],")
sub("managerOnly=new Set(['fv551QuickPanel',","managerOnly=new Set(['fv570Panel','fv551QuickPanel',")
sub("selected=id;if(id==='fvFamilyCenterPanel')","selected=id;if(id==='fv570Panel')window.fv570GrowoutRefresh?.();if(id==='fvFamilyCenterPanel')")
sub('const quick=window.fvInitQuickLog?.(bridge);','const grow=window.fvInitGrowoutCenter?.(bridge);const quick=window.fvInitQuickLog?.(bridge);')
sub('quick?.sync(signed);document.body','quick?.sync(signed);grow?.sync(signed);document.body')
p.write_text(s)
