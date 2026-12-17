"""Integrate tested trade UI into the exact 54.2B BETA source only."""
from pathlib import Path
import subprocess,re
root=Path(__file__).resolve().parent.parent
index=root/'index.html'; worker=root/'service-worker.js'
assert subprocess.check_output(['git','hash-object',str(index)],text=True).strip()=='283684756822c2b436d7c1ce624f9bb58647dab4'
assert subprocess.check_output(['git','hash-object',str(worker)],text=True).strip()=='8a5cae7420aa87d4e06d73383eb498b20a0ccdaf'
h=index.read_bytes().decode()
def rep(a,b):
 global h
 assert h.count(a)==1,repr(a)
 h=h.replace(a,b,1)
rep('<section id="fv532" class="card" hidden>',(root/'tests'/'phase543-trade-panel.html').read_text().strip()+'\n<section id="fv532" class="card" hidden>')
rep('<script src="./sales-center.js"></script>','<script src="./sales-center.js"></script><script src="./trade-center.js"></script>')
rep('const fvBackupCenter=window.fvInitBackupCenter', '''const fvTradeCenter=window.fvInitTradeCenter?.(()=>({api,ctx,me,manager}),async b=>{if(b.ctx?.farm_id!==ctx?.farm_id||b.me?.id!==me?.id||b.api!==api)return;await refresh();if(b.ctx?.farm_id!==ctx?.farm_id||b.me?.id!==me?.id||b.api!==api)return;await sLoad();await rLoad();await fLoad()});
const fvBackupCenter=window.fvInitBackupCenter''')
rep('fvReservations?.sync();fvBackupCenter?.sync();','fvReservations?.sync();fvTradeCenter?.sync();fvBackupCenter?.sync();')
rep('saleRecords=data||[];sRefreshBirdOptions();','saleRecords=(data||[]).filter(r=>r.payload?.transaction_kind!==\'trade\');sRefreshBirdOptions();')
rep('void fvSalesCenter?.refreshSales();fvReservations?.refresh();','void fvSalesCenter?.refreshSales();fvReservations?.refresh();void fvTradeCenter?.refresh();')
# Keep farm cash-flow reports inclusive of actual trade cash, but exclude no-cash trades from recognized sale count.
rep("return {type:'sale',date,category:'Farm sale',vendor:String(p.buyer||p.customer||p.description||'Sale'),cents,classification:'',id:r.id}","return {type:p.transaction_kind==='trade'?'trade_cash_in':'sale',date,category:p.transaction_kind==='trade'?'Trade cash received':'Farm sale',vendor:String(p.buyer||p.customer||p.description||'Sale'),cents,classification:'',id:r.id}")
rep("function fExpense(r){const p=r.payload||{};if(p.receipt_vault!==true", "function fExpense(r){const p=r.payload||{};if(p.fv_trade_cash_out_id&&p.voided!==true&&!p._fv_trashed_at&&/^\\d{4}-\\d{2}-\\d{2}$/.test(String(p.purchase_date||''))&&Number.isSafeInteger(Number(p.amount_cents))&&Number(p.amount_cents)>0)return {type:'trade_cash_out',date:p.purchase_date,category:'Trade cash paid',vendor:p.vendor||'',cents:Number(p.amount_cents),classification:'',id:r.id};if(p.receipt_vault!==true")
rep("sales=rows.filter(r=>r.type==='sale'),expenses=rows.filter(r=>r.type==='receipt_expense')","sales=rows.filter(r=>r.type==='sale'||r.type==='trade_cash_in'),expenses=rows.filter(r=>r.type==='receipt_expense'||r.type==='trade_cash_out')")
rep("sales.length+' recognized sale record(s)'","sales.filter(r=>r.type==='sale').length+' recognized sale(s) · '+sales.filter(r=>r.type==='trade_cash_in').length+' cash-in trade(s)'")
rep("expenses.length+' Receipt Vault record(s)'","expenses.filter(r=>r.type==='receipt_expense').length+' Receipt Vault record(s) · '+expenses.filter(r=>r.type==='trade_cash_out').length+' cash-out trade(s)'")
rep("Partial totals only: includes Receipt Vault expenses and recognized farm sale records.","Partial cash-flow totals: includes Receipt Vault expenses, recognized farm sales, and actual trade cash in/out.")
rep("Includes test data and personal/mixed-use purchases.","Excludes test and voided sales; may include personal/mixed-use purchases.")
rep("fLine(timeline,'Sales',g.income,maximum,'income');fLine(timeline,'Receipts',g.spend,maximum,'expense')","fLine(timeline,'Cash income',g.income,maximum,'income');fLine(timeline,'Cash expenses',g.spend,maximum,'expense')")
rep("const counted=(data||[]).filter(r=>r.payload?.is_test!==true&&r.payload?.voided!==true);","const counted=(data||[]).filter(r=>r.payload?.is_test!==true&&r.payload?.voided!==true&&!r.payload?._fv_trashed_at&&(r.payload?.transaction_kind!=='trade'||Number(r.payload?.amount_cents)>0));")
# Explicit trade label in archived bird profile; preserve legacy 'transferred' status semantics.
rep("const currentStatus=fvStatus(r);if(soldBird(r)){","const currentStatus=fvStatus(r);if(r.payload?.fv_trade_out_id){const tradeNote=text(statusBox,'p','🤝 Traded off farm — linked to Farm Trades & Bartering. Inventory status is protected.');tradeNote.className='muted';}if(soldBird(r)){")
# General activity category. Multiple equivalent helpers exist, apply to both.
old="if(r.record_type==='sale')return 'Sales';"
assert h.count(old)==2
h=h.replace(old,"if(r.record_type==='sale')return p.transaction_kind==='trade'?'Trades':'Sales';")
sw=worker.read_bytes().decode()
assert sw.count('fv-testing-shell-v1-542b-pickups')==1 and sw.count("'./sales-center.js'")==1
sw=sw.replace('fv-testing-shell-v1-542b-pickups','fv-testing-shell-v1-543-trades').replace("'./sales-center.js'","'./sales-center.js','./trade-center.js'")
index.write_bytes(h.encode());worker.write_bytes(sw.encode())
print('Exact BETA 54.2B baseline verified; trade form, finance classification and app shell integrated.')
