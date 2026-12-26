/* Calamitas Online — interface: decks salvos e montador. */
{
const R=window.CalRules;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let D=null, STARTERS={};
const S={decks:{}, cur:null, curId:null, dirty:false, store:'none', uid:null, db:null, f:{q:'',types:new Set(),cost:'',kw:'',sort:'cost',inDeck:false,reb:false}};

/* ---------- utilidades de UI ---------- */
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',2200);}
function ask(title,text){return new Promise(res=>{$('#askT').textContent=title;$('#askP').textContent=text;const d=$('#dAsk');
 const done=v=>{d.close();$('#askOk').onclick=$('#askX').onclick=null;res(v);}; $('#askOk').onclick=()=>done(true);$('#askX').onclick=()=>done(false);d.showModal();});}
function setSync(kind,txt){const s=$('#sync');s.className=kind;s.querySelector('span').textContent=txt;}
const nc=n=>`--nc:${R.NATCOL[n]||'#999'}`;
function costHtml(c){const k=c.cost; if(!k.tot) return '<span class="cst z" title="Sem custo de energia">–</span>';
 return (k.d?`<span class="cst d" title="${k.d} de energia da nação (D)">${k.d}D</span>`:'')+(k.r?`<span class="cst r" title="${k.r} de energia de qualquer tipo (R)">${k.r}R</span>`:'');}
function kwHtml(text){return esc(text).replace(D.kwRe,(m,g)=>`<span class="kw" data-kw="${esc(g.toLowerCase())}">${g}</span>`);}

/* ---------- armazenamento: nuvem (db) com reserva no navegador ---------- */
const LS='calamitas.decks.v1', LSD='calamitas.draft.v1';
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
async function initStore(){
 let timer=setTimeout(()=>{if(S.store==='none') useLocal('Nuvem não respondeu: decks salvos só neste navegador');},10000);
 try{
  const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
  const uid=user?await user.id():null;
  if(!db||!uid){clearTimeout(timer);useLocal('Sem nuvem: decks salvos só neste navegador');return;}
  S.db=db;S.uid=uid;
  const col=db.collection('data/users/'+uid);
  col.onSnapshot(snap=>{
   clearTimeout(timer);
   const decks={}; for(const d of snap.docs){const v=d.data(); if(v&&v.kind==='deck'){decks[d.id]=structuredClone(v.deck); R.migrate(D,decks[d.id]);}}
   S.decks=decks; if(S.store!=='db'){S.store='db';setSync('ok','Decks salvos na nuvem'); migrateLocal();}
   renderDecks(); if(S.cur) renderDeck();
  },e=>{clearTimeout(timer);useLocal('Nuvem indisponível: decks salvos só neste navegador');});
 }catch(e){clearTimeout(timer);useLocal('Sem nuvem: decks salvos só neste navegador');}
}
function useLocal(msg){if(S.store==='db')return; S.store='local';S.decks=lsGet(LS)||{}; for(const d of Object.values(S.decks)) R.migrate(D,d);setSync('loc',msg);renderDecks();}
async function migrateLocal(){ // decks criados antes da nuvem responder
 const loc=lsGet(LS); if(!loc) return; for(const [id,d] of Object.entries(loc)){ if(!S.decks[id]) await putDeck(id,d,true);} try{localStorage.removeItem(LS);}catch(e){}
}
async function putDeck(id,deck,silent){
 deck.updated=Date.now();
 if(S.store==='db'){
  try{await S.db.collection('data/users/'+S.uid).doc(id).set({kind:'deck',deck});}
  catch(e){ if(e&&e.code==='invalid_argument'){toast('O servidor recusou o salvamento (regras do banco).');} else toast('Não consegui salvar: '+(e&&e.message||'erro'));return false;}
 }else{S.decks[id]=deck; lsSet(LS,S.decks);}
 if(!silent) toast('Deck salvo');
 return true;
}
async function delDeck(id){
 if(S.store==='db'){try{await S.db.collection('data/users/'+S.uid).doc(id).delete();}catch(e){toast('Não consegui excluir');return;}}
 else{delete S.decks[id];lsSet(LS,S.decks);renderDecks();}
}
const newId=()=>'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- vista: meus decks ---------- */
function deckTile(id,d,starter){
 const n=R.total(d), probs=R.validate(D,d), st=R.stats(D,d);
 const tb=R.TYPES.filter(t=>st.byType[t]).map(t=>`${st.byType[t]} ${t.toLowerCase()}`).join(' · ');
 return `<div class="tile" style="${nc(d.nat)}"><div><h3>${esc(d.name)}</h3><div class="small muted">${esc(d.nat)}${d.leader?' · Líder: '+esc(d.leader):''}${d.terr?' · '+esc(d.terr):''}</div></div>
 <div class="row"><span class="badge ${probs.length?'bad':'ok'}">${n} cartas · ${probs.length?probs.length+' problema'+(probs.length>1?'s':''):'válido'}</span>${starter?'':`<span class="small muted">${new Date(d.updated||0).toLocaleDateString('pt-BR')}</span>`}</div>
 <div class="small muted">${esc(tb)}</div>
 <div class="row">${starter?`<button data-act="copyStarter" data-id="${esc(id)}" class="pri">Copiar para meus decks</button>`:
 `<button data-act="edit" data-id="${esc(id)}" class="pri">Editar</button><button data-act="dup" data-id="${esc(id)}">Duplicar</button><button data-act="code" data-id="${esc(id)}">Copiar código</button><button data-act="del" data-id="${esc(id)}" class="warn">Excluir</button>`}</div></div>`;
}
function renderDecks(){
 if(!D) return;
 const ids=Object.keys(S.decks).sort((a,b)=>(S.decks[b].updated||0)-(S.decks[a].updated||0));
 $('#myDecks').innerHTML=ids.length?ids.map(id=>deckTile(id,S.decks[id])).join(''):`<div class="empty">Nenhum deck ainda. Crie um novo ou copie um dos decks iniciais abaixo.</div>`;
 $('#starters').innerHTML=Object.entries(STARTERS).map(([nat,s])=>deckTile(nat,{name:s.nome||('Inicial — '+nat),nat,leader:s.lider||'',terr:s.terr||'',basic:10,cards:s.cards},true)).join('');
}
async function onDeckAct(e){
 const b=e.target.closest('button[data-act]'); if(!b) return; const id=b.dataset.id, a=b.dataset.act;
 if(a==='edit') openDeck(id,structuredClone(S.decks[id]));
 if(a==='dup'){const d=structuredClone(S.decks[id]);d.name+=' (cópia)';const nid=newId();if(await putDeck(nid,d,true)){if(S.store==='local')renderDecks();toast('Deck duplicado');}}
 if(a==='code') showCode(S.decks[id]);
 if(a==='del'){if(await ask('Excluir deck?',`“${S.decks[id].name}” será apagado. Isso não pode ser desfeito.`)) delDeck(id);}
 if(a==='copyStarter'){const S0=STARTERS[id];const d=R.newDeck(id);d.name=S0.nome||('Inicial — '+id);d.leader=S0.lider||'';d.terr=S0.terr||'';d.cards=structuredClone(S0.cards);openDeck(null,d);toast('Cópia aberta: salve para guardar');}
}
function showCode(d){$('#codeTxt').value=R.encode(d);$('#dCode').showModal();$('#codeTxt').select();}

/* ---------- vista: montador ---------- */
async function openDeck(id,deck){
 if(S.dirty&&!(await ask('Descartar alterações?','O deck aberto tem alterações não salvas.'))) return;
 S.curId=id;S.cur=deck;S.dirty=!id;saveDraft();location.hash='#montar';renderAll();
}
function saveDraft(){lsSet(LSD,S.cur?{id:S.curId,deck:S.cur,dirty:S.dirty}:null);}
function touch(){S.dirty=true;saveDraft();renderDeck();renderList();}
function setQty(name,q){const c=D.byName[name]; if(!S.cur||!c) return; q=Math.max(0,Math.min(R.maxCopies(c),q)); if(q) S.cur.cards[name]=q; else delete S.cur.cards[name]; touch();}

function filtered(){
 const f=S.f, q=f.q.trim().toLowerCase(), nat=S.cur?S.cur.nat:null;
 let L=D.cards.filter(c=>c.nat==='Rebelde'?(f.reb||(S.cur&&S.cur.cards[c.n])):(!nat||c.nat===nat));
 if(f.inDeck&&S.cur) L=L.filter(c=>S.cur.cards[c.n]);
 if(f.types.size) L=L.filter(c=>f.types.has(c.t));
 if(f.cost){L=L.filter(c=>{const k=c.cost; if(f.cost==='D') return k.d>0; if(f.cost==='R') return k.r>0&&!k.d; const n=+f.cost; return n>=5?k.tot>=5:k.tot===n;});}
 if(f.kw) L=L.filter(c=>c.kws.some(k=>k.base===f.kw));
 if(q) L=L.filter(c=>(c.n+' '+c.h+' '+c.cl+' '+c.cat+' '+c.t).toLowerCase().includes(q));
 const by={cost:(a,b)=>a.cost.tot-b.cost.tot||a.cost.d-b.cost.d||a.n.localeCompare(b.n,'pt'),name:(a,b)=>a.n.localeCompare(b.n,'pt'),
  type:(a,b)=>R.TYPES.indexOf(a.t)-R.TYPES.indexOf(b.t)||a.cost.tot-b.cost.tot,atk:(a,b)=>(b.a??-1)-(a.a??-1),def:(a,b)=>(b.d??-1)-(a.d??-1)}[f.sort];
 return L.sort(by);
}
/* ---------- artes: art/<arquivo>.jpg, listadas em art/index.json ---------- */
const artSlug0=n=>String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
let REVN=null;function oldNames(n){if(D&&(D.noArtFallback||[]).includes(n))return[];if(!REVN){if(!D)return[];REVN={};try{for(const[o,nw]of Object.entries((D&&D.renames)||{}))(REVN[nw]=REVN[nw]||[]).push(o)}catch(e){}}return REVN[n]||[]}
const artSlug=n=>{const s=artSlug0(n);if(typeof ART==='undefined'||ART.has(s))return s;for(const o of oldNames(n)){const s2=artSlug0(o);if(ART.has(s2))return s2}return s};
let ART=new Set();
fetch('art/index.json',{cache:'no-cache'}).then(r=>r.ok?r.json():[]).then(a=>{ART=new Set(a||[]);if(ART.size){try{renderList()}catch(e){}dispatchEvent(new Event('calamitas-art'))}}).catch(()=>{});
function artHTML(n,cls){const s=artSlug(n);return ART.has(s)?`<img class="art ${cls||''}" src="art/${s}.jpg" alt="" loading="lazy" onerror="this.remove()">`:''}
function cardHtml(c){
 const q=S.cur?(S.cur.cards[c.n]||0):0, mx=R.maxCopies(c);
 const stat=(c.a!=null||c.d!=null)?`<span class="st"><span class="a" title="Ataque">⚔ ${c.a??0}</span><span class="df" title="Defesa">⛨ ${c.d??0}</span></span>`:'<span></span>';
 return `<div class="card ${q?'in':''}" style="${nc(c.nat)}" data-card="${esc(c.n)}" tabindex="0">
 <div class="hd"><span class="nm">${esc(c.n)}</span><span class="cost">${costHtml(c)}</span></div>
 <div class="meta"><span class="tbadge" style="--tc:${R.TYPECOL[c.t]||'#666'}">${esc(c.t)}</span> ${c.cl?'<b>'+esc(c.cl)+'</b>':''}${c.cat?' · '+esc(c.cat):''}</div>
 ${artHTML(c.n,'g')||(window.CalIcons?`<div class="artph g" style="--nc:${R.NATCOL[c.nat]||'#999'}">${CalIcons.emblem(c.nat)}<small>arte em breve</small></div>`:'')}${c.h?`<div class="tx">${kwHtml(c.h)}</div>`:''}
 <div class="ft">${stat}${S.cur?`<span class="qty"><button data-q="-1" aria-label="Tirar uma">−</button><b>${q}</b><button data-q="1" aria-label="Pôr uma" ${q>=mx?'disabled':''}>+</button></span>`:''}</div></div>`;
}
function ltHtml(){const d=S.cur;const Ls=D.leaders.filter(l=>l.nat===d.nat),Ts=D.terr.filter(t=>t.nat==='Neutro'||t.nat===d.nat);
 const lc=l=>`<div class="card ltc ${d.leader===l.n?'sel':''}" style="${nc(l.nat)}" data-pickleader="${esc(l.n)}" tabindex="0">
 <div class="hd"><span class="nm">${esc(l.n)}</span><span class="cost"><span class="cst z">Líder</span></span></div>
 <div class="meta"><span class="tbadge" style="--tc:#8a5a00">Líder</span> ${l.cl?'<b>'+esc(l.cl)+'</b>':''}${l.cat?' · '+esc(l.cat):''}</div>
 ${artHTML(l.n,'g')||(window.CalIcons?`<div class="artph g" style="--nc:${R.NATCOL[l.nat]||'#999'}">${CalIcons.emblem(l.nat)}<small>arte em breve</small></div>`:'')}<div class="tx">${kwHtml(l.h||'')}</div>
 <div class="ft"><span class="st"><span class="a" title="Ataque">⚔ ${l.a??0}</span><span class="df" title="Defesa (vida)">⛨ ${l.d??0}</span></span><button class="small">${d.leader===l.n?'✓ Escolhido':'Escolher'}</button></div></div>`;
 const tc=t=>`<div class="card ltc ${d.terr===t.n?'sel':''}" style="${nc(t.nat==='Neutro'?'Rebeldes':t.nat)}" data-pickterr="${esc(t.n)}" tabindex="0">
 <div class="hd"><span class="nm">${esc(t.n)}</span><span class="cost"><span class="cst z">Terr.</span></span></div>
 <div class="meta"><span class="tbadge" style="--tc:#3a7a4a">Território</span> ${t.nat==='Neutro'?'Neutro (qualquer deck)':esc(t.nat)}</div>
 ${artHTML(t.n,'g')}<div class="tx"><b>No seu campo:</b> ${kwHtml(t.b||'')}</div><div class="tx"><b>Ocupação:</b> ${esc(t.o||'Nenhuma.')}</div>
 <div class="ft"><span></span><button class="small">${d.terr===t.n?'✓ Escolhido':'Escolher'}</button></div></div>`;
 return `<details class="ltsec" ${S.ltClosed?'':'open'}><summary>Líder e Território do deck <span class="muted small">(clique para escolher; clique de novo para tirar)</span></summary>
 <h4>Líderes (${esc(d.nat)})</h4><div class="ltg">${Ls.map(lc).join('')||'<p class="muted small">Nenhum Líder nesta nação.</p>'}</div>
 <h4>Territórios</h4><p class="muted small">Ainda não funcionam na partida online: por enquanto valem só na mesa física.</p><div class="ltg">${Ts.map(tc).join('')}</div></details>`}
function renderList(){
 if(!S.cur){$('#list').innerHTML='<div class="empty">Abra ou crie um deck em “Meus decks” para montar.</div>';$('#count').textContent='';return;}
 const L=filtered(); $('#count').textContent=`${L.length} cartas`;
 $('#list').innerHTML=ltHtml()+(L.length?L.map(cardHtml).join(''):'<div class="empty">Nenhuma carta com esses filtros.</div>');{const dt=$('#list .ltsec');if(dt)dt.ontoggle=()=>{S.ltClosed=!dt.open}}
}
function renderDeck(){
 const P=$('#deckp'); const d=S.cur;
 if(!d){P.innerHTML='<div class="empty">Nenhum deck aberto.</div>';P.style.cssText='';return;}
 P.style.cssText=nc(d.nat);
 const n=R.total(d), probs=R.validate(D,d), st=R.stats(D,d), maxT=Math.max(1,...Object.values(st.byType)), maxC=Math.max(1,...st.curve);
 const leaders=D.leaders.filter(l=>l.nat===d.nat), terrs=D.terr.filter(t=>t.nat==='Neutro'||t.nat===d.nat);
 const groups=R.TYPES.map(t=>{const items=Object.entries(d.cards).filter(([k])=>(D.byName[k]?.t||'?')===t).sort((a,b)=>(D.byName[a[0]].cost.tot-D.byName[b[0]].cost.tot)||a[0].localeCompare(b[0],'pt'));
  if(!items.length) return ''; return `<h4>${esc(t)} (${items.reduce((s,x)=>s+x[1],0)})</h4>`+items.map(([k,q])=>{const c=D.byName[k];
   return `<div class="dli ${R.cardOk(D,d,k)&&q<=R.maxCopies(c)?'':'bad'}"><b>${q}</b><span class="nm" data-card="${esc(k)}">${esc(k)}</span><span class="cost">${costHtml(c)}</span><span class="qty"><button data-dq="-1" data-n="${esc(k)}" aria-label="Tirar">−</button><button data-dq="1" data-n="${esc(k)}" aria-label="Pôr" ${q>=R.maxCopies(c)?'disabled':''}>+</button></span></div>`;}).join('');}).join('');
 const unknown=Object.keys(d.cards).filter(k=>!D.byName[k]);
 P.innerHTML=`<input type="text" id="dName" value="${esc(d.name)}" aria-label="Nome do deck" maxlength="60">
 <div class="small muted">${esc(d.nat)} · ${S.curId?'deck salvo':'deck novo'} ${S.dirty?'<span class="dirty">· alterações não salvas</span>':''}</div>
 <div class="two"><label>Líder (opcional)<select id="dLeader"><option value="">Sem líder (30 de vida)</option>${leaders.map(l=>`<option ${l.n===d.leader?'selected':''}>${esc(l.n)}</option>`).join('')}</select></label>
 <label>Território (opcional)<select id="dTerr"><option value="">Sem território</option>${terrs.map(t=>`<option ${t.n===d.terr?'selected':''} value="${esc(t.n)}">${esc(t.n)}${t.nat==='Neutro'?' (neutro)':''}</option>`).join('')}</select></label></div>
 <label>Recursos Básicos (monte separado, ${R.RULES.basicMin} a ${R.RULES.basicMax})<input type="number" id="dBasic" min="${R.RULES.basicMin}" max="${R.RULES.basicMax}" value="${d.basic}"></label>
 <div class="total"><b style="color:${n>=R.RULES.min&&n<=R.RULES.max?'var(--ok)':'var(--bad)'}">${n}</b><span class="muted">cartas · deck de ${R.RULES.min} a ${R.RULES.max}</span></div>
 <div class="bars">${R.TYPES.map(t=>`<div class="bar" style="--tc:${R.TYPECOL[t]}"><span style="background:none;height:auto">${t}</span><span><i style="width:${(st.byType[t]||0)/maxT*100}%"></i></span><b>${st.byType[t]||0}</b></div>`).join('')}</div>
 <div><div class="small muted">Curva de custo (D+R) · ${st.d} D e ${st.r} R no total</div><div class="curve">${st.curve.map(v=>`<div data-n="${v}" style="height:${v/maxC*100}%"></div>`).join('')}</div><div class="curvel"><span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6+</span></div></div>
 ${st.units?`<div class="small muted">${st.units} unidades · média ⚔ ${st.avgAtk.toFixed(1)} / ⛨ ${st.avgDef.toFixed(1)}</div>`:''}
 <ul class="probs">${probs.length?probs.map(p=>`<li>${esc(p)}</li>`).join(''):'<li class="ok">Deck válido</li>'}</ul>
 ${unknown.length?`<button id="dClean" class="small">Remover ${unknown.length} carta(s) que não existem mais</button>`:''}
 <div class="dl">${groups||'<p class="muted small">Clique numa carta para adicionar.</p>'}</div>
 <div class="acts"><button class="pri" id="dSave" ${S.dirty?'':'disabled'}>Salvar</button><button id="dCode2">Copiar código</button><button id="dClose">Fechar</button></div>`;
 $('#dName').oninput=e=>{d.name=e.target.value.slice(0,60)||'Sem nome';S.dirty=true;saveDraft();$('#dSave').disabled=false;};
 $('#dName').onchange=()=>renderDeck();
 $('#dLeader').onchange=e=>{d.leader=e.target.value;touch();};
 $('#dTerr').onchange=e=>{d.terr=e.target.value;touch();};
 $('#dBasic').onchange=e=>{d.basic=Math.round(+e.target.value)||R.RULES.basicDefault;touch();};
 $('#dSave').onclick=saveCur; $('#dCode2').onclick=()=>showCode(d);
 $('#dClose').onclick=async()=>{if(S.dirty&&!(await ask('Fechar sem salvar?','As alterações deste deck serão perdidas.')))return;S.cur=null;S.curId=null;S.dirty=false;saveDraft();location.hash='#decks';renderAll();};
 const cl=$('#dClean'); if(cl) cl.onclick=()=>{for(const k of unknown) delete d.cards[k];touch();};
}
async function saveCur(){
 if(!S.cur) return; const id=S.curId||newId();
 if(await putDeck(id,S.cur)){S.curId=id;S.dirty=false;saveDraft();if(S.store==='local')renderDecks();renderDeck();}
}
function renderAll(){renderDecks();renderList();renderDeck();}

/* ---------- dica ao passar o mouse ---------- */
const tip=$('#tip');
function tipCard(c){
 const kws=c.kws; const stat=(c.a!=null||c.d!=null)?` · ⚔ ${c.a??0} / ⛨ ${c.d??0}`:'';
return `${artHTML(c.n,'t')}<h3>${esc(c.n)}</h3><div class="meta"><b>${esc(c.t)}</b> · ${esc(c.nat)}${c.cl?' · '+esc(c.cl):''}${c.cat?' · '+esc(c.cat):''}${stat}</div>
 <div class="cost" style="margin-top:4px">${costHtml(c)}</div>${c.h?`<div class="tx">${kwHtml(c.h)}</div>`:''}
 ${kws.length?'<dl>'+kws.map(k=>`<dt>${esc(k.k)}</dt><dd>${esc(k.d)}</dd>`).join('')+'</dl>':''}`;
}
function showTip(el,x,y){
 let h='',col='#999';
 if(el.dataset.kw){const k=D.gloss[el.dataset.kw]; if(!k) return; h=`<h3>${esc(k.k)}</h3><div class="tx">${esc(k.d)}</div>`;}
 else{const c=D.byName[el.dataset.card]; if(!c) return; h=tipCard(c); col=R.NATCOL[c.nat];}
 tip.innerHTML=h; tip.style.setProperty('--nc',col); tip.style.display='block';
 const r=tip.getBoundingClientRect(), W=innerWidth, H=innerHeight;
 let L=x+16, T=y+16; if(L+r.width>W-8) L=Math.max(8,x-r.width-16); if(T+r.height>H-8) T=Math.max(8,H-r.height-8);
 tip.style.left=L+'px'; tip.style.top=T+'px';
}
let tipEl=null;
document.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||!D) return;
 const el=e.target.closest('[data-kw]')||e.target.closest('.dli [data-card], #list [data-card]');
 // no montador, a própria carta já mostra o texto: a dica só traz as palavras-chave
 if(el&&el.matches('#list .card')&&!e.target.closest('[data-kw]')){tip.style.display='none';tipEl=null;return;}
 if(!el){tip.style.display='none';tipEl=null;return;}
 tipEl=el; showTip(el,e.clientX,e.clientY);
});
document.addEventListener('scroll',()=>{tip.style.display='none';},{passive:true});
// toque: tocar numa palavra-chave mostra a definição
document.addEventListener('click',e=>{const k=e.target.closest('[data-kw]'); if(k&&matchMedia('(hover:none)').matches){e.stopPropagation();const r=k.getBoundingClientRect();showTip(k,r.left,r.bottom);setTimeout(()=>tip.style.display='none',3500);}},true);

/* ---------- eventos ---------- */
function bind(){
 $('#myDecks').onclick=onDeckAct; $('#starters').onclick=onDeckAct;
 $('#bNew').onclick=()=>{$('#natgrid').innerHTML=R.NATS.map(n=>`<button style="${nc(n)}" data-nat="${esc(n)}">${esc(n)}</button>`).join('');$('#dNat').showModal();};
 $('#natgrid').onclick=e=>{const b=e.target.closest('[data-nat]');if(!b)return;$('#dNat').close();openDeck(null,R.newDeck(b.dataset.nat));};
 $('#dNatX').onclick=()=>$('#dNat').close();
 $('#bImp').onclick=()=>{$('#impTxt').value='';$('#impErr').textContent='';$('#dImp').showModal();};
 $('#impX').onclick=()=>$('#dImp').close();
 $('#impOk').onclick=()=>{try{const d=R.decode($('#impTxt').value);R.migrate(D,d);$('#dImp').close();openDeck(null,d);toast('Deck importado: confira e salve');}catch(e){$('#impErr').textContent=e.message||'Código inválido.';}};
 $('#codeX').onclick=()=>$('#dCode').close();
 $('#codeCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('#codeTxt').value);toast('Código copiado');}catch(e){$('#codeTxt').select();toast('Selecionei o código: use Ctrl+C');}};
 // filtros
 $('#fType').innerHTML=R.TYPES.map(t=>`<button class="chip" data-t="${t}">${t}</button>`).join('');
 $('#fType').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;const t=b.dataset.t;S.f.types.has(t)?S.f.types.delete(t):S.f.types.add(t);b.classList.toggle('on');renderList();};
 $('#fKw').innerHTML+=D.kwList.map(k=>`<option>${esc(k)}</option>`).join('');
 let qh; $('#q').oninput=e=>{clearTimeout(qh);qh=setTimeout(()=>{S.f.q=e.target.value;renderList();},120);};
 $('#fCost').onchange=e=>{S.f.cost=e.target.value;renderList();};
 $('#fKw').onchange=e=>{S.f.kw=e.target.value;renderList();};
 $('#fSort').onchange=e=>{S.f.sort=e.target.value;renderList();};
 $('#fIn').onchange=e=>{S.f.inDeck=e.target.checked;renderList();};
 $('#fReb').onchange=e=>{S.f.reb=e.target.checked;renderList();};
 // cartas: clique adiciona, botões +/−, clique direito remove
 $('#list').addEventListener('click',e=>{{const pl=e.target.closest('[data-pickleader]'),pt=e.target.closest('[data-pickterr]');if((pl||pt)&&S.cur){if(e.target.closest('[data-kw]')&&matchMedia('(hover:none)').matches)return;if(pl)S.cur.leader=S.cur.leader===pl.dataset.pickleader?'':pl.dataset.pickleader;else S.cur.terr=S.cur.terr===pt.dataset.pickterr?'':pt.dataset.pickterr;touch();renderList();return}if(e.target.closest('.ltsec'))return}const card=e.target.closest('[data-card]');if(!card||!S.cur)return;if(e.target.closest('[data-kw]')&&matchMedia('(hover:none)').matches)return;
  const n=card.dataset.card, b=e.target.closest('button[data-q]'); setQty(n,(S.cur.cards[n]||0)+(b?+b.dataset.q:1));});
 $('#list').addEventListener('contextmenu',e=>{const card=e.target.closest('[data-card]');if(!card||!S.cur)return;e.preventDefault();setQty(card.dataset.card,(S.cur.cards[card.dataset.card]||0)-1);});
 $('#list').addEventListener('keydown',e=>{const card=e.target.closest('.card');if(!card||!S.cur)return;const n=card.dataset.card;
  if(e.key==='Enter'||e.key==='+'){e.preventDefault();setQty(n,(S.cur.cards[n]||0)+1);} if(e.key==='-'||e.key==='Delete'||e.key==='Backspace'){e.preventDefault();setQty(n,(S.cur.cards[n]||0)-1);}});
 $('#deckp').addEventListener('click',e=>{const b=e.target.closest('button[data-dq]');if(!b)return;setQty(b.dataset.n,(S.cur.cards[b.dataset.n]||0)+(+b.dataset.dq));});
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&S.cur){e.preventDefault();saveCur();}});
 addEventListener('hashchange',route);
 addEventListener('beforeunload',e=>{if(S.dirty){e.preventDefault();e.returnValue='';}});
}
function route(){
 const v=(location.hash||'#decks').slice(1); const ok=['decks','montar','partida'].includes(v)?v:'decks';
 $$('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+ok)); $$('nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===ok));
 if(ok==='montar'){renderList();renderDeck();}
 if(ok==='partida'&&window.CalBattle) window.CalBattle.show();
}

/* ---------- início ---------- */
(async()=>{
 try{
  const [raw,st]=await Promise.all([fetch('data.json',{cache:'no-cache'}).then(r=>r.json()),fetch('starters.json',{cache:'no-cache'}).then(r=>r.json())]);
  D=R.prepare(raw); STARTERS=st;
 }catch(e){document.querySelector('main').innerHTML='<div class="empty">Não consegui carregar as cartas. Recarregue a página.</div>';return;}
 const dr=lsGet(LSD); if(dr&&dr.deck&&dr.deck.nat){S.cur=dr.deck;R.migrate(D,S.cur);S.curId=dr.id||null;S.dirty=!!dr.dirty;}
 window.CalShared={D:()=>D,decks:()=>S.decks,toast,esc,kwHtml,costHtml,artHTML,artSlug,artHas:n=>ART.has(artSlug(n))};
 bind(); route(); renderAll(); initStore();
})();
}
