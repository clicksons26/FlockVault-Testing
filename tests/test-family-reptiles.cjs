const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
class El{
 constructor(tag){this.tagName=tag;this.children=[];this._text='';this.style={};this.handlers={};this.classList={contains:()=>false,toggle(){}};this._value='';this.checked=false;this.hidden=false;this.disabled=false;}
 set textContent(t){this._text=String(t);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
 set value(v){this._value=String(v)}get value(){return this._value;}
 append(...children){for(const child of children){this.children.push(child);child.parentElement=this;}}
 prepend(child){this.children.unshift(child);child.parentElement=this;}replaceChildren(...children){this.children=[];this._text='';this.append(...children);}
 addEventListener(k,fn){this.handlers[k]=fn;}setAttribute(k,v){this[k]=v;}scrollIntoView(){}
 findAll(fn){return this.children.flatMap(x=>[...(fn(x)?[x]:[]),...x.findAll(fn)]);}
 querySelectorAll(sel){const parts=sel.split(',').map(s=>s.trim());return this.findAll(x=>parts.some(s=>s.startsWith('#')?x.id===s.slice(1):x.tagName===s));}
 querySelector(sel){return this.querySelectorAll(sel)[0]||null;}click(){return this.handlers.click?.()??this.onclick?.();}
 event(k){return this.handlers[k]?.({preventDefault(){}});}
}
const panel=new El('section');panel.id='fvFamilyCenterPanel';const mk=(tag,id,parent=panel,text='')=>{const e=new El(tag);e.id=id;e.textContent=text;parent.append(e);return e;};
mk('h2','title',panel,'Family');mk('p','intro',panel,'Dogs, cats, litters and care records.');
for(const [tag,id] of [['div','Summary'],['div','Tabs'],['div','TopActions'],['input','Search'],['input','Archived'],['button','Refresh'],['button','Export'],['p','Status']])mk(tag,'fvFamily'+id);
const form=mk('form','fvFamilyForm');mk('h3','fvFamilyFormTitle',form);mk('div','fvFamilyFields',form);mk('button','fvFamilyCancel',form);mk('div','fvFamilyList');
const $=id=>panel.querySelector('#fvFamily'+id),list=$('List');
const date='2026-12-25T00:00:00Z';
const pet=(id,label,species,breed='Example')=>({kind:'pet',id,label,detail:{species,breed},user_id:'test-only',created_at:date,updated_at:date,archived_at:null});
const records=[pet('dog','Test Dog','Dog'),pet('cat','Test Cat','Cat'),pet('other','Test Other','Other'),pet('reptile','Test Gecko','Reptile','Leopard gecko'),{...pet('archived','Archived Snake','Reptile'),archived_at:date}];
let writes=0;
const api={from(table){let action='read',row=null,filters=[],single=false;const q={select(){return q},order(){return q},range(){return q},eq(k,v){filters.push([k,v]);return q},insert(x){action='insert';row=x;return q},update(x){action='update';row=x;return q},single(){single=true;return q},then(resolve,reject){let results=table==='fv_family_records'?records.filter(r=>filters.every(([k,v])=>r[k]===v)):[];if(action==='insert'){const entry={...row,id:'new-'+(++writes),created_at:date,archived_at:null};records.push(entry);results=[entry];}if(action==='update'){for(const r of results)Object.assign(r,row);writes++;}return Promise.resolve({data:single?results[0]:results,error:null}).then(resolve,reject)}};return q}};
const document={getElementById:id=>id===panel.id?panel:null,createElement:tag=>new El(tag)};
const window={__fvBreedingResultsBridge:()=>({api,me:{id:'test-only'},ctx:{farm_id:'mock-beta'}})};
class MockFormData{constructor(form){this.items=form.findAll(x=>x.name&&!x.disabled).map(x=>[x.name,x.value]);}entries(){return this.items;}}
const context={document,window,FormData:MockFormData,Date,URL,console,setInterval(){},setTimeout,clearTimeout};
const src=process.argv[2]||path.join(__dirname,'../family-center.js');vm.runInNewContext(fs.readFileSync(src,'utf8'),context);
const pause=()=>new Promise(r=>setTimeout(r,10)),button=(p,s)=>{const b=p.findAll(x=>x.tagName==='button'&&x.textContent===s)[0];assert(b,'missing: '+s);return b;},field=k=>$('Field_'+k),click=(p,s)=>button(p,s).click(),card=s=>list.findAll(x=>x.tagName==='article'&&x.textContent.includes(s))[0],has=(s)=>assert(list.textContent.includes(s),list.textContent),lacks=s=>assert(!list.textContent.includes(s),list.textContent),submit=async()=>{await form.event('submit');await pause()};
(async()=>{
 window.fvFamilyRefresh();await pause();assert.equal($('Status').textContent,'Private records loaded.');
 has('Test Dog');has('Test Cat');has('Test Other');lacks('Test Gecko');
 click($('Tabs'),'🦎 Reptiles');has('Test Gecko');lacks('Test Dog');lacks('Archived Snake');
 assert(!card('Test Gecko').findAll(x=>x.textContent==='+ Litter').length);
 $('Archived').checked=true;$('Archived').event('change');has('Archived Snake');$('Archived').checked=false;$('Archived').event('change');
 $('Search').value='leopard';$('Search').event('input');has('Test Gecko');lacks('Archived Snake');$('Search').value='';$('Search').event('input');
 click($('TopActions'),'+ Add reptile');assert.equal(field('species').value,'Reptile');field('label').value='Test Dragon';field('breed').value='Bearded dragon';field('vet_date').value='2027-01-05';await submit();
 assert.equal($('Status').textContent,'Record saved.');has('Test Dragon');const dragon=records.find(r=>r.label==='Test Dragon');assert.equal(dragon.detail.species,'Reptile');assert.equal(dragon.detail.breed,'Bearded dragon');
 click(card('Test Dragon'),'📷 Photos');has('Add photo for Test Dragon');click($('Tabs'),'🦎 Reptiles');
 click(card('Test Dragon'),'+ Care / milestone');assert.equal(field('parent_id').value,dragon.id);field('label').value='Test weight';field('weight_value').value='125';await submit();assert.equal($('Status').textContent,'Record saved.');has('125 g');
 click($('Tabs'),'📅 Care reminders');has('Test Dragon');
 click($('Tabs'),'🐾 Litters & puppies');click($('TopActions'),'+ Add litter');const opts=field('parent_id').children.map(x=>x.textContent);assert(opts.some(x=>x.includes('Test Dog')));assert(!opts.some(x=>x.includes('Test Gecko')||x.includes('Test Dragon')));
 click($('Tabs'),'🐕 Dogs, cats & other pets');click(card('Test Other'),'Edit');assert.equal(field('species').value,'Other');field('species').value='Reptile';field('species').event('change');await submit();assert.equal($('Status').textContent,'Record updated.');has('Test Other');
 assert.equal(writes,3);console.log('PASS: dogs/cats/other pets, reptile tab, filter/archive, create/edit, photo controls, weight log, vet reminder, litter filtering.');
})().catch(e=>{console.error(e);process.exit(1)});
