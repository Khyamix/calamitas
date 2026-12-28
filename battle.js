/* Calamitas Online — partida entre dois jogadores.
   Estado completo da partida no banco do site (games/<código>); a sala em tempo real só avisa que houve jogada.
   Quem joga aplica a ação no motor local e grava o novo estado com seq+1. */
var CARDS={}, DECKS={};
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const R=window.CalRules;
const NATCOL=R.NATCOL;
const B={inited:false,db:null,room:null,rh:null,uid:null,code:null,doc:null,seq:0,me:-1,sel:null,hover:null,unsub:null,wq:null,writing:false,timer:null,baseNames:new Set(),view:'lobby',hide:false};
const LSN='calamitas.name.v1', LSG='calamitas.games.v1', LSAP='calamitas.autopass.v1';
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}}, lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const toast=m=>window.CalShared?CalShared.toast(m):0;
const D=()=>CalShared.D();
const CODECH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* ---------- cartas no formato do motor ---------- */
function loadCards(){if(Object.keys(CARDS).length)return;try{window.CALKW=(D().kwList||[]).map(k=>k.toLowerCase())}catch(e){}for(const c of D().cards){CARDS[c.n]={n:c.n,cost:c.c,t:c.t,cl:c.cl||'',cat:c.cat||'',a:c.a,d:c.d,h:c.h||'',nat:c.nat};B.baseNames.add(c.n)}for(const c of Object.values(D().basic||{})){if(!CARDS[c.n]){CARDS[c.n]={n:c.n,cost:'-',t:'Recurso Básico',cl:'',cat:'',a:null,d:null,h:c.h||'Gera 1.',nat:c.nat};B.baseNames.add(c.n)}}}

/* ---------- estado: gravar e ler ---------- */
function units0(){const o=[];for(const P of G.p)o.push(...P.hand,...P.base,...P.docs);for(const row of G.board)for(const x of row)if(x)o.push(x);o.push(...(G.traps||[]));return o}
function pack(){
 const tok={};for(const n in CARDS)if(!B.baseNames.has(n))tok[n]=CARDS[n];
 const g=JSON.parse(JSON.stringify(G,function(k,v){if(k==='c'&&v&&typeof v==='object'&&this&&this.name!==undefined&&CARDS[this.name]===v)return undefined;if(k==='onLog'||k.startsWith('__'))return undefined;if(k==='kw'&&v&&typeof v==='object'){const o={};for(const x in v)if(v[x])o[x]=v[x];return o}return v}));
 g.log=g.log.slice(-150);g._tok=tok;g._uid=UID;return g}
function unpack(g){
 g=structuredClone(g);for(const n in (g._tok||{}))if(!CARDS[n])CARDS[n]=g._tok[n];G=g;let mx=g._uid||1;
 for(const u of units0()){u.c=(u.c&&typeof u.c==='object'&&u.c.n)?u.c:CARDS[u.name]||{n:u.name,cost:'-',t:'Unidade',h:'',nat:'',a:0,d:0};u.kw=Object.assign(kwOf(u.c),u.kw||{});u.mods=u.mods||[];u.buffs=u.buffs||[];u.tKw=u.tKw||{};if(u.uid>=mx)mx=u.uid+1}
 UID=mx;G.onLog=null;
 G.traps=G.traps||[];for(let r=0;r<G.board.length;r++)for(let c=0;c<G.board[r].length;c++){const x=G.board[r][c];if(x&&x.trap){G.board[r][c]=null;x.loc='trap';x.base=false;x.r=r;x.col=c;G.traps.push(x)}}
 for(const P of G.p){for(const x of [...P.base])if(x.trap){P.base.splice(P.base.indexOf(x),1);x.loc='trap';x.base=true;G.traps.push(x)}}}
function histPush(g){if(B.skipHist){B.skipHist=false;return}B.hist=B.hist||[];B.hist.push(JSON.stringify(g));if(B.hist.length>30)B.hist.shift()}
function undoMove(){const H=B.hist||[];if(H.length<2)return toast('Não há jogada para desfazer.');if(!confirm('Desfazer a última jogada? (modo de teste: os dois jogadores voltam para o estado anterior)'))return;H.pop();unpack(JSON.parse(H[H.length-1]));B.sel=null;closeModal();log(`${G.p[ME()]?G.p[ME()].name:'Alguém'} desfez a última jogada (modo de teste).`);B.skipHist=true;commit()}
async function commit(){
 if(G&&G.deathQ&&G.deathQ.length&&!G.over){if(!G.trapAsk&&!G.resp&&!G.pending&&!G.manualDue){const evs=G.deathQ.map(d=>Object.assign({kind:'death'},d));G.deathQ=[];askTraps(evs,null)}}
 B.seq++;const body={...B.doc,seq:B.seq,by:B.uid,g:pack(),status:G.over?'over':'playing',updated:Date.now()};B.doc=body;histPush(body.g);
 B.wq=body;flush();try{B.rh&&B.rh.emit('tick',{seq:B.seq})}catch(e){}
 render()}
async function flush(){if(B.writing||!B.wq)return;B.writing=true;const body=B.wq;B.wq=null;
 try{await B.db.doc('games/'+B.code).set(body)}catch(e){diag('gravar jogada falhou',e);toast(e&&e.code==='invalid_argument'?'O servidor recusou a jogada (regras do banco).':'Falha ao gravar a jogada; tentando de novo.');if(!B.wq)B.wq=body;setTimeout(()=>{B.writing=false;flush()},1500);return}
 B.writing=false;if(B.wq)flush()}
function receive(doc){if(!doc)return;
 if(doc.seq<B.seq)return;
 if(doc.seq===B.seq&&doc.by===B.uid)return;
 if(doc.seq===B.seq&&B.doc&&B.doc.by===B.uid&&doc.by!==B.uid&&doc.g){ // jogadas ao mesmo tempo: vence a do maior id
  if(String(doc.by)<String(B.uid)){setTimeout(()=>{if(G)commit()},60);return} toast('Sua última jogada coincidiu com a do adversário e foi desfeita. Repita, se ainda valer.')}
 B.doc=doc;B.seq=doc.seq||0;B.me=doc.seats?doc.seats.findIndex(s=>s&&s.id===B.uid):-1;
 if(doc.g){unpack(doc.g);histPush(doc.g)}else G=null;
 if(B.sel&&!findU(B.sel.uid))B.sel=null;
 render()}
async function fetchDoc(){try{const s=await B.db.doc('games/'+B.code).get();if(s.exists&&!(s.data()||{}).deleted)receive(s.data())}catch(e){}}

/* ---------- lobby ---------- */
const DIAG=[];
function diag(step,e){const t=new Date().toLocaleTimeString('pt-BR');let m=step;if(e!==undefined){m+=': '+(e&&typeof e==='object'?((e.code||'')+' '+(e.message||'')).trim()||JSON.stringify(e):String(e))}DIAG.push(t+' '+m);if(DIAG.length>80)DIAG.shift();const el=$('#bDiag');if(el)el.value=DIAG.join('\n')}
function errMsg(e){const c=e&&e.code;if(c==='invalid_argument')return 'o servidor recusou a gravação (regras do banco)';if(c==='quota_exceeded')return 'o banco da página está cheio';if(c==='resource_exhausted')return 'muitas chamadas seguidas; espere alguns segundos';if(c==='revoked')return 'o acesso a esta página mudou; recarregue';return (c||'erro')+(e&&e.message?': '+e.message:'')}
async function init(){if(B.inited)return;B.inited=true;loadCards();
 renderLobby('Conectando…');
 diag('página aberta; navegador '+navigator.userAgent.slice(0,80));
 let db=null,user=null,room=null;
 try{db=await claude.use('db')}catch(e){diag('db: erro ao carregar',e)}
 try{user=await claude.use('user')}catch(e){diag('user: erro ao carregar',e)}
 try{room=await claude.use('room')}catch(e){diag('room: erro ao carregar',e)}
 diag(`capacidades: db=${db?'ok':'NULO'} user=${user?'ok':'NULO'} room=${room?'ok':'NULO'}`);
 B.db=db;B.room=room;B.uid=null;
 if(user){try{B.uid=await user.id()}catch(e){diag('user.id falhou',e)}
  try{diag(`identidade: id=${B.uid?String(B.uid).slice(0,8)+'…':'NULO'} dono=${await user.isOwner()} editor=${await user.canEdit()} pode_gravar=${await user.can('data.write')}`)}catch(e){diag('permissões: erro ao consultar',e)}}
 if(!db||!B.uid){renderLobby('Não consegui conectar ao servidor. Confira a internet e recarregue a página.');return}
 renderLobby();
 const last=lsGet(LSG,[])[0];if(last&&location.hash==='#partida'&&!B.code)openGame(last.code,true)}
function myDecks(){const ds=CalShared.decks();return Object.entries(ds).map(([id,d])=>({id,d,ok:!R.validate(D(),d).length}))}
function deckOpts(){const L=myDecks();if(!L.length)return'<option value="">Nenhum deck salvo</option>';return L.map(x=>`<option value="${esc(x.id)}" ${x.ok?'':'disabled'}>${esc(x.d.name)} · ${esc(x.d.nat)} · ${R.total(x.d)}${x.ok?'':' (inválido)'}</option>`).join('')}
function renderLobby(msg){B.view='lobby';const games=lsGet(LSG,[]);
 $('#bt').innerHTML=`<div class="lob">
 <div class="box"><h2>Partida online</h2>${msg?`<p class="muted">${esc(msg)}</p>`:''}
 <label class="fl">Seu nome na mesa<input id="bName" maxlength="20" value="${esc(lsGet(LSN,''))}" placeholder="Ex.: Vitor"></label>
 <label class="fl">Seu deck<select id="bDeck">${deckOpts()}</select></label>
 <div class="row"><button class="pri" id="bCreate">Criar partida</button></div>
 <hr><label class="fl">Código da partida do seu adversário<input id="bCode" maxlength="6" placeholder="Ex.: K7QX" style="text-transform:uppercase"></label>
 <div class="row"><button id="bJoin">Entrar na partida</button></div>
 <p class="small muted">Só decks válidos podem ser usados. Se o deck tem Líder, ele começa na sua base e a vida dele é a sua vida: se o Líder cair, você perde. Sem Líder, você começa com 30 de vida. Territórios ainda não entram na partida online.</p></div>
 <div class="box"><h3>Suas partidas</h3>${games.length?games.map(g=>`<div class="gl"><span><b>${esc(g.code)}</b> · ${esc(g.label||'')}</span><span class="row" style="gap:4px"><button data-open="${esc(g.code)}">Abrir</button><button class="mini" data-del="${esc(g.code)}" title="Apagar partida">Apagar</button></span></div>`).join(''):'<p class="muted">Nenhuma ainda.</p>'}
 <details style="margin-top:6px"><summary><b>Diagnóstico</b> (se algo falhar, copie e mande)</summary><textarea id="bDiag" readonly style="width:100%;height:160px;margin-top:6px"></textarea><button id="bDiagCopy">Copiar diagnóstico</button></details>
 <h3 style="margin-top:14px">Como jogar online</h3><ol class="small"><li>Os dois abrem esta página e salvam um deck em “Montar deck”.</li><li>Um clica em <b>Criar partida</b> e manda o código de 4 letras para o outro.</li><li>O outro digita o código, escolhe o deck e clica em <b>Entrar</b>.</li><li>Turnos, energia, ações, movimento, combate e invasão são automáticos. Reações, Armadilhas e textos ainda não programados têm botões de efeito manual: o jogo paga o custo, registra o texto no histórico, e vocês aplicam o efeito com as ferramentas da carta.</li></ol></div></div>`;
 $('#bCreate').onclick=createGame;$('#bJoin').onclick=joinGame;
 $('#bDiag').value=DIAG.join('\n');$('#bDiagCopy').onclick=async()=>{const txt=DIAG.join('\n');try{await navigator.clipboard.writeText(txt);toast('Diagnóstico copiado')}catch(e){$('#bDiag').select();toast('Selecione o texto e copie (Ctrl+C)')}};
 $('#bt').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openGame(b.dataset.open));
 $('#bt').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>deleteGame(b.dataset.del));}
function forget(code){lsSet(LSG,lsGet(LSG,[]).filter(g=>g.code!==code))}
function deleteGame(code){const m=modal(`<h3>Apagar a partida ${esc(code)}?</h3><p>Ela some para os dois jogadores e não dá para recuperar.</p><div class="row"><button class="pri" data-yes>Apagar para os dois</button><button data-only>Só tirar da minha lista</button><button data-mcancel>Cancelar</button></div>`,'del');
 m.onclick=async e=>{if(e.target.closest('[data-mcancel]')){closeModal();return}
  if(e.target.closest('[data-only]')){closeModal();forget(code);toast('Partida tirada da lista.');return renderLobby()}
  if(e.target.closest('[data-yes]')){closeModal();try{try{await B.db.doc('games/'+code).delete()}catch(e1){await B.db.doc('games/'+code).set({deleted:true,at:Date.now()})}diag('partida apagada '+code);toast('Partida apagada.')}catch(err){diag('apagar partida falhou',err);toast('Não consegui apagar no servidor ('+errMsg(err)+'). Tirei só da sua lista.')}
   forget(code);if(B.view==='game'&&B.code===code){if(B.unsub){B.unsub();B.unsub=null}if(B.rh){try{B.rh.leave()}catch(x){}B.rh=null}clearInterval(B.timer);G=null}renderLobby()}}}
function pickDeck(){const id=$('#bDeck').value;const d=CalShared.decks()[id];if(!d){toast('Escolha um deck salvo e válido.');return null}
 const name=($('#bName').value||'').trim().slice(0,20)||'Jogador';lsSet(LSN,name);return {name,deck:{name:d.name,nat:d.nat,cards:d.cards,leader:d.leader||''}}}
function remember(code,label){const L=lsGet(LSG,[]).filter(g=>g.code!==code);L.unshift({code,label});lsSet(LSG,L.slice(0,8))}
async function createGame(){if(!B.db)return;const s=pickDeck();if(!s)return;
 let code='';for(let i=0;i<4;i++)code+=CODECH[Math.floor(Math.random()*CODECH.length)];
 const doc={v:1,status:'waiting',seq:1,by:B.uid,created:Date.now(),seats:[{id:B.uid,name:s.name,deck:s.deck},null],g:null};
 try{await B.db.doc('games/'+code).set(doc);diag('partida criada '+code)}catch(e){diag('criar partida falhou',e);toast('Não consegui criar a partida: '+errMsg(e));return}
 remember(code,`${s.deck.nat} · criada por você`);openGame(code)}
async function joinGame(){if(!B.db)return;const code=($('#bCode').value||'').trim().toUpperCase();if(!/^[A-Z0-9]{4,6}$/.test(code)){toast('Digite o código de 4 letras.');return}
 const s=pickDeck();if(!s)return;const ref=B.db.doc('games/'+code);
 diag('entrar na partida '+code);
 let l;try{l=await ref.acquire({holder:B.uid,ttlMs:8000});diag('reserva (acquire): '+JSON.stringify(l))}catch(e){diag('reserva (acquire) falhou',e);l={acquired:true,skipped:true}}
 if(!l.acquired){toast('Alguém está entrando nessa partida agora. Tente de novo em alguns segundos.');return}
 let snap;try{snap=await ref.get()}catch(e){diag('leitura da partida falhou',e);toast('Não consegui ler a partida: '+errMsg(e));return}
 diag('partida existe: '+snap.exists);if(!snap.exists||(snap.data()||{}).deleted){toast('Partida não encontrada. Confira o código.');return}
 const doc=structuredClone(snap.data());
 if(doc.seats[0]&&doc.seats[0].id===B.uid){remember(code,'sua partida');return openGame(code)}
 if(doc.seats[1]&&doc.seats[1].id!==B.uid){toast('Essa partida já tem dois jogadores. Abrindo como espectador.');return openGame(code)}
 doc.seats[1]={id:B.uid,name:s.name,deck:s.deck};
 const specs=doc.seats.map(x=>{const lc=x.deck.leader?(D().leaders||[]).find(l=>l.n===x.deck.leader):null;return{nat:x.deck.nat,name:x.name,cards:x.deck.cards,leaderCard:lc?{n:lc.n,a:lc.a,d:lc.d,h:lc.h||'',cl:lc.cl||'',cat:lc.cat||'Líder',nat:lc.nat}:null}});
 newGame(specs,Math.random()<.5?0:1);G.phase='mull';G.mull=[false,false];log(`Partida criada: ${specs[0].name} (${specs[0].nat}) contra ${specs[1].name} (${specs[1].nat}). ${G.p[G.first].name} começa.`);
 doc.status='playing';doc.seq=(doc.seq||1)+1;doc.by=B.uid;doc.g=pack();
 try{await ref.set(doc);diag('entrou na partida '+code)}catch(e){diag('gravar entrada falhou',e);toast('Não consegui entrar: '+errMsg(e));return}
 remember(code,`${s.deck.nat} contra ${doc.seats[0].deck.nat}`);openGame(code)}
async function openGame(code,quiet){
 if(B.unsub){B.unsub();B.unsub=null}if(B.rh){try{B.rh.leave()}catch(e){}B.rh=null}clearInterval(B.timer);
 B.code=code;B.seq=-1;B.doc=null;G=null;B.sel=null;B.view='game';
 $('#bt').innerHTML='<div class="box">Carregando partida…</div>';
 const ref=B.db.doc('games/'+code);let got=false;
 const t=setTimeout(()=>{if(!got){if(quiet)renderLobby();else $('#bt').innerHTML='<div class="box">Não consegui carregar a partida. Confira a conexão ou o código. <button id="bBack">Voltar</button></div>';const b=$('#bBack');if(b)b.onclick=()=>renderLobby()}},10000);
 B.unsub=ref.onSnapshot(s=>{diag('estado recebido seq='+(s.exists?s.data().seq:'-')+(s.metadata.fromCache?' (cache)':''));if(!s.exists||(s.data()||{}).deleted){got=true;clearTimeout(t);forget(code);if(quiet)return renderLobby();$('#bt').innerHTML='<div class="box">Partida não encontrada: ela foi apagada ou o código está errado. <button id="bBack">Voltar</button></div>';$('#bBack').onclick=()=>renderLobby();return}
  if(!s.metadata.fromCache){got=true;clearTimeout(t)}receive(s.data())},e=>{clearTimeout(t);diag('escuta da partida falhou',e)});
 if(B.room){try{B.rh=B.room.join('cal-'+code);B.rh.on('tick',m=>{if(m&&m.seq>B.seq)fetchDoc()});B.rh.on('hello',m=>{if(!m)return;if(m.seq>B.seq)fetchDoc();else if(m.seq<B.seq)B.rh.emit('tick',{seq:B.seq})});diag('sala em tempo real: conectado')}catch(e){B.rh=null;diag('sala em tempo real falhou',e)}}else diag('sala em tempo real indisponível (só o banco será usado)')
 B.timer=setInterval(()=>{try{B.rh&&B.rh.emit('hello',{seq:B.seq})}catch(e){}},5000)}

/* ---------- consultas de interface ---------- */
const ME=()=>B.me, OPP=()=>1-B.me;
function findU(uid){if(!G)return null;return units0().find(u=>u.uid===uid)||null}
function myTurn(){return G&&G.phase==='play'&&!G.over&&G.turn===ME()&&!G.pending&&!G.trapAsk&&!G.resp&&!G.manualDue&&!G.regenAsk&&!G.sabAsk&&!G.madAsk&&!(G.whQ&&G.whQ.length)&&!(G.peekQ&&G.peekQ.length)&&!(G.discQ&&G.discQ.length)&&!(G.oppPickQ&&G.oppPickQ.length)}
const hiddenFor=u=>u.hidden&&u.owner!==ME();
function costTxt(u){const k=u.cost;const a=[];if(k.D)a.push(k.D+'D');if(k.R)a.push(k.R+'R');return a.join(' ')||'–'}
function highlights(){const h={cells:new Set(),uids:new Set(),player:false,base:false,rows:false};const s=B.sel;if(!s||!G||G.over)return h;const me=ME();
 const u=findU(s.uid);if(!u)return h;
 if(s.mode==='trap'){for(const c of trapCells(me))h.cells.add(c.r+','+c.c);h.base=true;return h}
 if(!myTurn()){if(s.type==='ability')for(const t of abilityTargets(u,s.ab))h.uids.add(t.uid);return h}
 if(s.type==='hand'){const k=needsTarget(u);if(!canPlay(me,u)||isTrapCard(u.c))return h;
  if(k==='place'){if(canAffordFull(me,u))for(const c of placementCells(me,u))h.cells.add(c.r+','+c.c);h.base=canBaseTake(me,u)}
  else if(k==='row')h.rows=true;else for(const t of validTargets(me,u))h.uids.add(t.uid)}
 if(s.type==='unit'&&u.owner===me){for(const m of moveTargets(u)){if(m.base)h.base=true;else h.cells.add(m.r+','+m.c)}
  for(const t of attackTargets(u)){if(t.player!==undefined)h.player=true;else h.uids.add(t.uid)}}
 if(s.type==='ability')for(const t of abilityTargets(u,s.ab))h.uids.add(t.uid);
 return h}

/* ---------- desenho ---------- */
const KWS=[['voar','Voar'],['alcance','Alcance'],['longo','Longo Alcance'],['antecip','Antecipação'],['inic','Iniciativa'],['escudo','Escudo'],['veneno','Veneno'],['atropelar','Atropelar'],['sangue','Sangue na Água'],['aquatico','Aquático'],['rasante','Mobilidade'],['infiltrador','Infiltrador'],['rebanho','Rebanho'],['tocaia','Tocaia'],['segundo','Segundo Fôlego'],['contra','Contra-Ataque'],['defensor','Defensor'],['cerco','Cerco'],['ecdise','Ecdise'],['barreira','Barreira'],['antiaereo','Antiaéreo'],['provocar','Provocar'],['camuflagem','Camuflagem'],['multi','Multi-Ataque'],['critico','Golpe Crítico'],['frenetico','Frenético'],['furia','Fúria'],['sabotador','Sabotador'],['sniper','Sniper'],['regen','Regenerar'],['tinta','Tinta'],['guarda','Guarda']];
/* ---------- moldura das cartas: em pé (mão, base, ampliação) e quadrada (tabuleiro) ---------- */
const TYPECOL=R.TYPECOL||{};
function clanMono(cl){if(!cl)return'';const w=cl.trim().split(/\s+/);return w.length>1?(w[0][0]+w[1][0]).toUpperCase():cl.slice(0,2)}
function stCls(cur,pr){return cur>pr?'up':cur<pr?'dn':''}
function statsOf(u){const c=u.c;const a=atk(u),d=alive(u)?remaining(u):dfn(u);return{a,d,ac:stCls(a,c.a||0),dc:(u.dmg>0&&alive(u))?'dn':stCls(d,c.d||0)}}
function gemsHTML(u){const k0=u.cost||{},n=u.c.nat;let k=k0,cR='',cD='';
 if(G&&u.loc==='hand'&&u.owner===ME()&&u.c.t!=='Recurso'){try{const e=effCost(u.owner,u);k={R:e.R,D:e.D};cR=e.R<(k0.R||0)?' gdown':e.R>(k0.R||0)?' gup':'';cD=e.D<(k0.D||0)?' gdown':e.D>(k0.D||0)?' gup':''}catch(_){k=k0}}
 let g='';if(k.D||k0.D)g+=`<i class="g gx gdc${cD}" title="${k.D} de descarte${cD?' (custo original '+(k0.D||0)+')':''}">${k.D}${CalIcons.discard()}</i>`;
 if(k.R||k0.R||!(k.D||k0.D))g+=`<i class="g gx gr${cR}" title="${k.R||0} de energia (${esc(n)})${cR?' — custo original '+(k0.R||0):''}">${k.R||0}${CalIcons.energy(n)}</i>`;return g}
function artImg(c){return`<img class="fai" src="art/${CalShared.artSlug(c.n)}.jpg" alt="" loading="lazy" onerror="this.closest('.fr').classList.add('noart');this.remove()">`}
function frameState(u){const me=ME();const sick=alive(u)&&!u.trap&&isSick(u);let act='';
 if(alive(u)&&!u.trap&&u.loc!=='hand'&&hasActivation(u)){const can=u.owner===me&&(myTurn()&&abilities(u).length>0||canQuick(u)&&quickAbs(u).some(q=>q.R<=energyAvail(me)));act=`<i class="av ${can?'on':''}" ${u.owner===me?`data-avu="${u.uid}"`:''} title="${can?'Clique para ativar':'Tem habilidade de Ativar'}">⚡</i>`}
 const mk=[u.cnt?'+'+u.cnt+'/+'+u.cnt:'',u.pA?'+'+u.pA+'/+0':'',u.pD?'+0/+'+u.pD:''].filter(Boolean).join(' ');
 return{sick,act,mk}}
const FEATHER='<svg viewBox="0 0 24 24" width="1em" height="1em" style="vertical-align:-.15em"><path d="M20.5 3.5c-6.5.3-11.8 4.6-13.6 11l-1.4 4.8-1.5 1.5.9.9 1.5-1.5 4.7-1.4c6.4-1.8 10.8-7.1 11.1-13.6z" fill="#f5f1e6" stroke="#3a2c14" stroke-width="1.3" stroke-linejoin="round"/><path d="M6.4 17.6 17 7M10 13.9h4.6M12.6 11.2h3.5" stroke="#3a2c14" stroke-width="1.2" stroke-linecap="round" fill="none"/></svg>';
const KWI=[['pairar','🌀','Pairar: nunca pousa'],['voar',FEATHER,'Voar'],['escudo','🛡️','Escudo'],['alcance','🏹','Alcance'],['longo','🎯','Longo Alcance'],['sniper','🔭','Sniper'],['provocar','📣','Provocar'],['barreira','🧱','Barreira'],['veneno','☠️','Veneno'],['inic','⏩','Iniciativa'],['atropelar','💥','Atropelar'],['camuflagem','🍃','Camuflagem'],['tocaia','👁️','Tocaia'],['interceptar','✋','Interceptar'],['regen','♻️','Regenerar']];
function kwIcons(u){if(!u||u.trap||(u.c.t!=='Unidade'&&u.c.t!=='Construção'))return'';const o=KWI.filter(([k])=>{try{return hasK(u,k)||(u.kw&&u.kw[k])}catch(e){return u.kw&&u.kw[k]}}).map(([k,i,l])=>{let n='';if(k==='escudo'){try{n=kwN(u,'escudo')}catch(e){n=u.kw.escudo||''}}const ld=k==='voar'&&typeof isLanded==='function'&&isLanded(u);return`<i class="${ld?'landed':''}" title="${ld?'Voar — POUSADA: pode ser atacada por qualquer unidade até o próximo turno do dono':l+(n?' '+n:'')}">${i}${n?`<sup>${n}</sup>`:''}${ld?'<b class="ldx">⬇</b>':''}</i>`}).join('');let st='';try{if(isWarm(u))st+='<i title="Aquecida (Ectotermia: '+u.kw.ecto+')">☀️</i>';if(isPresa(u))st+='<i title="Presa: não pode se mover">🕸️</i>';if(u.kw.instavel)st+='<i title="Instável '+u.kw.instavel+': no fim do seu turno recebe 1 de dano e, se sobreviver, ganha '+u.kw.instavel+'">☢️</i>';if(u.kw.meta&&!u.adult)st+='<i title="Metamorfose: '+(u.metaN||0)+' de '+u.kw.meta+' marcadores">🐸<sup>'+(u.metaN||0)+'/'+u.kw.meta+'</sup></i>';if(u.kw.cardume)st+='<i title="Cardume">🐟</i>';if(u.kw.alfa)st+='<i title="Alfa: outras unidades '+u.c.cl+' +1/+0">👑</i>';if(u.kw.teia)st+='<i title="Teia">🕸</i>'}catch(e){}return(o||st)?`<span class="kwi">${o}${st}</span>`:''}
function frameHTML(u,mode,o={}){const c=u.c,me=ME(),isU=(c.t==='Unidade'||c.t==='Construção')&&!u.trap;
 const wa=B.artOn&&!u.trap&&!u.hidden&&CalShared.artHas(c.n);const S=frameState(u);const st=isU?statsOf(u):null;
 const cls=['bc','fr',mode,'t-'+c.t.replace(/\s/g,'')];if(!wa)cls.push('noart');
 if(o.h!==undefined){const h=o.h;if(B.sel&&B.sel.uid===u.uid)cls.push('sel');if(h&&h.uids.has(u.uid))cls.push(u.owner===me&&B.sel&&B.sel.type!=='unit'?'hlo':'hla');
  if(u.tapped)cls.push('tap');if(u.attacked&&alive(u)&&u.loc!=='hand')cls.push('atkd');if(u.hidden)cls.push('hid');if(u.owner!==me&&u.loc!=='hand'&&me>=0)cls.push('foe');
  if(o.hand&&myTurn()&&(canPlay(me,u)||canSetTrap(me,u)||(u.c.t==='Recurso'&&!G.p[me].energyPlayed)))cls.push('ok');
  if(o.hand&&!myTurn()&&G.phase==='play'&&u.c.t==='Reação'&&canPlayManual(me,u))cls.push('ok')}
 if(S.sick&&S.act)cls.push('both');
 const art=wa?artImg(c):`<div class="fph">${CalIcons.emblem(c.nat)}</div>`;
 const tkw=KWS.filter(([k])=>u.tKw&&u.tKw[k]&&!u.kw[k]).map(([k,l])=>l).join(' · ');
 const zz=S.sick?'<i class="zz" title="Enjoo: entrou neste turno, ainda não ataca nem ativa">💤</i>':'';
 const mk=S.mk?`<i class="g gm" title="Marcadores permanentes">${S.mk}</i>`:'';
 const md=u.mods&&u.mods.length?`<i class="md" title="${esc(u.mods.map(m=>m.name).join(', '))}">+${u.mods.length} mod</i>`:'';
 const eg=(u.marks?`<i class="eg mk" title="Marcadores nesta carta">◆ ${u.marks}</i>`:'')+(u.fungus?`<i class="eg mk" title="Marcadores de fungo">✿ ${u.fungus}</i>`:'')+(u.under&&u.under.length?`<i class="eg und" data-under="${u.uid}" title="Cartas sob esta carta: ${esc(u.under.join(', '))}">▤ ${u.under.length}</i>`:'')+(u.eggs?`<i class="eg">ovos ${u.eggs}</i>`:'')+(u.whisper?`<i class="eg" style="background:#5b2d82;color:#fff" title="Sussurro: com 3, ataca o próprio dono">sussurro ${u.whisper}</i>`:'');
 const att=`data-uid="${u.uid}" data-nat="${(c.nat||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}" style="--nc:${NATCOL[c.nat]||'#999'};--ec:${(R.ENCOL||{})[c.nat]||NATCOL[c.nat]||'#999'};--tc:${TYPECOL[c.t]||'#777'}"`;
 if(mode==='sq'){const k=u.cost||{};
  return`<div class="${cls.join(' ')}" ${att} title="${esc(c.n)}">${art}<span class="snm">${esc(c.n)}</span>
  <i class="g gc">${k.R||k.D||0}</i>${kwIcons(u)}${mk}${st?`<i class="g ga ${st.ac}">${st.a}</i><i class="g gd ${st.dc}">${st.d}</i>`:''}${zz}${S.act}${md}${eg}</div>`}
 const txt=mode==='fz'?CalShared.kwHtml(c.h||''):esc(c.h||'');
 return`<div class="${cls.join(' ')}" ${att}><div class="fs">${gemsHTML(u)}${c.cl?`<i class="fcl" title="Clã ${esc(c.cl)}">${esc(clanMono(c.cl))}</i>`:''}<span class="fsp"></span>${st?`<i class="g ga ${st.ac}" title="Ataque">${st.a}</i><i class="g gd ${st.dc}" title="Defesa">${st.d}</i>`:''}</div>
 <div class="fm"><div class="fn"><span class="fnn">${esc(c.n)}</span>${CalIcons.emblem(c.nat)}</div><div class="fa">${art}${kwIcons(u)}${mk}${zz}</div>
 <div class="fty">${esc(c.t)}${c.cl?' · '+esc(c.cl):''}${c.cat?' · '+esc(c.cat):''}${u.trap?' · virada':''}</div>
 <div class="ftx">${tkw?`<b class="tkw">+ ${esc(tkw)}</b> `:''}${txt}${mode==='fz'&&u.mods&&u.mods.length?`<div class="zmd">Modificações: ${u.mods.map(m=>esc(m.name)).join(', ')}</div>`:''}${mode==='fz'&&u.dmg&&alive(u)?`<div class="zdm">Dano: ${u.dmg}</div>`:''}</div></div>${S.act}${md}${eg}</div>`}
function cardHTML(u,h,o={}){
 if(u&&u.uid!=null&&G&&!findU(u.uid)){B.fakes=B.fakes||{};B.fakes[u.uid]=u}
 if(hiddenFor(u)||o.back)return`<div class="bc back ${o.cell?'sq':''} ${h&&h.uids.has(u.uid)?'hla':''}" data-uid="${u.uid}"><span>${u.trap?'Carta virada':'Oculta'}</span></div>`;
 return frameHTML(u,o.cell?'sq':'fp',{h,hand:o.hand})}
function trapBadge(r,c){const t=(G.traps||[]).find(t=>!t.base&&t.r===r&&t.col===c);if(!t)return'';const mine=t.owner===ME();
 return`<button class="trp ${mine?'mine':''} ${B.sel&&B.sel.uid===t.uid?'sel':''}" data-uid="${t.uid}" title="${mine?esc(t.name):'Carta virada para baixo'}">▼ ${mine?esc(t.name):'virada'}</button>`}
function stripHTML(pi,h){const P=G.p[pi],me=pi===ME();const name=B.doc.seats[pi]?B.doc.seats[pi].name:P.name;
 const en=P.energy.map(e=>{const cn=CARDS[e.name]&&CARDS[e.name].nat&&CARDS[e.name].nat!=='Neutro'?CARDS[e.name].nat:P.nat;return`<span class="pip pipn ${e.tapped?'off':''} ${e.agua?'agua':''}" title="${esc(e.name)}${e.gen>1?' (gera '+e.gen+')':''}${e.tapped?' — usada':''}">${CalIcons.energyFull(cn)}${e.gen>1?`<b>${e.gen}</b>`:''}</span>`}).join('')||'<span class="muted">sem energia</span>';
 const acts=Array.from({length:5},(_,i)=>`<span class="act ${i<P.actions?'on':''}"></span>`).join('');
 return`<div class="strip ${G.turn===pi&&G.phase==='play'?'turn':''}"><div class="who" style="--nc:${NATCOL[P.nat]}"><span class="nm">${esc(name)}${me?' (você)':''}</span><span class="nat">${esc(P.nat)}${G.turn===pi&&G.phase==='play'?' · <b>na vez</b>':''}${P.madness?` · <b style="color:#b07ad8">Loucura ${P.madness}</b>`:''}</span></div>
 <button class="life ${h.player&&!me?'hla':''} ${P.leader?'lead':''}" data-player="${pi}" title="${P.leader?'Vida do Líder':'Vida do jogador'}">${lifeOf(pi)}<small>${P.leader?'Líder':'vida'}</small></button>${P.madness?`<span class="madb" title="Marcadores de Loucura: no início do turno deste jogador, cada um vira 1 descarte ou 1 de dano">🌀 Loucura ${P.madness}</span>`:''}
 <div class="meta"><div><label>Energia</label>${en}${P.pool?` <span class="pool">+${P.pool}</span>`:''} <span class="free">livre: ${energyAvail(pi)}</span>${me&&myTurn()?` <button class="mini" data-act="basic" ${P.energyPlayed||!P.hand.length?'disabled':''} title="Remova do jogo 1 carta da mão para ganhar 1 Recurso Básico (1 jogada de energia por turno)">+ Recurso Básico (remover 1 do jogo)</button>`:''}${me&&nadaOk(pi)?` <button class="mini" data-act="nada" title="Nada É Perdido: remova do jogo 1 carta do seu cemitério e gere 1 energia (uma vez por turno)">Nada É Perdido: +1 energia</button>`:''}</div><div><label>Ações</label>${acts}</div>
 <div class="muted">Deck ${P.deck.length} · Mão ${P.hand.length} · <a href="#" data-grave="${pi}">Cemitério ${P.grave.length}</a>${!me&&inPlay(1-pi).some(x=>x.name==='Satélite Espião'&&!x.trap)?`<div class="revh">🛰 Mão revelada: ${P.hand.map(x=>`<span class="docn" data-uid="${x.uid}">${esc(x.name)}</span>`).join(', ')||'vazia'}</div>`:''}${P.docs.length?' · Doutrinas: '+P.docs.map(d=>`<span class="docn" data-uid="${d.uid}">${esc(d.name)}</span>`).join(', '):''}</div></div></div>`}
/* ---------- campo de batalha por nação: art/campo-<nação>.jpg ---------- */
const FK='calamitas.fielddk.v1';B.fieldDk=lsGet(FK,55);
function fieldSlug(nat){return'campo-'+CalShared.artSlug(nat||'')}
function boardOpen(op,me){const f=pi=>{const s=fieldSlug(G.p[pi].nat);return CalShared.artHas(s)?`url('art/${s}.jpg')`:''};const a=f(op),b=f(me);
 if(!B.artOn||(!a&&!b))return'<div class="bboard">';
 return`<div class="bboard fld" style="--fdk:${(B.fieldDk/100).toFixed(2)};${a?`--fop:${a};`:''}${b?`--fme:${b};`:''}">`}
function render(){if(B.view!=='game')return;const root=$('#bt');hideZoom();
 if(!B.doc){root.innerHTML='<div class="box">Carregando…</div>';return}
 if(!G){const s0=B.doc.seats[0];root.innerHTML=`<div class="box"><h2>Partida ${esc(B.code)}</h2><p>Aguardando o adversário entrar.</p><p class="code">${esc(B.code)}</p><p>Mande este código para ele. Ele abre esta página, vai em <b>Partida</b>, escolhe o deck e digita o código.</p><p class="muted small">Criada por ${esc(s0?s0.name:'')} com ${esc(s0?s0.deck.nat:'')}.</p><div class="row"><button id="bCopy">Copiar código</button><button id="bBack">Voltar</button></div></div>`;
  $('#bCopy').onclick=async()=>{try{await navigator.clipboard.writeText(B.code);toast('Código copiado')}catch(e){toast('Código: '+B.code)}};$('#bBack').onclick=leave;return}
 const spect=ME()<0;const me=spect?0:ME(),op=1-me;const h=spect?{cells:new Set(),uids:new Set()}:highlights();
 const rows=me===0?[0,1,2,3]:[3,2,1,0];const lab=['Retaguarda dele','Vanguarda dele','Sua vanguarda','Sua retaguarda'];
 let b='';rows.forEach((r,i)=>{b+=`<div class="rl">${spect?['Retaguarda','Vanguarda','Vanguarda','Retaguarda'][i]:lab[i]}</div>`;for(let c=0;c<COLS;c++){const x=G.board[r][c];const k=r+','+c;b+=`<div class="cell ${i<2?'op':'mine'} ${h.cells.has(k)?'hlm':''} ${h.rows?'hlr':''}" data-cell="${k}">${x?cardHTML(x,h,{cell:true}):''}${trapBadge(r,c)}</div>`}});
 const enz=pi=>{const sp=G.p[pi].energy.filter(e=>e.name!=='Recurso Básico');const nb=G.p[pi].energy.length-sp.length;return`<div class="benz"><span class="lbl">Energias</span>${sp.map(e=>{const ix=G.p[pi].energy.indexOf(e);const ha=CARDS[e.name]&&/Ativar|vire esta carta:/.test(CARDS[e.name].h||'');const can=ha&&pi===me&&!e.tapped&&G.p[pi].actions>=1&&G.phase==='play'&&!G.over;return`<div class="ec ${e.tapped?'off':''} ${e.agua?'agua':''}" data-en="${esc(e.name)}" data-enp="${pi}">${ha?`<i class="av ${can?'on':''}" ${pi===me?`data-ena="${ix}"`:''} title="${can?'Ativar (vira esta energia e gasta 1 ação)':'Tem habilidade de Ativar'}">⚡</i>`:''}<b>${esc(e.name)}</b><small>gera ${e.gen}${e.agua?' · Água':''}${e.tapped?' · usada':''}</small></div>`}).join('')}${nb?(()=>{const bc=(D().basic||{})[G.p[pi].nat];const bn=bc?bc.n:'';const art=bn&&B.artOn&&CalShared.artHas(bn)?`<img class="bart2" src="art/${CalShared.artSlug(bn)}.jpg" alt="">`:'';return`<div class="ec basic ${art?'hasart':''}" ${bn?`data-en="${esc(bn)}" data-enp="${pi}"`:''}>${art}<b>${esc(bn||'Recurso Básico')} ×${nb}</b><small>Recurso Básico · gera 1 cada</small></div>`})():''}${!G.p[pi].energy.length?'<span class="muted small">nenhuma</span>':''}${G.p[pi].docs.length?`<span class="lbl">Doutrinas</span>${G.p[pi].docs.map(u=>`<div class="ec dct ${h&&h.uids.has(u.uid)?'hla':''} ${B.sel&&B.sel.uid===u.uid?'sel':''}" data-uid="${u.uid}"><b>${esc(u.c.n)}</b><small>Doutrina</small></div>`).join('')}`:''}</div>`};
 const base=pi=>{const P=G.p[pi];const can=pi===me&&h.base;return`<div class="brow">${enz(pi)}<div class="bgb"><div class="bbase ${can?'hlm':''}" data-base="${pi}"><span class="lbl">Base ${pi===me&&!spect?'(sua)':'dele'}</span>${[...P.base,...(G.traps||[]).filter(t=>t.base&&t.owner===pi)].map(u=>cardHTML(u,h)).join('')||'<span class="muted">vazia</span>'}</div></div>${pilesHTML(pi)}</div>`};
 root.innerHTML=`<div class="bwrap"><div class="bmain">${banner()}${stripHTML(op,h)}${base(op)}${boardOpen(op,me)}${b}</div>${base(me)}<div class="bdock">${!spect&&myTurn()?`<div class="endbar"><button class="pri end" data-act="end" title="Encerrar o turno">Encerrar turno · ${G.p[me].actions} ${G.p[me].actions===1?'ação':'ações'}</button></div>`:''}${stripHTML(me,h)}
 <div class="bhand">${spect?'<span class="muted">Espectador: as mãos ficam escondidas.</span>':G.p[me].hand.map(u=>cardHTML(u,h,{hand:true})).join('')||'<span class="muted">mão vazia</span>'}</div>${spect?'':handManualBar(me)}</div>
 <div class="muted small">Mão do adversário: ${G.p[op].hand.length} cartas · Partida ${esc(B.code)}</div></div>
 <aside class="bside"><div class="pane" id="bAct">${actionsHTML()}</div><div class="pane" id="bDet">${detailHTML(findU(B.sel&&B.sel.uid)||findU(B.hover))}</div>
 <div class="pane"><div class="row"><button class="small" data-act="undo" title="Volta a partida para o estado anterior à última jogada (para testes)">↶ Desfazer jogada</button><button class="small ${document.body.classList.contains('fsm')?'pri':''}" data-act="fsm" title="Tela cheia: esconde o menu do site e usa a tela inteira (Esc para sair)">${document.body.classList.contains('fsm')?'✓ ':'⛶ '}Tela cheia</button><button class="small ${B.big?'pri':''}" data-act="bigb" title="Aumenta as cartas do campo e estreita o painel lateral">${B.big?'✓ ':''}Campo maior</button></div><label class="chk small"><input type="checkbox" id="apChk" ${B.autoPass?'checked':''}> Passar automaticamente nas janelas de resposta</label><label class="chk small"><input type="checkbox" id="zoomChk" ${B.zoomOn?'checked':''}> Ampliar carta ao passar o mouse (no celular: segure o dedo)</label><label class="chk small"><input type="checkbox" id="sndChk" ${B.snd?'checked':''}> Sons</label><label class="chk small"><input type="checkbox" id="animChk" ${B.anim?'checked':''}> Animações</label><label class="chk small"><input type="checkbox" id="artChk" ${B.artOn?'checked':''}> Mostrar as artes (cartas e campo de batalha)</label><label class="small fdk">Escurecer o campo de batalha <input type="range" id="fieldDk" min="0" max="90" step="5" value="${B.fieldDk}"> <span id="fieldDkV">${B.fieldDk}%</span></label></div><div class="pane"><h3>Histórico</h3><ul class="blog">${G.log.slice(-80).reverse().map(l=>`<li class="${/^—/.test(l)?'tn':''}">${esc(l)}</li>`).join('')}</ul><button data-act="copylog">Copiar histórico</button></div></aside></div>`;
 maybeModal()}
function handManualBar(me){const s=B.sel;const u=s&&findU(s.uid);if(!u||u.loc!=='hand'||u.owner!==me||G.over)return'';const t=u.c.t;const P=G.p[me];let pb='';
 if(myTurn()){if(t==='Recurso'&&!P.energyPlayed)pb+=`<button class="pri" data-act="energycard">Jogar ${esc(u.name)} como energia</button>`;
  else if(t!=='Recurso'&&t!=='Recurso Básico'){if(isTrapCard(u.c)&&canSetTrap(me,u))pb+=`<button data-act="trap">Preparar virada para baixo</button>`;
   if(t!=='Armadilha'&&isSupported(u.name)&&!isTrapCard(u.c)&&canPlay(me,u)){const k=needsTarget(u);pb+=k?`<span class="small muted">${k==='place'?'Clique numa casa verde ou na sua base para jogar':k==='row'?'Clique numa fileira para jogar':'Clique no alvo destacado para jogar'}</span>`:`<button class="pri" data-act="playnow">Jogar ${esc(u.name)}</button>`}}}
 if(t==='Recurso'||t==='Recurso Básico')return pb?`<div class="hmbar">${pb}</div>`:'';let lbl='';
 if(myTurn()){const sup=isSupported(u.name);if(t!=='Armadilha'&&!(sup&&!isTrapCard(u.c))&&(!sup||t==='Reação'))lbl=t==='Reação'?'Jogar Reação (efeito manual)':'Jogar com efeito manual'}
 else if(t==='Reação'&&G.phase==='play')lbl='Jogar Reação (efeito manual)';
 let tb='';if(myTurn()&&u.kw.tocaia&&canPlay(me,u))tb=`<button class="${B.hide?'pri':''}" data-act="tocaia">${B.hide?'✓ Vai entrar em Tocaia (clique numa casa)':'Jogar em Tocaia (oculta)'}</button>`;
 const mb=lbl&&canPlayManual(me,u)?`<button class="pri" data-act="manual">${lbl}: ${esc(u.name)}</button>`:'';if(!mb&&!tb&&!pb)return'';return`<div class="hmbar">${pb}${tb}${mb}</div>`}
function endOverlay(){if(!G||!G.over||B.endHide===G.turnNo)return'';const w=G.over.winner,me=ME();const t=w<0?'Empate':me<0?esc(G.p[w].name)+' venceu':w===me?'Vitória!':'Derrota';return`<div class="endov ${w===me?'win':w<0?'tie':'loss'}"><div class="endbox"><h2>${t}</h2><div class="row"><button class="pri" data-act="leave">Voltar ao início</button><button data-act="endhide">Ver o tabuleiro</button></div></div></div>`}
function banner(){if(G.over){const w=G.over.winner;if(w<0)return'<div class="ban">Empate.</div>'+endOverlay();return endOverlay()+`<div class="ban ${w===ME()?'win':''}">${w===ME()?'Vitória!':ME()<0?esc(G.p[w].name)+' venceu.':'Derrota.'}</div>`}
 if(G.phase==='mull')return`<div class="ban">Troca de cartas inicial (mulligan)…</div>`;
 if(G.trapAsk)return`<div class="ban">${G.trapAsk.owner===ME()?'Sua armadilha pode disparar: decida na janela.':'O adversário está decidindo se dispara uma armadilha…'}</div>`;
 if(G.madAsk)return`<div class="ban">${G.madAsk.p===ME()?'Loucura: resolva os marcadores.':'O adversário está resolvendo a Loucura…'}</div>`;
 if(G.whQ&&G.whQ.length)return`<div class="ban">${G.whQ[0].by===ME()?'Sussurro: escolha o alvo.':'Um Sussurro está sendo resolvido…'}</div>`;
 if(G.sabAsk)return`<div class="ban">${G.sabAsk.by===ME()?'Escolha a construção para sabotar.':'O adversário está escolhendo o que sabotar…'}</div>`;
 if(G.regenAsk){const u=findU(G.regenAsk[0]);return`<div class="ban">${u&&u.owner===ME()?'Decida se paga Regenerar.':'O adversário decide se paga Regenerar…'}</div>`}
 if(G.resp){const A=G.resp;return`<div class="ban">${A.by===ME()?'Janela de resposta: decida antes que a jogada resolva.':'Aguardando a resposta do adversário…'}</div>`}
 if(G.manualDue)return`<div class="ban">${G.manualDue.by===ME()?'Resolva o efeito da sua carta.':'O adversário está resolvendo o efeito da carta…'}</div>`;
 if(G.pending){const inv=findU(G.pending.inv);return`<div class="ban">${G.pending.by===ME()?'Sua base foi invadida: escolha quem defende.':'Aguardando a Defesa da base do adversário…'}${inv?' ('+esc(hiddenFor(inv)?'unidade oculta':inv.name)+')':''}</div>`}
 return ME()<0?'':`<div class="ban ${myTurn()?'go':''}">${myTurn()?'Sua vez.':'Vez do adversário. Você pode jogar Reações com as ações que guardou.'}</div>`}
function detailHTML(u){if(!u)return'<p class="muted">Passe o mouse ou toque numa carta para ver o texto e as ferramentas.</p>';
 if(hiddenFor(u))return`<h3>${u.trap?'Carta virada para baixo':'Carta oculta'}</h3><p>${u.trap?'Uma Armadilha ou Reação com Preparar. O dono dispara quando o Gatilho acontecer.':'Unidade com Tocaia. É revelada quando ataca ou é atacada.'}</p>`;
 const c=u.c,isU=(c.t==='Unidade'||c.t==='Construção')&&!u.trap;const g=D();const kws=R.kwsIn(g,(c.h||'')+' '+(c.cat||''));
 return`${CalShared.artHTML(c.n,'d')}<h3 style="--nc:${NATCOL[c.nat]||'#999'}" class="nh">${esc(c.n)}</h3><p class="line"><b>${esc(c.t)}</b> · ${esc(c.nat)}${c.cl?' · '+esc(c.cl):''}${c.cat?' · '+esc(c.cat):''}</p>
 <p class="line">Custo <b>${costTxt(u)}</b>${isU?` · Ataque <b>${atk(u)}</b> · Defesa <b>${dfn(u)}</b>${u.dmg?` · dano ${u.dmg}`:''}`:''}</p>${isU&&u.loc!=='hand'&&(atk(u)!==(+c.a||0)||dfn(u)!==(+c.d||0))?`<p class="line muted">Base, sem modificadores: Ataque <b>${+c.a||0}</b> · Defesa <b>${+c.d||0}</b></p>`:''}
 ${c.h?`<p class="txt">${CalShared.kwHtml(c.h)}</p>`:''}${u.under&&u.under.length?`<p class="line"><b>Sob esta carta (${u.under.length}):</b> ${u.under.map(n=>esc(n)).join(', ')} <a href="#" data-under="${u.uid}">ver</a></p>`:''}${u.mods.length?`<p class="muted">Modificações: ${u.mods.map(m=>esc(m.name)).join(', ')}</p>`:''}
 ${kws.length?'<dl class="gl2">'+kws.map(k=>`<dt>${esc(k.k)}</dt><dd>${esc(k.d)}</dd>`).join('')+'</dl>':''}
 ${u.owner===ME()&&G.phase==='play'&&!u.trap&&alive(u)?quickHTML(u):''}${(alive(u)||u.loc==='trap')&&ME()>=0&&G.phase==='play'?toolsHTML(u):''}`}
function quickHTML(u){const qs=quickAbs(u);if(!qs.length)return'';const can=canQuick(u);return`<div class="qx">${qs.map((q,i)=>`<button class="pri" data-qx="${i}" data-uid="${u.uid}" ${can&&q.R<=energyAvail(u.owner)?'':'disabled'}>${q.R}R: ${esc(q.txt)}</button>`).join('')}<p class="small muted">Custa 1 ação (também no turno do adversário, com ações guardadas). Pode pagar várias vezes e somar.</p></div>`}
function toolsHTML(u){const own=u.owner===ME();const a=[];
 if(u.trap&&own)a.push(`<button class="pri" data-tool="fire" data-uid="${u.uid}">Disparar (revelar e resolver)</button>`);
 if(!u.trap){a.push(`<div class="tools"><span>Dano</span><button data-tool="dmg+" data-uid="${u.uid}">+1</button><button data-tool="dmg-" data-uid="${u.uid}">−1</button>
 <span>Marcador +1/+1</span><button data-tool="cnt+" data-uid="${u.uid}">+1</button><button data-tool="cnt-" data-uid="${u.uid}">−1</button>
 <span>Marcador +1/+0</span><button data-tool="pa+" data-uid="${u.uid}">+1</button><button data-tool="pa-" data-uid="${u.uid}">−1</button>
 <span>Marcador +0/+1</span><button data-tool="pd+" data-uid="${u.uid}">+1</button><button data-tool="pd-" data-uid="${u.uid}">−1</button>
 <span>Até o fim do turno</span><button data-tool="ta+" data-uid="${u.uid}">+1/+0</button><button data-tool="ta-" data-uid="${u.uid}">−1/−0</button><button data-tool="td+" data-uid="${u.uid}">+0/+1</button><button data-tool="td-" data-uid="${u.uid}">−0/−1</button></div>`);
  a.push(`<div class="row"><button data-tool="tap" data-uid="${u.uid}">${u.tapped?'Desvirar':'Virar'}</button><button data-tool="hand" data-uid="${u.uid}">Devolver à mão</button><button class="warn" data-tool="kill" data-uid="${u.uid}">Destruir</button></div>`)}
 return`<details class="tl" ${B.toolsOpen?'open':''}><summary>Ferramentas (efeitos manuais)</summary>${a.join('')}<p class="small muted">Use para aplicar efeitos ainda não automáticos. Tudo fica registrado no histórico.</p></details>`}
function actionsHTML(){const me=ME();if(me<0)return'<p class="muted">Você está assistindo esta partida.</p><button data-act="leave">Voltar</button>';
 if(G.over)return'<button data-act="leave">Voltar ao início</button>';
 if(G.phase==='mull')return'<p class="muted">Aguardando a troca de cartas.</p>';
 const P=G.p[me];let a='';const s=B.sel;const u=s&&findU(s.uid);
 if(u&&s.type==='hand'&&u.owner===me){
  if(s.mode==='trap')a+=`<p class="hint">Clique numa casa vazia do seu campo ou na sua base para preparar <b>${esc(u.name)}</b> virada para baixo.</p>`;
  else if(myTurn()){
   if(u.c.t==='Recurso')a+=P.energyPlayed?'<p class="muted">Você já fez a jogada de energia neste turno.</p>':`<button class="pri" data-act="energycard">Jogar como energia${u.cost.D?' (descarta '+u.cost.D+')':''}</button>`;
   else{
    if(isTrapCard(u.c))a+=canSetTrap(me,u)?`<button class="pri" data-act="trap">Preparar virada para baixo</button>`:'<p class="muted">Sem ação ou energia para preparar.</p>';
    if(u.c.t!=='Armadilha'){const sup=isSupported(u.name);
     if(sup&&!isTrapCard(u.c)){if(canPlay(me,u)){const k=needsTarget(u);a+=`<p class="hint">${k==='place'?'Clique numa casa verde do seu campo ou na sua base'+(baseCost(u).R+baseCost(u).D<u.cost.R+u.cost.D?' (na base custa '+((baseCost(u).D?baseCost(u).D+'D ':'')+(baseCost(u).R?baseCost(u).R+'R':''))+')':'')+'.':k==='row'?'Clique numa fileira do tabuleiro.':k?'Clique no alvo destacado.':'Efeito automático.'}</p>`;if(!k)a+=`<button class="pri" data-act="playnow">Jogar ${esc(u.name)}</button>`;if(u.kw.tocaia)a+=`<label class="chk"><input type="checkbox" id="hideChk" ${B.hide?'checked':''}> Jogar oculta (Tocaia)</label>`}
      else a+=`<p class="muted">${P.actions<1?'Sem ações.':uniqueBlocked(me,u)?'Já existe uma cópia em jogo (Única/Herói).':'Energia ou cartas insuficientes.'}</p>`}
     else if(!sup||u.c.t==='Reação'){a+=canPlayManual(me,u)?`<button data-act="manual">Jogar com efeito manual</button><p class="small muted">O efeito desta carta ainda não é automático: o jogo paga o custo e registra o texto; apliquem o efeito com as ferramentas.</p>`:`<p class="muted">${whyNot(me,u)}</p>`}}}}
  else if(u.c.t==='Reação'&&G.phase==='play'){a+=canPlayManual(me,u)?`<button class="pri" data-act="manual">Jogar Reação (efeito manual)</button><p class="small muted">Gasta 1 ação guardada e o custo.</p>`:`<p class="muted">${whyNot(me,u)}</p>`}
  a+=`<button data-act="cancel">Cancelar seleção</button><hr>`}
 else if(u&&s.type==='unit'&&u.owner===me&&myTurn()){const abs=abilities(u);a+=`<p class="hint">Verde: mover. Vermelho: atacar.${u.loc==='base'?' Sair da base custa 1 ação.':''}</p>`;for(const ab of abs)a+=`<button data-act="ab" data-ab="${ab.id}">${esc(ab.label)}</button>`;a+=`<button data-act="cancel">Cancelar seleção</button><hr>`}
 else if(u&&s.type==='unit'&&u.owner===me&&!myTurn()){const abs=abilities(u);for(const ab of abs)a+=`<button data-act="ab" data-ab="${ab.id}">${esc(ab.label)}</button>`;a+=`<button data-act="cancel">Cancelar seleção</button><hr>`}
 else if(s&&s.type==='ability')a+=`<p class="hint">Escolha o alvo destacado.</p><button data-act="cancel">Cancelar</button><hr>`;
 if(G.resp&&G.resp.by===me)a=`<p class="hint">Janela de resposta aberta.</p><button class="pri" data-act="respopen">Ver opções de resposta</button><button data-act="resppass">Passar (deixar resolver)</button><hr>`+a;
 if(myTurn())a+=`<button class="pri end" data-act="end">Encerrar turno</button>`;
 a+=`<details class="tl"><summary>Ferramentas do jogador</summary><div class="tools"><span>Sua vida</span><button data-ptool="life+">+1</button><button data-ptool="life-">−1</button><span>Vida dele</span><button data-ptool="olife+">+1</button><button data-ptool="olife-">−1</button></div>
 <div class="row"><button data-ptool="draw">Comprar 1</button><button data-ptool="discard">Descartar…</button><button data-ptool="peek">Ver mão do adversário</button><button data-ptool="odiscard">Adversário descarta (você escolhe)…</button><button data-ptool="search">Procurar no deck…</button><button data-ptool="grave">Do cemitério para a mão…</button><button data-ptool="shuffle">Embaralhar deck</button><button data-ptool="energy+">+1 energia neste turno</button></div></details>
 <button data-act="leave" class="small">Sair da mesa (a partida continua salva)</button><button data-act="delgame" class="small">Apagar esta partida</button>`;
 return a}


/* ---------- gatilhos de Armadilhas (e Reações com Preparar viradas) ---------- */
function gatilho(t){const m=(t.c.h||'').match(/Gatilho:\s*(.*?)\s*Efeito:/i);return m?m[1].toLowerCase():''}
function efeito(t){const m=(t.c.h||'').match(/Efeito:\s*(.*)$/i);return m?m[1]:''}
const near=(t,p)=>!t.base&&p&&Math.abs(t.r-p.r)+Math.abs(t.col-p.c)<=1;
const rear=o=>o===0?3:0;
function trapMatches(t,ev){const g=gatilho(t);if(!g)return false;const o=t.owner;
 if(ev.kind==='move'||ev.kind==='enter'){const u=findU(ev.unit);if(!u||u.owner===o)return false;const to=ev.to,from=ev.from;
  if(/entra numa casa adjacente|se move para uma casa adjacente a esta/.test(g)&&near(t,to))return true;
  if(/entra na casa desta/.test(g)&&!t.base&&to&&to.r===t.r&&to.c===t.col)return true;
  if(/adjacente a uma unidade (\S+) sua/.test(g)){const nat=g.match(/adjacente a uma unidade (\S+) sua/)[1];if(G.board.flat().some(x=>x&&x.owner===o&&x.c.nat.toLowerCase()===nat&&Math.abs(x.r-to.r)+Math.abs(x.col-to.c)===1))return true}
  if(ev.kind==='enter'&&/entra no (tabuleiro|campo de batalha)/.test(g))return true;
  if(ev.kind==='move'){
   if(/se move\.?$/.test(g))return true;
   const mine=ownRows(o);const fromIn=from&&mine.includes(from.r);
   if(/(invade |entra n)a sua retaguarda/.test(g)&&to.r===rear(o)&&!(from&&from.r===rear(o)))return true;
   if(/(invade |entra n)o seu campo/.test(g)&&mine.includes(to.r)&&!fromIn)return true}
  return false}
 if(ev.kind==='death'){if(ev.owner!==o)return false;if(/pelo advers[áa]rio/.test(g)&&ev.by===o)return false;const dm=g.match(/uma unidade (?:(\S+) )?sua é destruída/);if(!dm)return false;if(!dm[1])return true;const k=dm[1].toLowerCase();return(ev.nat||'').toLowerCase()===k||(ev.cl||'').toLowerCase()===k}
 if(ev.kind==='play'){const u=findU(ev.unit);if(u&&u.owner===o)return false;
  if(/joga uma unidade no (tabuleiro|campo de batalha)/.test(g))return ev.ctype==='Unidade'&&ev.board;
  if(/joga uma unidade/.test(g))return ev.ctype==='Unidade';
  if(/joga uma modificação/.test(g))return ev.ctype==='Modificação';
  if(/joga uma construção/.test(g))return ev.ctype==='Construção'||(/recurso/.test(g)&&ev.ctype==='Recurso');
  if(/joga uma tática ou reação/.test(g))return !!ev.window&&(ev.ctype==='Tática'||ev.ctype==='Reação');
  return false}
 if(ev.kind==='attack'){const a=findU(ev.a);if(!a||a.owner===o)return false;const tp=ev.t.player!==undefined,tu=tp?null:findU(ev.t.uid);
  if(/sem voar/.test(g)&&(a.kw.voar||a.tKw.voar))return false;
  if(/com voar ataca/.test(g))return !!(a.kw.voar||a.tKw.voar);
  if(/ataca uma carta na coluna desta/.test(g))return !t.base&&tu&&tu.loc==='board'&&tu.col===t.col;
  if(/ataca você ou uma carta na sua base/.test(g))return (tp&&ev.t.player===o)||(tu&&tu.loc==='base'&&tu.owner===o);
  if(/ataca você|causa dano a você|causaria dano a você/.test(g)){if(/n[ãa]o ve[íi]culo/.test(g)&&/ve[íi]culo/i.test(a.c.cat||''))return false;return(tp&&ev.t.player===o)||(tu&&tu.isLeader&&tu.owner===o)}
  if(/ataca uma construção sua/.test(g))return tu&&tu.owner===o&&tu.c.t==='Construção';
  {const pm=g.match(/uma unidade ((?:[A-ZÀ-Úa-zà-ú]+)(?: ou [A-ZÀ-Úa-zà-ú]+)? )?sua (?:receberia dano|é atacada|é escolhida como alvo de um ataque)/);if(pm){if(!tu||tu.owner!==o||!isUnit(tu))return false;if(!pm[1])return true;const ks=pm[1].trim().toLowerCase().split(' ou ');return ks.some(k=>(tu.c.nat||'').toLowerCase()===k||(tu.c.cl||'').toLowerCase()===k)}}
  const mm=g.match(/ataca uma unidade (\S+) sua/);if(mm)return tu&&tu.owner===o&&tu.c.nat.toLowerCase()===mm[1];
  if(/^uma unidade inimiga ataca\.?$/.test(g))return (tp&&ev.t.player===o)||(tu&&tu.owner===o);
  return false}
 return false}
function askTraps(evs,after){const asks=[];for(const t of (G.traps||[]))for(const ev of evs)if(t.loc==='trap'&&trapMatches(t,ev)){asks.push({t:t.uid,ev});break}
 for(const ev of evs)if(ev.kind==='move'){const mu=findU(ev.unit);for(const x of ambushers(mu))if(!asks.length||findU(asks[0].t).owner===x.owner)asks.push({t:x.uid,ev,amb:true})}
 if(!asks.length)return false;const owner=findU(asks[0].t).owner;G.trapAsk={owner,asks,after};log(`${G.p[owner].name} tem armadilha que pode disparar…`);return true}
function autoEffect(t,ev){const ef=efeito(t);const low=ef.toLowerCase();const out={cancel:false};const u=findU(ev.a||ev.unit);const done=[];
 if(tokensFromText(t.owner,ef,{unit:u,cl:t.c.cl&&t.c.nat==='Insetos'?t.c.cl:'Formicus'}))done.push('fichas criadas');
 {const tg=ev.t&&ev.t.uid!==undefined?findU(ev.t.uid):null;
 if(t.name==='Estigma da Alma'&&ev.kind==='death'){const n=ev.atk||0;if(n>0){hurtPlayer(1-t.owner,n,null);log(`Estigma da Alma: ${G.p[1-t.owner].name} sofre ${n} de dano (Ataque de ${ev.name}).`);checkDeaths()}else log(`Estigma da Alma: ${ev.name} tinha Ataque 0.`);return out}
 if(t.name==='Armadilha Explosiva'&&u&&alive(u)){out.cancel=true;const n=G.p[t.owner].hand.length;const d=n?dealDamage(null,u,n):0;log(`Armadilha Explosiva: o dano é prevenido e ${u.name} recebe ${d} de dano (cartas na mão).`);checkDeaths();return out}
 if(t.name==='Olhar Amedrontador'&&u&&alive(u)){u.noAttackUntil=G.turnNo+1;u.buffs.push({a:-2,exp:G.turnNo+1});log(`Olhar Amedrontador: ${u.name} fica paralisada de medo (-2/-0, não ataca até o fim do próximo turno do dono).`);return out}
 if(t.name==='Bote da Armadeira'&&tg&&alive(tg)){tg.tKw.inic=true;tg.tKw.veneno=Math.max(kwN(tg,'veneno'),1);log(`Bote da Armadeira: ${tg.name} ganha Iniciativa e Veneno 1.`);return out}
 if(t.name==='Puxar para o Chão'&&u&&alive(u)){(u.kwNo=u.kwNo||[]).push({k:'voar',exp:G.turnNo+1});const d=dealDamage(null,u,1);log(`Puxar para o Chão: ${u.name} perde Voar e recebe ${d} de dano.`);checkDeaths();return out}
 if(t.name==='Teia Oculta'&&u&&alive(u)){out.cancel=true;u.buffs.push({d:-2,exp:G.turnNo+1});(u.kwNo=u.kwNo||[]).push({k:'voar',exp:G.turnNo+3});u.noMoveUntil=Math.max(u.noMoveUntil||0,G.turnNo+2);log(`Teia Oculta: o ataque de ${u.name} é cancelado; -0/-2, sem Voar e Presa.`);checkDeaths();return out}
 if(t.name==='Bicadas no Escuro'&&u&&alive(u)){const d=dealDamage(null,u,2);u.buffs.push({a:-2,exp:G.turnNo+1});log(`Bicadas no Escuro: ${d} de dano e -2/-0 em ${u.name}.`);checkDeaths();return out}
 if(t.name==='Poça Radioativa'&&u&&alive(u)){dealDamage(null,u,3);log(`Poça Radioativa: 3 de dano em ${u.name}.`);checkDeaths();if(!alive(u)){const ms=units(t.owner).filter(x=>x.c.nat==='Mutantes');if(ms.length){ms[0].cnt++;log(`Poça Radioativa: ${ms[0].name} ganha 1 marcador +1/+1.`)}}return out}
 if(t.name==='Bote da Traíra'&&u&&alive(u)){const ps=units(t.owner).filter(x=>x.loc==='board'&&x.c.nat==='Peixes'&&alive(x)&&u.loc==='board'&&Math.abs(x.r-u.r)+Math.abs(x.col-u.col)===1);if(!ps.length)return out;const go=x=>{if(x&&alive(x)&&alive(u)){log(`Bote da Traíra: ${x.name} ataca ${u.name}.`);combat(x,u);checkDeaths();checkWin()}};if(ps.length===1)go(ps[0]);else{const lb=ps.map(x=>`${x.name} (${locTxt(x)})`);window.__calChoose(t.owner,'Bote da Traíra: qual unidade Peixes ataca?',lb,c=>go(ps[lb.indexOf(c)]))}return out}
 if(t.name==='Ilusão Telepática'&&u&&alive(u)&&u.loc==='board'){const alt=units(u.owner).filter(x=>x!==u&&x.loc==='board'&&alive(x)&&Math.abs(x.r-u.r)+Math.abs(x.col-u.col)===1);out.cancel=true;if(!alt.length){log('Ilusão Telepática: o ataque é cancelado.');return out}const go=x=>{if(x&&alive(x)&&alive(u)){log(`Ilusão Telepática: ${u.name} ataca ${x.name}, aliada dele!`);combat(u,x);checkDeaths();checkWin()}};if(alt.length===1)go(alt[0]);else{const lb=alt.map(x=>`${x.name} (${locTxt(x)})`);window.__calChoose(t.owner,'Ilusão Telepática: o ataque vai para qual unidade dele?',lb,c=>go(alt[lb.indexOf(c)]))}return out}
 if(t.name==='Fio de Alarme'){const P=G.p[t.owner];draw(P);const c=P.hand[P.hand.length-1];log(`Fio de Alarme: ${P.name} compra 1 carta.`);if(c&&(c.c.t==='Armadilha'||(c.c.t==='Reação'&&/^Preparar/i.test(c.c.h||'')))){const cs=[];for(const r of ownRows(t.owner))for(let k=0;k<COLS;k++)if(!G.board[r][k]&&!G.traps.some(x=>x.r===r&&x.col===k))cs.push({r,c:k});if(cs.length)window.__calCell(t.owner,cs,m=>{if(!m||!P.hand.includes(c))return;P.hand.splice(P.hand.indexOf(c),1);c.trap=true;c.loc='trap';c.base=false;c.fresh=false;c.r=m.r;c.col=m.c;c.hidden=true;G.traps.push(c);log(`Fio de Alarme: ${P.name} prepara uma carta de graça.`)},'Fio de Alarme: preparar a carta comprada em qual casa?')}return out}}
 if(t.name==='Esporos Mutagênicos'&&ev.kind==='play'){let host=null,mi=-1;for(const x of[...units(0),...units(1)]){const i=x.mods.findIndex(m=>m.uid===ev.unit);if(i>=0){host=x;mi=i;break}}if(!host){log('Esporos Mutagênicos: a Modificação não está mais em jogo.');return out}const md=host.mods.splice(mi,1)[0];const ms=units(t.owner).filter(x=>x.c.nat==='Mutantes'&&alive(x));const go=x=>{if(x&&alive(x)){x.mods.push(md);log(`Esporos Mutagênicos: ${md.name} é cancelada e vai para ${x.name}.`)}else{G.p[host.owner].grave.push(md.name);log(`Esporos Mutagênicos: ${md.name} é cancelada.`)}checkDeaths()};if(ms.length>1){const lb=ms.map(x=>`${x.name} (${locTxt(x)})`);window.__calChoose(t.owner,`Esporos Mutagênicos: ${md.name} vai para qual unidade Mutantes?`,lb,c=>go(ms[lb.indexOf(c)]))}else go(ms[0]);return out}
 if(t.name==='Isca Eficiente'&&u&&alive(u)&&u.loc==='board'){draw(G.p[t.owner]);const cs=[];for(const r of ownRows(u.owner))for(let k=0;k<COLS;k++)if(!G.board[r][k])cs.push({r,c:k});log('Isca Eficiente: compra 1 carta.');if(cs.length)window.__calCell(t.owner,cs,m=>{if(!m||!alive(u)||u.loc!=='board'||G.board[m.r][m.c])return;G.board[u.r][u.col]=null;placeOnBoard(u,m.r,m.c);log(`Isca Eficiente: ${u.name} entra na coluna ${m.c+1}, ${m.r===rearRow(u.owner)?'retaguarda':'vanguarda'} dele.`)},`Isca Eficiente: em qual casa ${u.name} entra?`);return out}
 if(t.name==='Alçapão'&&u&&alive(u)){const P=G.p[t.owner];const c={r:vanRow(t.owner),c:u.loc==='board'?u.col:-1};const hs=P.hand.filter(x=>x.c.t==='Unidade'&&x.c.cl==='Aracnus'&&totalCost(x.c)<=2);if(c.c<0||G.board[c.r][c.c]||!hs.length){log(`Alçapão: ${!hs.length?'nenhuma unidade Aracnus de custo até 2 na mão':'a casa da vanguarda está ocupada'}.`);return out}
  const go=x=>{if(!x||!P.hand.includes(x)||!alive(u))return;P.hand.splice(P.hand.indexOf(x),1);x.fresh=true;placeOnBoard(x,c.r,c.c);x.tA+=1;x.tD+=1;u.attacked=true;log(`Alçapão! ${x.name} salta da toca na frente de ${u.name} (+1/+1) e vira o alvo.`);onEnter(t.owner,x);combat(u,x);checkDeaths();checkWin()};out.cancel=true;
  if(hs.length>1){const lb=hs.map(x=>x.name);window.__calChoose(t.owner,'Alçapão: qual unidade Aracnus sai da toca?',lb,n=>go(hs[lb.indexOf(n)]))}else go(hs[0]);return out}
 if(t.name==='Cardume Emboscado'&&u&&alive(u)){const P=G.p[t.owner];const hs=P.hand.filter(x=>x.c.t==='Unidade'&&x.c.nat==='Peixes'&&totalCost(x.c)===0);if(t.base||G.board[t.r][t.col]||!hs.length){log(`Cardume Emboscado: ${!hs.length?'nenhuma unidade Peixes de custo zero na mão':'a casa está ocupada'}.`);return out}
  const r0=t.r,c0=t.col;const go=x=>{if(!x||!P.hand.includes(x)||!alive(u)||G.board[r0][c0])return;P.hand.splice(P.hand.indexOf(x),1);x.fresh=true;placeOnBoard(x,r0,c0);log(`Cardume Emboscado: ${x.name} surge e ataca ${u.name}.`);onEnter(t.owner,x);combat(x,u);checkDeaths();checkWin()};
  if(hs.length>1){const lb=hs.map(x=>x.name);window.__calChoose(t.owner,'Cardume Emboscado: qual peixe surge?',lb,n=>go(hs[lb.indexOf(n)]))}else go(hs[0]);return out}
 if(t.name==='Contra-Muralha'&&u&&alive(u)){const tg=ev.t&&ev.t.uid!==undefined?findU(ev.t.uid):null;if(tg){u.cmT={tg,d0:tg.dmg};log('Contra-Muralha preparada: depois do ataque, conserta a construção e fere a atacante.')}return out}
 if(t.name==='Mergulho do Falcão'&&u&&alive(u)){const av=units(t.owner).filter(x=>x.loc==='board'&&alive(x)&&x.c.nat==='Aves'&&hasK(x,'voar')&&!heldByHoppu(x));if(!av.length){log('Mergulho do Falcão: nenhuma unidade Aves com Voar no campo de batalha.');return out}
  const go=x=>{if(!x||!alive(x)||!alive(u))return;x.tA+=2;log(`Mergulho do Falcão! ${x.name} mergulha sobre ${u.name} (+2/+0).`);combat(x,u);x.tA-=2;checkDeaths();checkWin()};
  if(av.length===1)go(av[0]);else{const lbl=av.map(x=>`${x.name} (${locTxt(x)})`);window.__calChoose(t.owner,'Mergulho do Falcão: qual unidade ataca?',lbl,c=>go(av[lbl.indexOf(c)]))}return out}
 if(t.name==='Torreta Oculta'&&u&&alive(u)){const d=dealDamage(null,u,2);u.noMoveUntil=1e9;spawnTurret(t.owner,{loc:'board',r:u.r,col:u.col});done.push(`${d} de dano em ${u.name}, que não pode mais se mover; Torreta criada ao lado`);checkDeaths();checkWin();log(`Automático: ${done.join('; ')}.`);return out}
 if(t.name==='Contramedida'&&ev.kind==='play'){draw(G.p[t.owner]);log('Contramedida: compra 1 carta.')}
 if((t.name==='Bolha Recuperativa'||t.name==='Carapaça Endurecida')&&ev.kind==='attack'&&ev.t&&ev.t.uid!==undefined){const tg=findU(ev.t.uid);if(tg&&tg.owner===t.owner){const n=t.name==='Bolha Recuperativa'?2:(tg.c.nat==='Crustáceos'?4:3);tg.prevent=(tg.prevent||0)+n;if(t.name==='Bolha Recuperativa'){const h0=tg.dmg;healUnit(tg,2);log(`Bolha Recuperativa: ${tg.name} previne 2 e recupera ${h0-tg.dmg}.`)}else log(`Carapaça Endurecida: ${tg.name} previne ${n} de dano.`)}return out}
 if(/o ataque é cancelado|cancele essa carta|cancele o ataque|cancele-a/.test(low)&&(ev.kind==='attack'||ev.kind==='play')){out.cancel=true;done.push(ev.kind==='attack'?'ataque cancelado':'carta cancelada');
  if(ev.kind==='play'&&u&&(u.loc==='board'||u.loc==='base')&&u.owner!==t.owner){removeFrom(u);if(/cemit[ée]rio/.test(low)){u.loc='grave';G.p[u.owner].grave.push(u.name);done.push(`${u.name} vai para o cemitério`)}else{const n=mk(u.name,u.owner);n.loc='hand';G.p[u.owner].hand.push(n);done.push(`${u.name} volta para a mão`)}}}
 if(/devolva-a à sua mão/.test(low)&&ev.kind==='attack'&&ev.t&&ev.t.uid!==undefined){const tg=findU(ev.t.uid);if(tg&&tg.owner===t.owner&&alive(tg)){bounce(tg);out.cancel=true;done.push(`${tg.name} volta para a mão; ataque cancelado`)}}
 {const pv=low.match(/previna (\d+|todo o)(?: de)? dano/);if(pv&&ev.kind==='attack'&&ev.t&&ev.t.uid!==undefined){const tg=findU(ev.t.uid);if(tg&&tg.owner===t.owner){const n=pv[1]==='todo o'?99:+pv[1];tg.prevent=(tg.prevent||0)+n;done.push(`${tg.name} previne ${pv[1]==='todo o'?'todo o':n} de dano`);if(/-1\/-0 permanentemente/.test(low))tg.buffs.push({a:-1,exp:1e9})}}}
 if(u&&alive(u)){
  const md=low.match(/(?:cause|recebe) (\d+) de dano(?: nela| na atacante| na construção)?/);if(md&&!/ao jogador|igual/.test(low.slice(0,low.indexOf(md[0])+md[0].length))){const n=dealDamage(null,u,+md[1]);done.push(`${n} de dano em ${u.name}`)}
  if(/não pode se mover|fica presa/.test(low)){u.noMoveUntil=G.turnNo+2;done.push(`${u.name} fica Presa até o fim da próxima rodada`)}
  if(/e não pode atacar até o fim da próxima rodada/.test(low)){u.noAttackUntil=G.turnNo+2;done.push(`${u.name} não ataca até o fim da próxima rodada`)}
  if(/não pode atacar neste turno|nem atacar/.test(low)){u.attacked=true;done.push(`${u.name} não ataca neste turno`)}
  if(/vire essa unidade/.test(low)){u.tapped=true;done.push(`${u.name} virada`)}
  if(/devolva-a à mão/.test(low)){bounce(u);done.push('volta para a mão')}
  else if(/destrua essa unidade/.test(low)&&/n[ãa]o her[óo]i/.test(low)&&/her[óo]i/i.test(u.c.cat||'')){log(`${t.name}: ${u.name} é Herói e não é destruída.`)}
  else if(/destrua-a se não for herói/.test(low)&&!(!u.c.cat.includes('Herói')&&(!/custo total (\d) ou menos/.test(low)||totalCost(u.c)<=+low.match(/custo total (\d) ou menos/)[1]))){done.push(`${u.name} resiste (Herói ou custo alto demais)`)}
  else if(/destrua essa unidade/.test(low)||(/destrua-a se não for herói/.test(low)&&!u.c.cat.includes('Herói')&&(!/custo total (\d) ou menos/.test(low)||totalCost(u.c)<=+low.match(/custo total (\d) ou menos/)[1]))){destroy(u,null);done.push(`${u.name} destruída`)}
  if(alive(u)&&ev.from&&/volta para a casa de onde (?:saiu|veio)/.test(low)&&!(/se ela sobreviver/.test(low)&&u.dmg>=dfn(u))&&!G.board[ev.from.r][ev.from.c]){G.board[u.r][u.col]=null;placeOnBoard(u,ev.from.r,ev.from.c);done.push(`${u.name} volta para a casa de onde saiu`)}}
 checkDeaths();checkWin();
 log(done.length?`Automático: ${done.join('; ')}. Confiram se falta alguma parte do efeito.`:'Efeito manual: apliquem com as ferramentas.');return out}
function resolveAsk(fireUid){const A=G.trapAsk;if(!A)return;let cancel=false;
 if(fireUid){const item=A.asks.find(x=>x.t===fireUid);const t=findU(fireUid);if(item&&t&&item.amb){const mv=findU(item.ev.unit);if(mv&&alive(mv)&&alive(t)){log(`Tocaia! ${t.name} sai do esconderijo e ataca ${mv.name}.`);reveal(t);combat(t,mv);checkDeaths();checkWin()}}else if(item&&t){fireTrap(t);cancel=autoEffect(t,item.ev).cancel||cancel}A.asks=A.asks.filter(x=>x.t!==fireUid&&findU(x.t)&&(x.amb?findU(x.t).hidden&&alive(findU(x.t))&&alive(findU(x.ev.unit)):findU(x.t).loc==='trap'));A.cancel=A.cancel||cancel;if(A.asks.length&&!G.over)return commit()}
 const after=A.after;const cancelled=A.cancel;G.trapAsk=null;
 if(after&&after.defense){const u=findU(after.defense);if(u)setDefense(u)}
 if(after&&after.attack&&!G.over){const a=findU(after.attack.a);const t=after.attack.t.player!==undefined?{player:after.attack.t.player}:findU(after.attack.t.uid);
  if(cancelled)log('O ataque foi cancelado.');else if(a&&t&&alive(a)&&(t.player!==undefined||alive(t))&&canAttack(a,t)){if(!startAttack(a,t))doAttack(a,t)}}
 commit()}


/* ---------- olhar a mão do adversário (Choco Gigante, Satélite Espião, Vidente…) ---------- */
function whyNot(me,u){const P=G.p[me];if(P.actions<1)return'Sem ação: você não guardou nenhuma ação do seu turno.';
 if(u.cost.R>energyAvail(me))return`Falta energia: precisa de ${u.cost.R}R e você tem ${energyAvail(me)} livre. Energia gasta só desvira no início do seu turno; para usar Reações no turno do adversário, guarde energia.`;
 if(u.cost.D>P.hand.length-1)return`Faltam cartas na mão para pagar ${u.cost.D}D.`;return'Não dá para jogar agora.'}
function showOppHand(fromCard){const op=1-ME();const hand=G.p[op].hand;
 modal(`<h3>Mão de ${esc(G.p[op].name)} (${hand.length})</h3><div class="pick">${hand.map(u=>`<div class="pk">${cardHTML(u,null,{back:false,reveal:true})}</div>`).join('')||'<p class="muted">Mão vazia.</p>'}</div><div class="row"><button data-mcancel>Fechar</button></div>`,'peek').onclick=e=>{if(e.target.closest('[data-mcancel]'))closeModal()}}
async function peekHand(u){if(!u||!G||G.over)return;const t=(u.c.h||'').toLowerCase();if(!/olh[ea] a mão do adversário/.test(t))return;const op=1-ME();
 if(/escolh\w* 1 carta[^.]*descart/.test(t)&&G.p[op].hand.length){const d=await chooseCards(`${u.name}: escolha 1 carta da mão de ${G.p[op].name} para ele descartar`,G.p[op].hand,1,{cancel:false});if(d&&d.length){discardCards(op,d);log(`${u.name}: ${G.p[ME()].name} olha a mão de ${G.p[op].name} e o faz descartar ${d[0].name}.`);commit()}}
 else{showOppHand(true);log(`${u.name}: ${G.p[ME()].name} olha a mão de ${G.p[op].name}.`);commit()}}

/* ---------- modais ---------- */
let modalKey=null;
function modal(html,key){modalKey=key||null;let m=$('#bmodal');if(!m){m=document.createElement('div');m.id='bmodal';document.body.appendChild(m)}m.innerHTML=`<div class="box">${html}</div>`;m.hidden=false;return m}
function closeModal(){const m=$('#bmodal');if(m){m.hidden=true;m.innerHTML=''}modalKey=null}
function chooseCards(title,list,n,{min=n,ok='Confirmar',cancel=true,names=false}={}){return new Promise(res=>{const chosen=new Set();
 const draw=()=>{const m=modal(`<h3>${esc(title)}</h3><div class="pick">${list.map((u,i)=>`<div class="pk ${chosen.has(i)?'on':''}" data-pk="${i}">${names?(fakeCard(u,Math.max(0,ME()))?frameHTML(fakeCard(u,Math.max(0,ME())),'fp'):esc(u)):cardHTML(u,null)}</div>`).join('')||'<p class="muted">Nada para escolher.</p>'}</div>
  <div class="row"><button class="pri" data-mok ${chosen.size<min||chosen.size>n?'disabled':''}>${esc(ok)} (${chosen.size}/${n})</button>${cancel?'<button data-mcancel>Cancelar</button>':''}</div>`,'choose');
  m.onclick=e=>{const pk=e.target.closest('[data-pk]');if(pk){const i=+pk.dataset.pk;chosen.has(i)?chosen.delete(i):chosen.size<n&&chosen.add(i);draw();return}
   if(e.target.closest('[data-mok]')){closeModal();res(list.filter((_,i)=>chosen.has(i)))}if(e.target.closest('[data-mcancel]')){closeModal();res(null)}}};draw()})}
async function maybeModal(){if(modalKey==='choose')return;const me=ME();if(me<0||!G)return;
 if(G.trapAsk&&G.trapAsk.owner===me){const A=G.trapAsk;const items=A.asks.map(x=>({x,t:findU(x.t)})).filter(o=>o.t);
  if(!items.length){resolveAsk(null);return}
  const evu=findU(A.asks[0].ev.a||A.asks[0].ev.unit);
  const m=modal(`<h3>${items.every(o=>o.x.amb)?'Tocaia: uma unidade chegou perto':'Sua armadilha pode disparar'}</h3><p>${evu?`<b>${esc(hiddenFor(evu)?'Uma unidade oculta':evu.name)}</b> ativou o gatilho.`:'O gatilho aconteceu.'} Quer disparar?</p>
   ${items.map(o=>`<div class="trq"><div><b>${esc(o.t.name)}</b>${o.x.amb?' <span class="small">(em Tocaia)</span>':''}<p class="small">${o.x.amb?'Revela esta unidade e ataca a unidade que chegou perto.':CalShared.kwHtml(o.t.c.h||'')}</p></div><button class="pri" data-fire="${o.t.uid}">${o.x.amb?'Revelar e atacar':'Disparar'}</button></div>`).join('')}
   <p class="small muted">Dano, cancelar ataque, impedir movimento, virar, devolver e destruir são aplicados sozinhos. O resto, apliquem com as ferramentas.</p>
   <div class="row"><button data-nofire>Não disparar</button></div>`,'trap');
  m.onclick=e=>{const f=e.target.closest('[data-fire]');if(f){closeModal();resolveAsk(+f.dataset.fire);return}if(e.target.closest('[data-nofire]')){closeModal();log(`${G.p[me].name} não dispara.`);resolveAsk(null)}};return}
 if(modalKey==='trap'&&!(G.trapAsk&&G.trapAsk.owner===me))closeModal();
 if(G.phase==='mull'&&!G.mull[me]){const other=1-me;const waitFirst=me===1&&!G.mull[0];
  if(waitFirst){if(modalKey!=='wait')modal('<h3>Troca de cartas</h3><p>Aguardando o adversário trocar as cartas dele. Depois é a sua vez.</p>','wait');return}
  if(modalKey==='mull')return;modalKey='mull';
  const pick=await chooseCards(`Mulligan: escolha as cartas que quer trocar (${G.first===me?'você começa':'o adversário começa'})`,G.p[me].hand,G.p[me].hand.length,{min:0,ok:'Trocar e continuar',cancel:false});
  mulligan(me,pick.map(u=>u.uid));G.mull[me]=true;if(G.mull[0]&&G.mull[1]){G.phase='play';startTurn(G.first)}commit();return}
 if(modalKey==='wait'&&!(G.phase==='mull'))closeModal();
 if(G.discQ&&G.discQ.length&&G.discQ[0].p===me&&!modalKey&&!G.regenAsk){const q=G.discQ.shift();const P=G.p[me];const n=Math.min(q.n,P.hand.length);
  if(n){const d=await chooseCards(`${q.src}: ${q.bottom?'coloque':'descarte'} ${n} carta(s)${q.bottom?' no fundo do deck':''}`,P.hand,n,{cancel:false});
   if(q.bottom){for(const x of d){P.hand=P.hand.filter(y=>y!==x);P.deck.unshift(x.name)}log(`${q.src}: ${P.name} coloca ${d.length} carta(s) no fundo do deck.`)}else{discardCards(me,d);log(`${q.src}: ${P.name} descarta ${d.map(x=>x.name).join(', ')}.`)}}
  if(q.after&&q.after.draw)drawN(me,q.after.draw);commit();return}
 if(G.oppPickQ&&G.oppPickQ.length&&G.oppPickQ[0].p===me&&!modalKey&&!G.regenAsk){const q=G.oppPickQ.shift();const op=1-me;
  if(G.p[op].hand.length){const d=await chooseCards(`${q.src}: escolha 1 carta da mão de ${G.p[op].name} para ${q.bottom?'ir para o fundo do deck dele':'ele descartar'}`,G.p[op].hand,1,{cancel:false});if(d&&d.length){if(q.bottom){const P=G.p[op];P.hand.splice(P.hand.indexOf(d[0]),1);P.deck.unshift(d[0].name);log(`${q.src}: ${G.p[me].name} olha a mão de ${G.p[op].name} e manda ${d[0].name} para o fundo do deck.`)}else{discardCards(op,d);log(`${q.src}: ${G.p[me].name} olha a mão de ${G.p[op].name} e o faz descartar ${d[0].name}.`)}}}
  commit();return}
 if(G.peekQ&&G.peekQ.length&&G.peekQ[0].p===me&&!modalKey&&!G.regenAsk&&!G.madAsk){const q=G.peekQ[0];const own=q.deck==='own';const O=G.p[own?me:1-me];const acts=q.acts||['grave','top'];const k=Math.min(q.n,O.deck.length);G.peekQ.shift();if(!k){commit();return}
  if(acts.length===0||acts[0]==='bottom'){const top=O.deck[O.deck.length-1];const fk=Object.assign(mk(top,own?me:1-me),{loc:'hand'});
   const ch=await new Promise(res=>{const m=modal(`<h3>${esc(q.src)}</h3><p class="small muted">Carta do topo do ${own?'seu deck':'deck do adversário'}.</p><div class="pick">${cardHTML(fk,null,{})}</div><div class="row">${acts[0]==='bottom'?'<button class="pri" data-pb>Colocar no fundo</button><button data-pk>Deixar no topo</button>':'<button class="pri" data-pk>Ok</button>'}</div>`,'peek');m.onclick=e=>{if(e.target.closest('[data-pb]')){closeModal();res('b')}else if(e.target.closest('[data-pk]')){closeModal();res('k')}}});
   if(ch==='b'){O.deck.pop();O.deck.unshift(top);log(`${q.src}: ${G.p[me].name} coloca a carta do topo no fundo do deck.`)}else log(`${q.src}: ${G.p[me].name} olha o topo do ${own?'próprio deck':'deck do adversário'}.`);commit();return}
  const names=O.deck.slice(-k).reverse();const fakes=names.map(n=>Object.assign(mk(n,1-me),{loc:'hand'}));
  const pick=await new Promise(res=>{const m=modal(`<h3>${esc(q.src)}</h3><p class="small muted">Topo do deck do adversário (a primeira é a de cima). ${k>1?'Escolha uma para o cemitério dele, ou qual fica por cima.':'Você pode colocá-la no cemitério dele.'}</p><div class="pick">${fakes.map((u,i)=>`<div class="pkc">${cardHTML(u,null,{})}<div class="row"><button class="pri" data-pg="${i}">Pôr no cemitério</button>${k>1?`<button data-pt="${i}">Deixar por cima</button>`:''}</div></div>`).join('')}</div><div class="row"><button data-pk>${k>1?'Devolver na mesma ordem':'Deixar no topo'}</button></div>`,'peek');
   m.onclick=e=>{const g=e.target.closest('[data-pg]'),t=e.target.closest('[data-pt]'),kk=e.target.closest('[data-pk]');if(g){closeModal();res({g:+g.dataset.pg})}else if(t){closeModal();res({t:+t.dataset.pt})}else if(kk){closeModal();res({})}}});
  O.deck.splice(O.deck.length-k,k);let order=names.slice();
  if(pick.g!=null){const gone=order.splice(pick.g,1)[0];O.grave.push(gone);log(`${q.src}: ${gone} vai para o cemitério de ${O.name}.`)}
  else if(pick.t!=null){const top=order.splice(pick.t,1)[0];order.unshift(top);log(`${q.src}: ${G.p[me].name} olha o topo do deck de ${O.name} e reordena.`)}
  else log(`${q.src}: ${G.p[me].name} olha o topo do deck de ${O.name}.`);
  O.deck.push(...order.reverse());commit();return}
 if(G.madAsk&&G.madAsk.p===me&&!modalKey&&!G.regenAsk){const P=G.p[me];let n=P.madness||0;G.madAsk=null;P.madness=0;let disc=0,dmg=0;
  for(let i=0;i<n;i++){if(!P.hand.length){dmg++;continue}const ch=await new Promise(res=>{const m=modal(`<h3>Loucura (${i+1} de ${n})</h3><p>Para cada marcador de Loucura: descarte 1 carta ou sofra 1 de dano.</p><div class="row"><button class="pri" data-md>Descartar 1 carta</button><button data-mg>Sofrer 1 de dano</button></div>`,'choose');m.onclick=e=>{if(e.target.closest('[data-md]')){closeModal();res('d')}if(e.target.closest('[data-mg]')){closeModal();res('g')}}});
   if(ch==='d'){const d=await chooseCards('Loucura: descarte 1 carta',P.hand,1,{cancel:false});discardCards(me,d);disc++}else dmg++}
  if(dmg)hurtPlayer(me,dmg,null);log(`Loucura: ${P.name} descarta ${disc} e sofre ${dmg} de dano.`);commit();return}
 if(G.whQ&&G.whQ.length&&G.whQ[0].by===me&&!modalKey&&!G.regenAsk&&!G.madAsk){const q=G.whQ.shift();const u=findU(q.uid);if(!u||!alive(u)||(u.whisper||0)<3){commit();return}
  const mc=whisperMoveCells(u);if(mc.length){const c=await pickCell(`Sussurro: mover ${u.name} 1 casa antes de atacar?`,mc,'Não mover');if(c)whisperMove(u,c)}
  const ts=whisperTargets(u);if(!ts.length){log(`Sussurro: ${u.name} não tem alvo ao alcance; os marcadores ficam.`);commit();return}
  const cards=ts.filter(x=>x.player===undefined);const t=await pickTarget(`Sussurro: ${u.name} ataca qual carta do próprio dono (ao alcance)?`,cards,ts.some(x=>x.player!==undefined));
  if(t==='player')doWhisper(u,{player:u.owner});else if(t)doWhisper(u,t);else log(`Sussurro: ${u.name} não ataca agora; os marcadores ficam.`);commit();return}
 if(G.regenAsk&&G.regenAsk.length){const u=findU(G.regenAsk[0]);if(!u||!alive(u)){G.regenAsk=G.regenAsk.slice(1);if(!G.regenAsk.length)G.regenAsk=null;commit();return}
  if(u.owner===me){if(modalKey==='regen')return;const m=modal(`<h3>Regenerar</h3><div class="pick">${cardHTML(u,null)}</div><p><b>${esc(u.name)}</b> seria destruída. Pagar ${u.kw.regen}R para ela ficar com 1 de Defesa? (você tem ${energyAvail(me)} de energia)</p><div class="row"><button class="pri" data-ry>Pagar ${u.kw.regen}R e regenerar</button><button data-rn>Deixar ser destruída</button></div>`,'regen');
   m.onclick=e=>{if(e.target.closest('[data-ry]')){closeModal();doRegen(u,true);commit()}if(e.target.closest('[data-rn]')){closeModal();doRegen(u,false);commit()}}}return}
 if(modalKey==='regen')closeModal();
 if(G.pending&&G.pending.by===me){const inv=findU(G.pending.inv);const ds=G.p[me].base.filter(b=>inv&&canDefend(b,inv));
  if(!inv||!alive(inv)||!ds.length||G.over){endDefense(inv);closeModal();commit();return}
  if(modalKey==='def')return;
  const m=modal(`<h3>Defesa da base</h3><p><b>${esc(hiddenFor(inv)?'Uma unidade oculta':inv.name)}</b> invadiu a sua retaguarda. Até 2 unidades da base podem atacá-la, uma de cada vez; cada uma gasta 1 ação (você tem ${G.p[me].actions}), fica virada e não ataca no seu próximo turno. Já atacaram: ${inv.defBy||0}/2.</p>
   <div class="pick">${ds.map(b=>`<div class="pk" data-def="${b.uid}">${cardHTML(b,null)}</div>`).join('')}</div><div class="row"><button class="pri" data-nodef>Pronto (parar de defender)</button></div>`,'def');
  m.onclick=e=>{const d=e.target.closest('[data-def]');if(d){closeModal();doDefend(findU(+d.dataset.def),inv);commit();return}if(e.target.closest('[data-nodef]')){log(`${G.p[me].name} encerra a Defesa da base.`);endDefense(inv);closeModal();commit()}};return}
 if(G.sabAsk&&G.sabAsk.by===me&&!modalKey){const A=G.sabAsk;const u=findU(A.uid);G.sabAsk=null;if(!u||!alive(u)){commit();return}const t=await pickTarget(`${u.name} (Sabotador): qual construção recebe ${atk(u)} de dano?`,sabTargets(u),false);if(t)doSabotage(u,t);else log(`${u.name} não sabota.`);commit();return}
 if(modalKey==='def'&&!(G.pending&&G.pending.by===me))closeModal();
 if(G.resp&&G.resp.by===me&&!G.manualDue&&!G.regenAsk){if(B.autoPass||!respOptions(me,G.resp.ev)){log(`${G.p[me].name} passa.`);resolveResp(false);return}if(B.respHide===G.resp.seq)return;if(modalKey!=='resp')respModal();return}
 if(modalKey==='resp'&&!(G.resp&&G.resp.by===me))closeModal();
 if(G.manualDue&&G.manualDue.by===me&&!modalKey){const d=G.manualDue;G.manualDue=null;const u=mk(d.name,me);u.loc='grave';commit();if(await manualAuto(u,d.xr))commit();return}
 if(G.startAsk&&G.startAsk.p===me&&myTurn()&&!modalKey){const A=G.startAsk;G.startAsk=null;const P=G.p[me];
  if(A.kind==='uhgow'&&P.deck.length){const top=P.deck[P.deck.length-1];const ch=await new Promise(res=>{const m=modal(`<h3>Uhgow Wey: topo do deck</h3><div class="pick">${cardHTML(Object.assign(mk(top,me),{loc:'hand'}),null)}</div><div class="row"><button class="pri" data-k>Deixar no topo</button><button data-b>Mandar para o fundo</button></div>`,'choose');m.onclick=e=>{if(e.target.closest('[data-k]')){closeModal();res(0)}if(e.target.closest('[data-b]')){closeModal();res(1)}}});
   if(ch){P.deck.unshift(P.deck.pop());log('Uhgow Wey manda a carta do topo para o fundo do deck.')}else log('Uhgow Wey olha o topo do deck.');for(let i=0;i<(A.draw||0);i++)draw(P);commit();return}
  }
 }

/* ---------- busca no deck ---------- */
const SQ=[];
window.__calShow=(p,title,names)=>{if(!G||p!==ME())return;setTimeout(()=>{const m=modal(`<h3>${esc(title)}</h3><div class="pick">${names.map(n=>cardHTML(Object.assign(mk(n,p),{loc:'hand'}),null)).join('')}</div><div class="row"><button class="pri" data-ok>Ok</button></div>`,'choose');m.onclick=e=>{if(e.target.closest('[data-ok]'))closeModal()}},50)};
window.__calTop=(p,names,src)=>{if(!G||p!==ME())return;setTimeout(()=>{const m=modal(`<h3>${esc(src||'Mercado Negro')}: escolha 1 carta para a mão</h3><p class="small muted">As outras vão para o fundo do deck.</p><div class="pick">${names.map((n,i)=>`<div data-tk="${i}">${cardHTML(Object.assign(mk(n,p),{loc:'hand'}),null)}</div>`).join('')}</div>`,'choose');
 m.onclick=e=>{const b=e.target.closest('[data-tk]');if(!b)return;const i=+b.dataset.tk;const P=G.p[p];P.deck.splice(P.deck.length-names.length);const keep=names[i];const rest=names.filter((_,j)=>j!==i);const x=mk(keep,p);x.loc='hand';P.hand.push(x);P.deck.unshift(...rest);log(`${P.name} fica com 1 das 3 cartas do Mercado Negro.`);closeModal();commit()}},50)};
const PQ=[];
window.__calPlace=(p,x,cells,src)=>{if(!G||p!==ME()){placeOnBoard(x,cells[0].r,cells[0].c);x.fresh=true;return}PQ.push({p,x,cells,src});setTimeout(runPlaceQ,0)};
function runPlaceQ(){const q=PQ.shift();if(!q)return;const me=ME();const dir=c=>{const dr=c.r-q.src.r,dc=c.c-q.src.col;const fwd=(me===0?-1:1);return dc===-1?'à esquerda':dc===1?'à direita':dr===fwd?'à frente':'atrás'};
 const m=modal(`<h3>${esc(q.src.name)}: onde criar o Campo de Energia?</h3><p class="small muted">Casas vazias ao lado da Barreira.</p><div class="row">${q.cells.map((c,i)=>`<button class="pri" data-pc="${i}">${dir(c)}</button>`).join('')}</div>`,'choose');
 m.onclick=e=>{const b=e.target.closest('[data-pc]');if(!b)return;const c=q.cells[+b.dataset.pc];closeModal();placeOnBoard(q.x,c.r,c.c);q.x.fresh=true;log(`${G.p[q.p].name} cria um Campo de Energia 0/2 ${dir(c)} da Barreira.`);commit();setTimeout(runPlaceQ,0)}}
window.__calSearch=(p,f,label,n)=>{if(!G||p!==ME())return;SQ.push({p,f,label,n});setTimeout(runSearchQ,0)};
let SQrun=false;
async function runSearchQ(){if(SQrun)return;SQrun=true;try{while(SQ.length){const q=SQ.shift();const P=G.p[q.p];
 const names=[...new Set(P.deck.filter(nm=>CARDS[nm]&&q.f(CARDS[nm])))].sort((a,b)=>a.localeCompare(b,'pt'));
 if(!names.length){shuffle(P.deck);log(`${P.name} procura ${q.label} no deck e não encontra.`);commit();continue}
 const d=await chooseCards(`Procurar no deck: ${q.label}`,names,Math.min(q.n,names.length),{min:1,names:true,cancel:false,ok:'Revelar e pôr na mão'});
 for(const nm of d||[]){const i=P.deck.lastIndexOf(nm);if(i<0)continue;P.deck.splice(i,1);const x=mk(nm,q.p);x.loc='hand';P.hand.push(x)}
 shuffle(P.deck);log(`${P.name} procura no deck e revela: ${(d||[]).join(', ')}.`);commit()}}finally{SQrun=false}}
const NATS=['Humanos','Mutantes','Mamíferos','Répteis','Insetos','Aves','Aracnídeos','Anfíbios','Peixes','Moluscos','Crustáceos'];
const TYPES={unidade:'Unidade',unidades:'Unidade','construção':'Construção',recurso:'Recurso','modificação':'Modificação',armadilha:'Armadilha','reação':'Reação','tática':'Tática',doutrina:'Doutrina'};
function searchFromText(u){const h=u.c.h||'';const m=h.match(/procure no (?:seu )?deck (até (\d) )?([^.:]*?)(?:,|\.| e anexe)/i);if(!m)return null;
 const ph=m[3].toLowerCase();const n=m[2]?+m[2]:1;let t=null,nat=null,cl=null,cat=null;
 for(const w of ph.split(/\s+/)){if(TYPES[w])t=TYPES[w];const N=NATS.find(x=>x.toLowerCase()===w);if(N)nat=N}
 const CLS=new Set(Object.values(CARDS).map(c=>c.cl).filter(Boolean));for(const w of m[3].split(/\s+/)){if(CLS.has(w)&&!NATS.includes(w))cl=w}
 if(/muta[çc][ãa]o/.test(ph)&&t==='Modificação')cat=/muta/i;
 const f=c=>(!t||c.t===t)&&(!nat||c.nat===nat)&&(!cl||c.cl===cl)&&(!cat||cat.test(c.cat||''));return{f,label:m[3].replace(/^(uma|um|outra) /,''),n}}
/* ---------- pagar até XR a mais ---------- */
function extraMax(u){const m=(u.c.h||'').match(/pagar até (\d)R a mais/i);return m?+m[1]:0}
function askExtra(u,baseR){const mx=Math.min(extraMax(u),energyAvail(ME())-baseR);if(mx<=0)return Promise.resolve(0);
 return new Promise(res=>{const m=modal(`<h3>${esc(u.name)}: pagar R a mais?</h3><p class="txt">${CalShared.kwHtml(u.c.h)}</p><div class="row">${Array.from({length:mx+1},(_,i)=>`<button class="${i?'pri':''}" data-xr="${i}">${i?'+'+i+'R':'Nada a mais'}</button>`).join('')}</div>`,'choose');
  m.onclick=e=>{const b=e.target.closest('[data-xr]');if(b){closeModal();res(+b.dataset.xr)}}})}
function extraPer(h){const m=h.match(/([+-−]?\d)(?:\/([+-−]?\d))? (?:de dano )?(?:a mais )?(?:em cada alvo )?para cada R/i);return m}

/* ---------- efeitos automáticos por nome (Táticas e Reações sem FX) ---------- */
function askOpt(title,opts){return new Promise(res=>{const m=modal(`<h3>${esc(title)}</h3><div class="row wrap">${opts.map((o,i)=>`<button class="pri" data-ch="${i}">${esc(o)}</button>`).join('')}</div>`,'choose');m.onclick=e=>{const b=e.target.closest('[data-ch]');if(b){closeModal();res(opts[+b.dataset.ch])}}})}
const COLN=['Coluna 1','Coluna 2','Coluna 3','Coluna 4','Coluna 5'];
async function askCol(title){const c=await askOpt(title,COLN);return COLN.indexOf(c)}
const allU=()=>[...units(0),...units(1)].filter(x=>alive(x)&&!x.trap);
const tgt=(me,xs)=>xs.filter(x=>canBeTargetedBy(x,me)&&!hiddenFor(x));
const RX={
 'Injeção de Adrenalina':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade sua ganha Iniciativa?`,units(me).filter(alive),false);if(!t)return false;t.tKw.inic=true;log(`${u.name}: ${t.name} ganha Iniciativa.`);return true},
 'Granada de Luz':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade não pode atacar neste turno?`,tgt(me,allU()),false);if(!t)return false;t.noAttackUntil=G.turnNo;if(G.turn===t.owner)t.attacked=true;log(`${u.name}: ${t.name} não pode atacar neste turno.`);return true},
 'Aumentar Tamanho':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade ganha Atropelar?`,tgt(me,allU()),false);if(!t)return false;t.tKw.atropelar=true;log(`${u.name}: ${t.name} ganha Atropelar até o fim do turno.`);return true},
 'Pele Cromática':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade Moluscos sua?`,tgt(me,units(me).filter(x=>alive(x)&&x.c.nat==='Moluscos')),false);if(!t)return false;(t.kwT=t.kwT||[]).push({k:'camuflagem',exp:G.turnNo+1});t.buffs.push({d:2,exp:G.turnNo+1});log(`${u.name}: ${t.name} ganha Camuflagem e +0/+2 até o fim da rodada.`);return true},
 'Mitose Acelerada':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade Mutantes se cura?`,tgt(me,allU().filter(x=>x.c.nat==='Mutantes'&&x.dmg>0)),false);if(!t)return false;healUnit(t,t.dmg);log(`${u.name}: ${t.name} remove todo o dano.`);return true},
 'Explosão Radioativa':async(u,me)=>{const xs=units(me).filter(x=>x.c.nat==='Mutantes');for(const x of xs)x.tA+=2;log(`${u.name}: ${xs.length} unidade(s) Mutantes ganham +2/+0.`);return true},
 'Corroer':async(u,me)=>{const xs=tgt(me,allU().filter(x=>x.mods.length));if(!xs.length){log(`${u.name}: nenhuma Modificação em jogo.`);return true}const t=await pickTarget(`${u.name}: em qual unidade está a Modificação?`,xs,false);if(!t)return false;let i=t.mods.length-1;if(t.mods.length>1){const nm=await askOpt(`${u.name}: qual Modificação destruir?`,t.mods.map(m=>m.name));i=t.mods.findIndex(m=>m.name===nm)}const m=t.mods.splice(i,1)[0];G.p[t.owner].grave.push(m.name);log(`${u.name}: ${m.name} é destruída.`);checkDeaths();return true},
 'Seca Súbita':async(u,me)=>{const xs=allU().filter(x=>x.c.nat!=='Répteis');for(const x of xs)x.tA-=2;log(`${u.name}: unidades que não são Répteis recebem -2/-0.`);return true},
 'Bomba de Guano':async(u,me,op)=>{for(const x of units(op))x.tD-=2;log(`${u.name}: unidades do adversário recebem -0/-2.`);checkDeaths();return true},
 'Chuva de Veneno':async(u,me,op)=>{const ss=units(me).filter(x=>x.c.cl==='Serpentus'&&!x.isLeader);if(!ss.length){log(`${u.name}: é preciso sacrificar 1 unidade Serpentus.`);return true}const s0=ss.length>1?await pickTarget(`${u.name}: qual Serpentus sacrificar?`,ss,false):ss[0];if(!s0)return false;destroy(s0,null);checkDeaths();const rw=await askOpt(`${u.name}: qual fileira do adversário?`,['Vanguarda dele','Retaguarda dele']);const r=rw==='Vanguarda dele'?vanRow(op):rearRow(op);for(const x of boardCards(op).filter(x=>x.r===r&&isUnit(x)))dealDamage(null,x,2);log(`${u.name}: 2 de dano em cada unidade inimiga da ${rw.toLowerCase()}.`);checkDeaths();return true},
 'Bebida Envenenada':async(u,me,op)=>{const t=await pickTarget(`${u.name}: qual unidade na base?`,tgt(me,G.p[op].base.concat(G.p[me].base).filter(x=>isUnit(x)&&!x.isLeader&&!/her[óo]i/i.test(x.c.cat||''))),false);if(!t)return false;destroy(t,null);log(`${u.name}: ${t.name} é destruída.`);checkDeaths();return true},
 'Devorar Alma':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade destruir (não Herói)?`,tgt(me,allU().filter(x=>!x.isLeader&&!/her[óo]i/i.test(x.c.cat||''))),false);if(!t)return false;destroy(t,null);log(`${u.name}: ${t.name} é destruída.`);checkDeaths();return true},
 'Sufocar':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade (custo até 1, não Anfíbios)?`,tgt(me,allU().filter(x=>!x.isLeader&&x.c.nat!=='Anfíbios'&&totalCost(x.c)<=1)),false);if(!t)return false;destroy(t,null);log(`${u.name}: ${t.name} é destruída.`);checkDeaths();return true},
 'Passagem do Tempo':async(u,me,op)=>{const ds=[...G.p[op].docs.map(d=>({d,p:op})),...G.p[me].docs.map(d=>({d,p:me}))];if(!ds.length){log(`${u.name}: nenhuma Doutrina em jogo.`);return true}const lb=ds.map(o=>`${o.d.name} (${G.p[o.p].name})`);const c=ds.length===1?lb[0]:await askOpt(`${u.name}: qual Doutrina remover do jogo?`,lb);const o=ds[lb.indexOf(c)];const P=G.p[o.p];P.docs.splice(P.docs.indexOf(o.d),1);P.exiled=(P.exiled||[]).concat([o.d.name]);log(`${u.name}: ${o.d.name} sai do jogo.`);return true},
 'Maldição da Pele Seca':async(u,me,op)=>{const t=await pickTarget(`${u.name}: qual unidade inimiga perde as palavras-chave?`,tgt(me,units(op).filter(alive)),false);if(!t)return false;if(!t.kwSave){t.kwSave=t.kw;t.kw=kwOf(Object.assign({},t.c,{h:''}))}log(`${u.name}: ${t.name} perde todas as palavras-chave até o fim do turno.`);checkDeaths();return true},
 'Massa de Ovos':async(u,me)=>{spawnSpiders(me,3);return true},
 'Exaurir':async(u,me,op)=>{G.p[op].noEnT=G.turnNo;G.p[op].pool=0;log(`${u.name}: ${G.p[op].name} não pode gerar energia neste turno.`);return true},
 'Infectar Feridas':async(u,me)=>{const xs=allU().filter(x=>!x.isLeader&&x.hurtT===G.turnNo);for(const x of xs)destroy(x,null);log(`${u.name}: ${xs.length} unidade(s) ferida(s) neste turno são destruídas.`);checkDeaths();return true},
 'Bolha da Imortalidade':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade não recebe dano neste turno?`,tgt(me,allU()),false);if(!t)return false;t.prevent=(t.prevent||0)+99;log(`${u.name}: ${t.name} não recebe dano neste turno.`);return true},
 'Clones de Água':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade sua copiar?`,units(me).filter(x=>alive(x)&&!x.isLeader),false);if(!t)return false;const c=t.c;spawnTokens(me,1,()=>token('Cópia de '+t.name,me,c.a||0,c.d||1,{nat:c.nat,cl:c.cl,cat:'Ficha',h:c.h||''}),'Cópia');return true},
 'Tinta Nebulosa':async(u,me)=>{const xs=units(me).filter(x=>x.c.nat==='Moluscos');for(const x of xs)(x.kwT=x.kwT||[]).push({k:'tinta',v:1,exp:G.turnNo+1});log(`${u.name}: ${xs.length} unidade(s) Moluscos ganham Tinta até o fim da rodada.`);return true},
 'Surto de Vida':async(u,me)=>{healPlayer(me,3);let n=0;for(const x of units(me))if(x.c.nat==='Mamíferos'&&x.dmg>0){healUnit(x,2);n++}log(`${u.name}: ganha 3 de vida e cura 2 de ${n} unidade(s) Mamíferos.`);return true},
 'Água Curativa':async(u,me)=>{const xs=units(me).filter(x=>x.dmg>0);let t=null;if(xs.length){t=await pickTarget(`${u.name}: qual unidade sua remove todo o dano?`,xs,false);if(t)healUnit(t,t.dmg)}const ag=inPlay(me).some(x=>x.kw&&x.kw.agua)||G.p[me].energy.some(e=>{const c=CARDS[e.name];return c&&/(^|,\s*)Água\b/.test(c.cat||'')});if(ag)healPlayer(me,3);log(`${u.name}: ${t?t.name+' remove todo o dano':'nenhuma unidade curada'}${ag?' e ganha 3 de vida (carta Água)':''}.`);return true},
 'Bombardeio Orbital':async(u,me)=>{const c=await askCol(`${u.name}: qual coluna?`);for(const x of boardCards().filter(x=>x.col===c&&isUnit(x)))dealDamage(null,x,3);log(`${u.name}: 3 de dano em cada unidade da coluna ${c+1}.`);checkDeaths();return true},
 'Assimilar':async(u,me)=>{const ms=units(me).filter(x=>x.c.nat==='Mutantes'&&!x.isLeader);if(ms.length<2){log(`${u.name}: precisa de 2 unidades Mutantes.`);return true}const s0=await pickTarget(`${u.name}: qual Mutantes sacrificar?`,ms,false);if(!s0)return false;const t=await pickTarget(`${u.name}: qual Mutantes recebe 2 marcadores +1/+1?`,ms.filter(x=>x!==s0),false);if(!t)return false;destroy(s0,null);t.cnt+=2;log(`${u.name}: ${t.name} ganha 2 marcadores +1/+1.`);checkDeaths();return true},
 'Matilha de Caça':async(u,me)=>{const xs=units(me).filter(x=>x.loc==='board'&&x.c.nat==='Mamíferos'&&orthAdjUnits(x,me).some(y=>y.c.nat==='Mamíferos'));for(const x of xs)x.tA+=2;log(`${u.name}: ${xs.length} unidade(s) Mamíferos ganham +2/+0.`);return true},
 'Cardume em Frenesi':async(u,me)=>{const xs=units(me).filter(x=>hasSangue(x));for(const x of xs){x.tA+=1;x.tKw.atropelar=true}log(`${u.name}: ${xs.length} unidade(s) com Sangue na Água ganham +1/+0 e Atropelar.`);return true},
 'Formação Testudo':async(u,me)=>{const xs=units(me).filter(x=>x.c.nat==='Crustáceos');for(const x of xs)(x.kwT=x.kwT||[]).push({k:'escudo',v:1,exp:G.turnNo+1});log(`${u.name}: ${xs.length} unidade(s) Crustáceos ganham Escudo 1 até o fim da rodada.`);return true},
 'Banho de Sol':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade Répteis sua?`,units(me).filter(x=>x.c.nat==='Répteis'),false);if(!t)return false;healUnit(t,t.dmg);t.sunT=Math.max(t.sunT||0,G.turnNo+2);log(`${u.name}: ${t.name} se cura e fica Aquecida até o fim do seu próximo turno${t.kw.ecto?'':' (ela não tem Ectotermia)'}.`);return true},
 'Devorar Recursos':async(u,me,op)=>{const es=G.p[op].energy.filter(e=>e.name!=='Recurso Básico');if(!es.length){log(`${u.name}: o adversário não tem Recurso (fora o Básico).`);return true}const lb=es.map((e,i)=>`${e.name} #${i+1}`);const c=es.length===1?lb[0]:await askOpt(`${u.name}: qual Recurso destruir?`,lb);const e=es[lb.indexOf(c)];G.p[op].energy.splice(G.p[op].energy.indexOf(e),1);G.p[op].grave.push(e.name);log(`${u.name}: ${e.name} é destruído.`);return true},
 'Banquete da Praga':async(u,me,op)=>{let n=0;for(let i=0;i<3;i++){const ls=units(me).filter(x=>/^Larva/.test(x.name));if(!ls.length)break;const l=await pickTarget(`${u.name}: destruir qual Larva? (${i+1}/3, Cancelar para parar)`,ls,false);if(!l)break;destroy(l,null);const t=await pickTarget(`${u.name}: 2 de dano em qual carta inimiga?`,tgt(me,[...boardCards(op),...G.p[op].base].filter(x=>!x.trap&&!x.hidden&&(isUnit(x)||x.c.t==='Construção'))),false);if(t)dealDamage(null,t,2);n++;checkDeaths()}log(`${u.name}: ${n} Larva(s) devoradas.`);return true},
 'Debandada':async(u,me)=>{const xs=inPlay(me).filter(x=>isUnit(x)&&!x.isLeader&&x.c.nat==='Aves'&&hasK(x,'voar'));for(const x of xs)bounce(x);log(`${u.name}: ${xs.length} unidade(s) Aves voltam para a mão.`);return true},
 'Furacão':async(u,me)=>{const xs=boardCards().filter(x=>isUnit(x));for(const x of xs){const d=dfn(x);if(x.isLeader){removeFrom(x);toBase(x.owner,x)}else if(d<=2){x.dmg=99;destroy(x,null)}else if(d<=5)bounce(x);else{removeFrom(x);if(!toBase(x.owner,x)){x.dmg=99;destroy(x,null)}}}log(`${u.name}: o campo de batalha é varrido.`);checkDeaths();return true},
 'Lamaçal':async(u,me,op)=>{const c=await askCol(`${u.name}: qual coluna?`);for(const x of boardCards(me).filter(x=>x.col===c&&isUnit(x)))x.immuneT=G.turnNo+1;for(const x of boardCards(op).filter(x=>x.col===c&&isUnit(x))){x.noMoveUntil=G.turnNo;x.tD-=1}log(`${u.name}: coluna ${c+1} vira lamaçal.`);checkDeaths();return true},
 'Invisibilidade':async(u,me)=>{const t=await pickTarget(`${u.name}: qual unidade fica invisível?`,units(me).filter(alive),false);if(!t)return false;t.invisT=G.turnNo+1;log(`${u.name}: ${t.name} fica invisível até o fim da rodada.`);return true},
 'Sono Profundo':async(u,me,op)=>{const c=await askCol(`${u.name}: qual coluna?`);const xs=boardCards(op).filter(x=>x.col===c&&isUnit(x));for(const x of xs){x.tapped=true;x.stayTapped=G.turnNo+1}log(`${u.name}: ${xs.length} unidade(s) adormecem na coluna ${c+1}.`);return true},
};
/* ---------- efeitos automáticos para jogadas com "efeito manual" ---------- */
function locTxt(x){const me=ME();if(!x||x.loc===undefined)return'';if(x.loc==='base')return x.owner===me?'na sua base':'na base dele';if(x.loc!=='board')return'';const rn=x.r===rearRow(me)?'sua retaguarda':x.r===vanRow(me)?'sua vanguarda':x.r===vanRow(1-me)?'vanguarda dele':'retaguarda dele';return`coluna ${x.col+1} · ${rn}`}
function evMarks(){const W=G&&G.resp;const ev=W&&W.ev;const o={};if(!ev)return o;if(ev.t&&ev.t.uid!==undefined)o[ev.t.uid]=ev.kind==='attack'?'⚔ SENDO ATACADA':'🎯 alvo';if(ev.a!==undefined)o[ev.a]='atacante';return o}
function pickTarget(title,list,player){return new Promise(res=>{const mk_=evMarks();list=list.slice().sort((a,b)=>(mk_[b.uid]?1:0)-(mk_[a.uid]?1:0));const m=modal(`<h3>${esc(title)}</h3><div class="pick">${list.map(x=>`<div class="pk ${mk_[x.uid]==='⚔ SENDO ATACADA'||mk_[x.uid]==='🎯 alvo'?'tgd':''}" data-tg="${x.uid}">${mk_[x.uid]?`<div class="pkb">${mk_[x.uid]}</div>`:''}${cardHTML(x,null)}<div class="pkl">${esc(locTxt(x))}</div></div>`).join('')||'<p class="muted">Nenhuma unidade válida.</p>'}</div><div class="row">${player?'<button class="pri" data-tgp>No adversário</button>':''}<button data-mcancel>Aplicar à mão (ferramentas)</button></div>`,'choose');
 m.onclick=e=>{const t=e.target.closest('[data-tg]');if(t){closeModal();res(findU(+t.dataset.tg))}if(e.target.closest('[data-tgp]')){closeModal();res('player')}if(e.target.closest('[data-mcancel]')){closeModal();res(null)}}})}
async function manualAuto(u,xr){xr=xr||0;const me=ME(),op=1-me;if(RX[u.name])return await RX[u.name](u,me,op,xr);let h=u.c.h||'';{const gm=h.match(/^(?:Preparar\.\s*)?Gatilho:\s*(.*?)\s*Efeito:\s*(.*)$/i);if(gm)h=gm[2].charAt(0).toUpperCase()+gm[2].slice(1)}
 if(tokensFromText(me,h,{cl:u.c.nat==='Insetos'&&u.c.cl?u.c.cl:'Formicus'}))return true;
 if(/^Devolva à sua mão uma unidade Aves sua com Voar/i.test(h)){const list=inPlay(me).filter(x=>isUnit(x)&&alive(x)&&!x.isLeader&&x.c.nat==='Aves'&&hasK(x,'voar'));let t=null;const A=G.resp;if(A&&A.ev&&A.ev.t&&A.ev.t.uid!==undefined){const tt=findU(A.ev.t.uid);if(tt&&list.includes(tt))t=tt}if(!t)t=await pickTarget(`${u.name}: qual unidade volta para a mão?`,list,false);if(!t)return false;bounce(t);if(A&&A.ev&&A.ev.t&&A.ev.t.uid===t.uid)A.cancel=true;return true}
 if(/^Coloque uma unidade Aves do seu cemitério/i.test(h)){const P=G.p[me];const av=[...new Set(P.grave.filter(n=>CARDS[n]&&CARDS[n].nat==='Aves'&&CARDS[n].t==='Unidade'))];if(!av.length){log(`${u.name}: não há unidade Aves no cemitério.`);return true}
  const d=await chooseCards(`${u.name}: qual unidade Aves volta?`,av,1,{names:true});if(!d||!d.length)return false;const x=mk(d[0],me);const cs=placementCells(me,x);if(canBaseTake(me,x))cs.push({base:true});if(!cs.length){log(`${u.name}: sem espaço.`);return true}
  const c=cs.length===1?cs[0]:await pickCell(`${u.name}: onde ${d[0]} entra?`,cs);if(!c)return false;P.grave.splice(P.grave.lastIndexOf(d[0]),1);x.fresh=true;x.inT=G.turnNo;if(c.base){x.loc='base';P.base.push(x)}else placeOnBoard(x,c.r,c.c);log(`${u.name}: ${d[0]} volta do cemitério.`);onEnter(me,x);checkDeaths();return true}
 if(/^O adversário descarta 1 carta aleatória/i.test(h)){queueDiscard(op,1,u.name,{random:true});return true}
 if(/^O adversário descarta 1 carta/i.test(h)){queueDiscard(op,1,u.name);return true}
 if(/^Troque de lugar 2 unidades suas no campo de batalha/i.test(h)){const list=inPlay(me).filter(x=>isUnit(x)&&alive(x)&&x.loc==='board');if(list.length<2){log(`${u.name}: é preciso ter 2 unidades no campo de batalha.`);return true}const a=await pickTarget(`${u.name}: primeira unidade`,list,false);if(!a)return false;const b=await pickTarget(`${u.name}: trocar ${a.name} com qual?`,list.filter(x=>x!==a),false);if(!b)return false;const ar=a.r,ac=a.col,br=b.r,bc=b.col;G.board[ar][ac]=null;G.board[br][bc]=null;placeOnBoard(a,br,bc);placeOnBoard(b,ar,ac);log(`${u.name}: ${a.name} e ${b.name} trocam de lugar.`);return true}
 if(/^Trégua numa unidade alvo/i.test(h)){const list=[...inPlay(me),...inPlay(op)].filter(x=>isUnit(x)&&alive(x)&&!hiddenFor(x)&&canBeTargetedBy(x,me));let t=null;const A=G.resp;if(A&&A.ev&&A.ev.t&&A.ev.t.uid!==undefined){const tt=findU(A.ev.t.uid);if(tt&&list.includes(tt))t=tt}if(!t)t=await pickTarget(`${u.name}: qual unidade entra em Trégua?`,list,false);if(!t)return false;t.truceT=G.turnNo;log(`${u.name}: ${t.name} não ataca nem pode ser atacada até o fim do turno.`);return true}
 {const pv=h.match(/^previna (\d+|todo o)(?: de)? dano/i);if(pv){const n=pv[1].toLowerCase()==='todo o'?99:+pv[1];const src=u.c.h||'';const cm=src.match(/unidade ((?:[A-ZÀ-Ú][a-zà-ú]+)(?: ou [A-ZÀ-Ú][a-zà-ú]+)?) sua/);const ks=cm?cm[1].toLowerCase().split(' ou '):null;
  const ok=x=>isUnit(x)&&alive(x)&&x.owner===me&&(!ks||ks.some(k=>(x.c.nat||'').toLowerCase()===k||(x.c.cl||'').toLowerCase()===k));
  let t=null;const A=G.resp;if(A&&A.ev.t&&A.ev.t.uid!==undefined){const tt=findU(A.ev.t.uid);if(tt&&ok(tt))t=tt}
  if(!t)t=await pickTarget(`${u.name}: qual unidade sua previne ${pv[1]==='todo o'?'todo o':n} de dano?`,inPlay(me).filter(ok),false);if(!t)return false;
  t.prevent=(t.prevent||0)+n;log(`${u.name}: ${t.name} previne ${pv[1].toLowerCase()==='todo o'?'todo o':n} de dano neste turno.`);
  if(/-1\/-0 permanentemente/i.test(h))t.buffs.push({a:-1,exp:1e9});if(/não pode atacar neste turno/i.test(h)&&G.turn===t.owner)t.attacked=true;return true}}const nm=G.p[me].name;const pdm=(h.match(/\+(\d) de dano (?:em cada alvo |no primeiro alvo )?para cada R/i)||[])[1];const bonus=pdm?(+pdm)*xr:0;
 const sr=/procure[^.]*e anexe/i.test(h)?null:searchFromText(u);if(sr&&!/Sacrifique|Remova do jogo/i.test(h.split(/procure/i)[0])){window.__calSearch(me,sr.f,sr.label,sr.n);return true}
 let m=h.match(/^Cause (\d+) de dano numa unidade alvo(?: ou (?:(\d+) de dano )?no adversário)?/i);
 if(m){const n=+m[1]+bonus,np=(m[2]?+m[2]:+m[1])+bonus;const pl=/no adversário/i.test(m[0]);const all=[...inPlay(me),...inPlay(op)].filter(x=>isUnit(x)&&!hiddenFor(x)&&canBeTargetedBy(x,me));
  const t=await pickTarget(`${u.name}: escolha o alvo (${n} de dano)`,all,pl);if(!t)return false;
  if(t==='player'){hurtPlayer(op,np,u);return true}
  if(/Se ela for Mutantes, coloque nela 1 marcador/i.test(h)&&t.c.nat==='Mutantes'){t.cnt++;log(`${t.name} ganha 1 marcador +1/+1.`);return true}
  if(!/e (\d+) de dano numa unidade adjacente a ela|já tinha dano/i.test(h)&&t.owner!==me&&!(/Se ela for Mutantes/i.test(h))){const ev={kind:'dmg',by:me,name:u.name,t:{uid:t.uid},n,tname:t.name};if(pushResp(op,ev,{dmg:{t:t.uid,n,name:u.name,noMove:/não pode se mover até o fim do próximo turno do dono/i.test(h)}})){log(`${u.name} mira ${t.name} (${n} de dano). ${G.p[op].name} pode responder.`);return true}}
  const had=t.dmg>0;const d=dealDamage(null,t,n);log(`${u.name}: ${d} de dano em ${t.name}.`);if(/não pode se mover até o fim do próximo turno do dono/i.test(h)&&alive(t)){t.noMoveUntil=G.turn===t.owner?G.turnNo+2:G.turnNo+1;log(`${t.name} não pode se mover no próximo turno do dono.`)}const m2=h.match(/e (\d+) de dano numa unidade adjacente a ela/i);if(m2&&t.loc==='board'){const adj=ORTH.map(([dr,dc])=>cell(t.r+dr,t.col+dc)).filter(x=>x&&isUnit(x)&&alive(x)&&!hiddenFor(x));const t2=await pickTarget(`${u.name}: segunda unidade, adjacente (${+m2[1]+(/no primeiro alvo/i.test(h)?0:bonus)} de dano)`,adj,false);if(t2){const d2=dealDamage(null,t2,+m2[1]+(/no primeiro alvo/i.test(h)?0:bonus));log(`${u.name}: ${d2} de dano em ${t2.name}.`)}}if(had&&/já tinha dano, destrua-a/i.test(h)&&alive(t)){destroy(t,null)}checkDeaths();return true}
 m=h.match(/^Cause (\d+) de dano no adversário/i);if(m){hurtPlayer(op,+m[1]+bonus,u);return true}
 m=h.match(/^(?:A|Uma) unidade ?(inimiga|\S+)? alvo (ganha|recebe) ([+-−]\d)\/([+-−]\d) até o fim (do turno|da rodada)/i);
 if(m){const num=x=>+x.replace('−','-');let A=num(m[3]),Dd=num(m[4]);const ex=h.match(/([+-−]\d)\/([+-−]\d) a mais para cada R/i);if(ex&&xr){A+=num(ex[1])*xr;Dd+=num(ex[2])*xr}
  const q=m[1]&&m[1].toLowerCase();const list=[...inPlay(me),...inPlay(op)].filter(x=>isUnit(x)&&alive(x)&&!hiddenFor(x)&&canBeTargetedBy(x,me)&&(!q||(q==='inimiga'?x.owner===op:x.c.nat===m[1]||x.c.cl===m[1])));
  const t=await pickTarget(`${u.name}: escolha o alvo (${A>=0?'+':''}${A}/${Dd>=0?'+':''}${Dd})`,list,false);if(!t)return false;
  if(m[5]==='do turno'){t.tA+=A;t.tD+=Dd}else t.buffs.push({a:A,d:Dd,exp:G.turnNo+1});log(`${u.name}: ${t.name} ${A>=0?'+':''}${A}/${Dd>=0?'+':''}${Dd} até o fim ${m[5]}.`);checkDeaths();return true}
 if(/^Compre 2 cartas: coloque 1 na sua mão e a outra no topo ou no fundo do seu deck/i.test(h)){const P=G.p[me];const a=draw(P),b=draw(P);const two=[a,b].filter(Boolean);if(two.length<2){log(`${u.name}: compra ${two.length}.`);return true}
  const keep=(await chooseCards(`${u.name}: escolha a carta que fica na mão`,two,1,{cancel:false}))[0];const other=two.find(x=>x!==keep);P.hand.splice(P.hand.indexOf(other),1);
  const top=await new Promise(res=>{const mm=modal(`<h3>${esc(u.name)}: onde vai a outra carta?</h3><div class="pick">${cardHTML(other,null)}</div><div class="row"><button class="pri" data-t>Topo do deck</button><button class="pri" data-f>Fundo do deck</button></div>`,'choose');mm.onclick=e=>{if(e.target.closest('[data-t]')){closeModal();res(true)}if(e.target.closest('[data-f]')){closeModal();res(false)}}});
  if(top)P.deck.push(other.name);else P.deck.unshift(other.name);log(`${u.name}: ${P.name} fica com 1 carta e põe a outra no ${top?'topo':'fundo'} do deck.`);return true}
 m=h.match(/^Cause (\d+) de dano em cada unidade inimiga numa fileira/i);if(m){const rows=[vanRow(op),rearRow(op)];const r=await new Promise(res=>{const mm=modal(`<h3>${esc(u.name)}: qual fileira inimiga?</h3><div class="row"><button class="pri" data-fr="${rows[0]}">Vanguarda dele</button><button class="pri" data-fr="${rows[1]}">Retaguarda dele</button><button data-mcancel>Aplicar à mão</button></div>`,'choose');mm.onclick=e=>{const b=e.target.closest('[data-fr]');if(b){closeModal();res(+b.dataset.fr)}if(e.target.closest('[data-mcancel]')){closeModal();res(null)}}});if(r===null)return false;
  const xs=boardCards(op).filter(x=>isUnit(x)&&x.r===r);for(const x of xs)dealDamage(null,x,+m[1]+bonus);log(`${u.name}: ${+m[1]+bonus} de dano em cada unidade da ${r===rearRow(op)?'retaguarda':'vanguarda'} inimiga.`);checkDeaths();return true}
 m=h.match(/^Cause (\d+) de dano em cada unidade inimiga( no tabuleiro| no campo de batalha)?/i);if(m){const xs=(m[2]?boardCards(op):inPlay(op)).filter(isUnit);for(const x of xs)dealDamage(null,x,+m[1]);log(`${u.name}: ${m[1]} de dano em cada unidade inimiga${m[2]?' no tabuleiro':''}.`);checkDeaths();return true}
 m=h.match(/^Cause (\d+) de dano em cada unidade que não seja (\S+?)\./i);if(m){for(const x of[...inPlay(0),...inPlay(1)].filter(isUnit))if(x.c.nat!==m[2])dealDamage(null,x,+m[1]);log(`${u.name}: ${m[1]} de dano em cada unidade que não seja ${m[2]}.`);
  const b=h.match(/Suas unidades (\S+) ganham \+(\d)\/\+(\d) até o fim do turno/);if(b)for(const x of units(me))if(x.c.nat===b[1]){x.tA+=+b[2];x.tD+=+b[3]}checkDeaths();return true}
 return false}
async function activateFromIcon(u){const me=ME();if(u.owner!==me)return;
 const abs=(myTurn()||(G.turn!==me&&!G.trapAsk))?abilities(u):[];const qs=canQuick(u)?quickAbs(u).map((q,i)=>({q,i})).filter(o=>o.q.R<=energyAvail(me)):[];
 const opts=[...abs.map(a=>({lbl:a.label,run:()=>{B.sel={type:'unit',uid:u.uid};return act('ab',{dataset:{ab:a.id}})}})),...qs.map(o=>({lbl:`${o.q.R}R: ${o.q.txt}`,run:()=>quickUse(u,o.i)}))];
 if(!opts.length){const P=G.p[me];return toast(P.actions<1?'Sem ações sobrando.':isSick(u)&&myTurn()?'Enjoo: entrou neste turno.':u.tapped?'Já foi ativada nesta rodada.':!myTurn()?'No turno do adversário, só habilidades "XR:" e as que funcionam como Reação podem ser usadas.':'Energia insuficiente ou condição não cumprida.')}
 if(opts.length===1)return opts[0].run();
 const m=modal(`<h3>${esc(u.name)}: ativar</h3><div class="qx">${opts.map((o,i)=>`<button class="pri" data-op="${i}">${esc(o.lbl)}</button>`).join('')}<button data-mcancel>Cancelar</button></div>`,'choose');
 m.onclick=e=>{const b=e.target.closest('[data-op]');if(b){closeModal();opts[+b.dataset.op].run()}if(e.target.closest('[data-mcancel]'))closeModal()}}
async function activateEnergy(ix){const me=ME();const P=G.p[me];const en=P.energy[ix];if(!en)return;const c=CARDS[en.name];if(!c)return;
 if(G.phase!=='play'||G.over)return;if(en.tapped)return toast('Essa energia já foi usada nesta rodada.');if(P.actions<1)return toast('Sem ações sobrando.');
 const h=c.h||'';let i=h.search(/Ativar[:,]/);const alt=i<0;if(alt)i=h.search(/vire esta carta:/);if(i<0)return;const pre=alt?'':h.slice(Math.max(0,h.lastIndexOf('.',i-1)+1),i);const R=+((pre.match(/(\d)R/)||[])[1]||0);
 const txt=h.slice(i).replace(/^(Ativar[:,]|vire esta carta:)\s*/,'').split(/(?<=\.)\s/)[0];
 en.tapped=true;if(R>energyAvail(me)){en.tapped=false;return toast('Energia insuficiente.')}
 let m=txt.match(/previna (\d) de dano numa unidade( sua)? alvo/i);
 if(m){const list=(m[2]?inPlay(me):[...inPlay(me),...inPlay(1-me)]).filter(x=>isUnit(x)&&alive(x)&&!hiddenFor(x));const t=await pickTarget(`${en.name}: previna ${m[1]} de dano`,list,false);if(!t){en.tapped=false;return}
  P.actions--;if(R)payR(me,R);t.prevent=(t.prevent||0)+(+m[1]);log(`${P.name} ativa ${en.name}: ${t.name} previne ${m[1]} de dano neste turno.`)}
 else if(/fica Aquecida/i.test(txt)){const list=units(me).filter(x=>x.kw.ecto&&alive(x));const t=await pickTarget(`${en.name}: qual unidade com Ectotermia fica Aquecida?`,list,false);if(!t){en.tapped=false;return}
  P.actions--;if(R)payR(me,R);t.sunT=Math.max(t.sunT||0,G.turnNo);log(`${P.name} ativa ${en.name}: ${t.name} fica Aquecida até o fim do turno.`)}
 else if((m=txt.match(/remova (\d) de dano de uma unidade (\S+) sua/i))){const list=inPlay(me).filter(x=>isUnit(x)&&alive(x)&&x.dmg>0&&(x.c.nat===m[2]||x.c.cl===m[2]));const t=await pickTarget(`${en.name}: remova ${m[1]} de dano`,list,false);if(!t){en.tapped=false;return}
  P.actions--;if(R)payR(me,R);healUnit(t,(+m[1]));log(`${P.name} ativa ${en.name}: remove ${m[1]} de dano de ${t.name}.`)}
 else if((m=txt.match(/cause (\d) de dano numa unidade que não seja (\S+)\./i))){const list=[...inPlay(me),...inPlay(1-me)].filter(x=>isUnit(x)&&alive(x)&&!x.isLeader&&!hiddenFor(x)&&x.c.nat!==m[2]&&canBeTargetedBy(x,me));const t=await pickTarget(`${en.name}: ${m[1]} de dano numa unidade que não seja ${m[2]}`,list,false);if(!t){en.tapped=false;return}
  P.actions--;if(R)payR(me,R);const d=dealDamage(null,t,+m[1]);log(`${P.name} ativa ${en.name}: ${d} de dano em ${t.name}.`);checkDeaths()}
 else{P.actions--;if(R)payR(me,R);log(`${P.name} ativa ${en.name}. Efeito manual: ${txt}`)}
 commit()}
async function quickUse(u,i){const q=quickAbs(u)[i];if(!q)return;const mx=Math.floor(energyAvail(u.owner)/q.R);if(mx<1)return toast('Energia insuficiente.');
 const once=/Atropelar|Iniciativa/i.test(q.txt);let k=1;
 if(mx>1&&!once)k=await new Promise(res=>{const m=modal(`<h3>${esc(u.name)}</h3><p>${q.R}R: ${esc(q.txt)}</p><p class="muted">Quantas vezes pagar nesta ativação?</p><div class="row">${Array.from({length:mx},(_,j)=>`<button class="pri" data-k="${j+1}">${j+1}× (${(j+1)*q.R}R)</button>`).join('')}<button data-mcancel>Cancelar</button></div>`,'choose');
  m.onclick=e=>{const b=e.target.closest('[data-k]');if(b){closeModal();res(+b.dataset.k)}if(e.target.closest('[data-mcancel]')){closeModal();res(0)}}});
 if(!k)return;if(useQuick(u,i,k))commit()}

/* ---------- ações ---------- */
async function pay(u,k){let disc=[];if(k.D){disc=await chooseCards(`Descarte ${k.D} carta(s) para pagar ${u.name}`,G.p[ME()].hand.filter(x=>x!==u),k.D);if(!disc)return null}return disc}
async function playAt(u,target){const me=ME();let k=target&&target.base?baseCost(u):effCost(me,u);let necro=null;
 if(isNecro(u)&&G.p[me].grave.length){const g=G.p[me].grave.length,need=necroShort(me,k),mx=Math.min(g,k.R+k.D);if(need>g)return toast('Energia insuficiente, mesmo usando o cemitério.');
  if(mx>0){necro=await new Promise(res=>{const opts=[];for(let i=need;i<=mx;i++)opts.push(i);const m=modal(`<h3>Necrófago: ${esc(u.name)}</h3><p>Custo ${k.D?k.D+"D ":""}${k.R}R. Cada carta do seu cemitério removida do jogo paga 1 ponto (R primeiro). Você tem ${g} no cemitério.</p><div class="row wrap">${opts.map(i=>`<button class="pri" data-k="${i}">${i===0?'Não usar':i+' carta(s)'}</button>`).join('')}<button data-mcancel>Cancelar</button></div>`,'choose');m.onclick=e=>{const b=e.target.closest('[data-k]');if(b){closeModal();res(+b.dataset.k)}if(e.target.closest('[data-mcancel]')){closeModal();res(-1)}}});if(necro<0)return;k=necroK(me,u,k,necro).k;if(necro>0){const gl=G.p[me].grave.map((n,i)=>({n,i}));const pick=necro>=gl.length?gl:await chooseCards(`Necrófago: escolha ${necro} carta(s) do cemitério para remover do jogo`,gl.map(o=>o.n),necro,{names:true}).then(d=>{if(!d)return null;const used=new Set();return d.map(n=>{const o=gl.find(o=>o.n===n&&!used.has(o.i));used.add(o.i);return o})});if(!pick)return;B.necroIdx=pick.map(o=>o.i)}}}
 if(!canAffordK(me,k))return toast('Energia insuficiente.');const xr=(u.c.t==='Tática'||u.c.t==='Reação')?await askExtra(u,k.R):0;const disc=await pay(u,k);if(!disc)return;
 const t0=u.c.t;const op=1-me;
 if(t0==='Tática'&&FX[u.name]&&!G.resp){const ev={kind:'play',by:me,name:u.name,ctype:t0,dmg:/dano/i.test(u.c.h||''),tname:target&&target.uid!==undefined?target.name:'',t:target&&target.uid!==undefined?{uid:target.uid}:null};if(respOptions(op,ev)){const r=playCard(me,u,target,disc,{defer:true});if(r==='defer'){if(xr&&energyAvail(me)>=xr)payR(me,xr);openResp(op,ev,{fx:{t:target?(target.row!==undefined?{row:target.row}:{uid:target.uid}):null,xr}});log(`${G.p[op].name} pode responder a ${u.name}.`);B.sel=null;commit();return}}}
 G.xR=xr;const ok=playCard(me,u,target,disc,{hidden:B.hide,necro,necroIdx:B.necroIdx});B.necroIdx=null;G.xR=0;if(ok&&xr&&energyAvail(me)>=xr){payR(me,xr);log(`${G.p[me].name} paga ${xr}R a mais em ${u.name}.`)}if(ok){B.hide=false;B.sel=null;
  const evs=[{kind:'play',ctype:t0,unit:u.uid,board:u.loc==='board'}];if(u.loc==='board'&&isUnit(u))evs.push({kind:'enter',unit:u.uid,to:{r:u.r,c:u.col},from:null});
  askTraps(evs,null);commit();peekHand(u)}}
function ambushers(u){if(!u||u.loc!=='board'||!alive(u))return[];const o=1-u.owner;return boardCards(o).filter(x=>x.hidden&&isUnit(x)&&alive(x)&&!x.tapped&&atk(x)>0&&voarOk(x,u)&&(()=>{const dr=Math.abs(x.r-u.r),dc=Math.abs(x.col-u.col);const far=x.kw.alcance||hasK(x,'alcance')||x.kw.longo||hasK(x,'longo');return far?alcReach(dr,dc):dr+dc===1})())}
function afterMove(u,inv,from){const after=inv?{defense:u.uid}:null;if(u.loc==='board'&&askTraps([{kind:'move',unit:u.uid,from,to:{r:u.r,c:u.col}}],after))return commit();if(inv)setDefense(u);commit()}
function setDefense(u){const op=1-u.owner;if(!alive(u))return;log(`${u.name} invade a retaguarda de ${G.p[op].name}!`);if(G.p[op].base.some(b=>canDefend(b,u))){G.pending={inv:u.uid,by:op};log(`${G.p[op].name} pode atacar o invasor com unidades da base.`)}else startSabotage(u)}
function startSabotage(u){if(u&&alive(u)&&hasK(u,'sabotador')&&atk(u)>0&&sabTargets(u).length){G.sabAsk={uid:u.uid,by:u.owner};log(`${u.name} pode sabotar uma construção.`)}}
function endDefense(inv){G.pending=null;startSabotage(inv)}
function tryAttack(a,t){const tr=t.player!==undefined?{player:t.player}:{uid:t.uid};if(askTraps([{kind:'attack',a:a.uid,t:tr}],{attack:{a:a.uid,t:tr}})){B.sel=null;return commit()}if(startAttack(a,t))B.sel=null;else{doAttack(a,t);if(!alive(a)||a.attacked)B.sel=null}commit()}
/* ---------- janela de resposta, com pilha: antes de um ataque, de uma Tática/Reação ou de um dano com alvo ---------- */
const tRef=t=>t.player!==undefined?{player:t.player}:{uid:t.uid};
const tGet=r=>r.player!==undefined?{player:r.player}:findU(r.uid);
function fakeTrap(u,p){return{c:u.c,owner:p,base:true,uid:u.uid,name:u.name}}
function gatilhoOf(c){const m=(c.h||'').match(/Gatilho:\s*(.*?)\s*Efeito:/i);return m?m[1].toLowerCase():''}
function isCancelReact(c){return /joga uma t[áa]tica ou rea[çc][ãa]o/.test(gatilhoOf(c))}
function isPreventCard(c){return /previna/i.test(c.h||'')}
const COMBAT_RE=/previna|(?:ganha|recebe) [+\-−]\d\/[+\-−]\d|cause \d+ de dano numa unidade|cancele|devolva/i;
function evOwnUnit(p,ev){const r=ev.t;if(!r||r.uid===undefined)return null;const t=findU(r.uid);return t&&t.owner===p&&isUnit(t)&&alive(t)?t:null}
function preventFits(c,t){const cm=(c.h||'').match(/unidade ((?:[A-ZÀ-Ú][a-zà-ú]+)(?: ou [A-ZÀ-Ú][a-zà-ú]+)?) sua/);if(!cm)return true;const ks=cm[1].toLowerCase().split(' ou ');return ks.some(k=>(t.c.nat||'').toLowerCase()===k||(t.c.cl||'').toLowerCase()===k)}
function interceptorsFor(p,ev){if(ev.kind!=='attack')return[];const a=findU(ev.a),t=tGet(ev.t);if(!a||!t)return[];return inPlay(p).filter(x=>canIntercept(x,a,t))}
function handReacts(p,ev){const P=G.p[p];const own=evOwnUnit(p,ev);
 return P.hand.filter(u=>{if(u.c.t!=='Reação'||!canPlayManual(p,u))return false;
  if(isPreventCard(u.c))return(ev.kind!=='play'||ev.dmg)&&!!own&&preventFits(u.c,own);
  if(ev.kind==='play')return isCancelReact(u.c);
  if(ev.kind==='dmg')return false;
  const g=gatilhoOf(u.c);if(g)return trapMatches(fakeTrap(u,p),Object.assign({window:true},ev));
  if(ev.kind==='attack'&&/^Trégua/i.test(u.c.h||''))return true;
  return COMBAT_RE.test(u.c.h||'')})}
function preparedFor(p,ev){if(ev.kind!=='play')return[];return(G.traps||[]).filter(t=>t.owner===p&&t.loc==='trap'&&isCancelReact(t.c)&&trapMatches(t,Object.assign({window:true},ev)))}
function reactAbUnits(p,ev){const own=evOwnUnit(p,ev);return inPlay(p).filter(u=>{if(!abilities(u).length)return false;const lb=(AB[u.name]||{}).label||'';
 if(/previne/i.test(lb))return!!own&&(ev.kind!=='play'||ev.dmg);if(ev.kind==='attack'&&/-2\/-0/i.test(lb))return true;if(ev.kind==='attack'&&/mova/i.test(lb))return!!own&&own.loc==='board';if(ev.kind==='attack'&&/Trégua/i.test(lb))return true;if(ev.kind==='play'&&ev.by!==p&&(ev.ctype==='Tática'||ev.ctype==='Reação')&&/cancele a Tática/i.test(lb))return true;if(ev.kind==='play'&&u.name==='Psicozangão')return true;return false})}
function preventEnergies(p,ev){const P=G.p[p];if(P.actions<1||!evOwnUnit(p,ev)||(ev.kind==='play'&&!ev.dmg))return[];return P.energy.filter(e=>!e.tapped&&CARDS[e.name]&&/Ativar[:,][^.]*previna/i.test(CARDS[e.name].h||''))}
function unitTargeted(p,ev){return!!evOwnUnit(p,ev)&&(ev.kind==='attack'||ev.kind==='dmg'||(ev.kind==='play'&&ev.dmg))}
function respOptions(p,ev){const P=G.p[p];const prep=preparedFor(p,ev);if(P.actions<1&&!prep.length)return null;const always=unitTargeted(p,ev);
 const o={inter:interceptorsFor(p,ev),hand:always?P.hand.filter(u=>u.c.t==='Reação'&&canPlayManual(p,u)&&(handReacts(p,ev).includes(u)||(!gatilhoOf(u.c)&&!isPreventCard(u.c)))):handReacts(p,ev),prep,abs:always?inPlay(p).filter(u=>abilities(u).length>0):reactAbUnits(p,ev),en:always?P.energy.filter(e=>!e.tapped&&CARDS[e.name]&&/Ativar[:,]/i.test(CARDS[e.name].h||'')):preventEnergies(p,ev),always};
 return(always||o.inter.length||o.hand.length||o.prep.length||o.abs.length||o.en.length)?o:null}
function pushResp(p,ev,after){if(!respOptions(p,ev))return false;G.respSeq=(G.respSeq||0)+1;const w={by:p,ev,after:after||null,seq:G.respSeq};if(G.resp){G.rsBelow=G.rsBelow||[];G.rsBelow.push(G.resp)}G.resp=w;return true}
const openResp=pushResp;
function popResp(){G.resp=(G.rsBelow&&G.rsBelow.length)?G.rsBelow.pop():null}
function startAttack(a,t){const op=1-a.owner;const ev={kind:'attack',a:a.uid,t:tRef(t)};if(!pushResp(op,ev,null))return false;
 log(`${a.name} vai atacar ${t.player!==undefined?G.p[op].name:(hiddenFor(t)?'uma carta oculta':t.name)}. ${G.p[op].name} pode responder.`);return true}
function applyDmg(d){const t=findU(d.t);if(!t||!alive(t)){log(`${d.name}: o alvo não está mais em jogo.`);return}const n=dealDamage(null,t,d.n);log(`${d.name}: ${n} de dano em ${t.name}.`);
 if(d.noMove&&alive(t)){t.noMoveUntil=G.turn===t.owner?G.turnNo+2:G.turnNo+1;log(`${t.name} não pode se mover no próximo turno do dono.`)}checkDeaths();checkWin()}
function applyEff(eff,W){if(!eff)return;
 if(eff.cancelTop){if(W){W.cancel=true;resolveTop(true)}return}
 if(eff.manual){G.manualDue={by:eff.manual.by,name:eff.manual.name,xr:eff.manual.xr||0};return}
 if(eff.auto&&W&&W.ev.kind==='attack'){const out=autoEffect({c:CARDS[eff.auto.name],owner:eff.auto.by,base:true,name:eff.auto.name},W.ev);if(out.cancel){W.cancel=true;resolveTop(true)}}}
function resolveTop(cancel){const A=G.resp;if(!A)return;popResp();const ev=A.ev;cancel=cancel||A.cancel;
 if(ev.kind==='attack'){const a=findU(ev.a),t=tGet(ev.t);
  if(cancel){if(a)a.attacked=true;log('O ataque foi cancelado.')}
  else if(a&&t&&alive(a)&&(t.player!==undefined||alive(t))&&canAttack(a,t))doAttack(a,t);
  else if(a&&!a.attacked)log('O ataque não é mais possível.')}
 else if(ev.kind==='dmg'){if(cancel)log(`${ev.name} foi cancelada.`);else applyDmg(A.after.dmg)}
 else if(ev.kind==='play'){
  if(A.after&&A.after.eff){if(cancel)log(`${ev.name} foi cancelada.`);else applyEff(A.after.eff,G.resp)}
  else if(cancel)log(`${ev.name} foi cancelada.`);
  else if(A.after&&A.after.fx){const f=FX[ev.name];const u=mk(ev.name,ev.by);u.loc='grave';const tg=A.after.fx.t?(A.after.fx.t.row!==undefined?{row:A.after.fx.t.row}:findU(A.after.fx.t.uid)):null;G.xR=A.after.fx.xr||0;if(f)f.play(ev.by,u,tg);G.xR=0;checkDeaths();checkWin()}
  else if(A.after&&A.after.manual)G.manualDue={by:ev.by,name:ev.name,xr:A.after.manual.xr||0}}}
function resolveResp(cancel){resolveTop(cancel);B.respHide=0;commit()}
async function respPlayHand(u){const me=ME();const W=G.resp;if(!W)return;const k=effCost(me,u);const disc=await pay(u,k);if(!disc)return;if(!playManual(me,u,disc))return toast('Não deu para jogar.');
 let eff;if(isCancelReact(u.c)&&W.ev.kind==='play')eff={cancelTop:true};else if(gatilhoOf(u.c)&&W.ev.kind==='attack'&&!isPreventCard(u.c))eff={auto:{name:u.name,by:me}};else eff={manual:{name:u.name,by:me,xr:0}};
 const ev2={kind:'play',react:true,by:me,name:u.name,ctype:'Reação',dmg:false};
 if(pushResp(1-me,ev2,{eff})){log(`${G.p[1-me].name} pode responder a ${u.name}.`);return commit()}
 if(eff.manual){await manualAuto(u,0);return commit()}
 applyEff(eff,G.resp);B.respHide=0;commit()}
function respFire(t){const W=G.resp;if(!W)return;fireTrap(t);autoEffect(t,W.ev);W.cancel=true;resolveTop(true);B.respHide=0;commit()}
async function respIntercept(x){const A=G.resp;const a=findU(A.ev.a);if(!a)return;const cs=interceptCells(x,a);let c=cs[0];if(cs.length>1){c=await pickCell(`Interceptar: onde ${x.name} entra?`,cs);if(!c)return}
 const t=tGet(A.ev.t);popResp();B.respHide=0;doIntercept(x,a,c,t);commit()}
function pickCell(title,cells,cancelLbl){return new Promise(res=>{const me=ME();const lab=c=>c.base?'Base':`coluna ${c.c+1}, ${c.r===rearRow(me)?'sua retaguarda':c.r===vanRow(me)?'sua vanguarda':c.r===vanRow(1-me)?'vanguarda dele':'retaguarda dele'}`;const m=modal(`<h3>${esc(title)}</h3><div class="qx">${cells.map((c,i)=>`<button class="pri" data-ci="${i}">${lab(c)}</button>`).join('')}<button data-mcancel>${esc(cancelLbl||'Cancelar')}</button></div>`,'choose');
 m.onclick=e=>{const b=e.target.closest('[data-ci]');if(b){closeModal();res(cells[+b.dataset.ci])}if(e.target.closest('[data-mcancel]')){closeModal();res(null)}}})}
window.__calChoose=(p,title,opts,go)=>{if(!G||p!==ME()){go(opts[0]);return}setTimeout(async()=>{const c=await new Promise(res=>{const m=modal(`<h3>${esc(title)}</h3><div class="row wrap">${opts.map((o,i)=>`<button class="pri" data-ch="${i}">${esc(o)}</button>`).join('')}</div>`,'choose');m.onclick=e=>{const b=e.target.closest('[data-ch]');if(b){closeModal();res(opts[+b.dataset.ch])}}});go(c);commit()},0)};
window.__calReorder=(p,n,src)=>{if(!G||p!==ME())return;setTimeout(async()=>{const P=G.p[p];const k=Math.min(n,P.deck.length);if(k<2)return;const names=P.deck.slice(-k).reverse();const fakes=names.map(nm=>Object.assign(mk(nm,p),{loc:'hand'}));
 const first=(await chooseCards(`${src}: escolha a carta que fica no TOPO do deck`,fakes,1,{cancel:false}))[0];const order=[first,...fakes.filter(x=>x!==first)];P.deck.splice(P.deck.length-k,k,...order.map(x=>x.name).reverse());log(`${P.name}: ${src} olha as ${k} primeiras cartas e as reordena.`);commit()},0)};
window.__calAfterMove=(u,inv,from)=>{setTimeout(()=>{if(G&&u&&alive(u))afterMove(findU(u.uid)||u,inv,from)},0)};
window.__calPickName=(p,title,names,go)=>{if(!G||p!==ME()){go(names[0]);return}setTimeout(async()=>{const d=await chooseCards(title,names,1,{cancel:false,names:true});go(d&&d[0]?d[0]:names[0]);commit()},0)};
window.__calCell=(p,cells,go,title)=>{if(!G||p!==ME()){go(cells[0]);return}setTimeout(async()=>{const c=await pickCell(title||'Escolha a casa',cells);go(c||cells[0]);commit()},0)};
window.__calDiscard=(p,n)=>{if(!G||p!==ME()){discardChoice(p,n);return}setTimeout(async()=>{const d=await chooseCards(`Descarte ${n} carta(s)`,G.p[p].hand,n,{cancel:false});discardCards(p,d);log(`${G.p[p].name} descarta ${d.length} carta(s).`);commit()},0)};
function respEvText(ev){if(ev.kind==='attack'){const a=findU(ev.a),t=tGet(ev.t);const tn=!t?'?':t.player!==undefined?'você':(hiddenFor(t)?'uma carta oculta':t.name);return`<b>${esc(a?(hiddenFor(a)?'Uma unidade oculta':a.name):'?')}</b> vai atacar <b>${esc(tn)}</b>.`}
 if(ev.kind==='dmg')return`<b>${esc(ev.name)}</b> vai causar <b>${ev.n}</b> de dano em <b>${esc(ev.tname||'?')}</b>.`;
 return`O adversário joga <b>${esc(ev.name)}</b>${ev.react?' em resposta':''}.${ev.tname?` Alvo: <b>${esc(ev.tname)}</b>.`:''}`}
function respModal(){const me=ME();const A=G.resp;const o=respOptions(me,A.ev)||{inter:[],hand:[],prep:[],abs:[],en:[]};const P=G.p[me];
 const sec=(t,html)=>html?`<h4>${t}</h4>${html}`:'';
 const m=modal(`<h3>Janela de resposta</h3><p>${respEvText(A.ev)} Você tem ${P.actions} ${P.actions===1?'ação':'ações'}.</p>
  ${sec('Interceptar (1 ação)',o.inter.length?`<div class="pick">${o.inter.map(x=>`<div class="pk" data-ri="${x.uid}">${cardHTML(x,null)}</div>`).join('')}</div>`:'')}
  ${sec('Reações da mão',o.hand.length?`<div class="pick">${o.hand.map(u=>`<div class="pk" data-rh="${u.uid}">${cardHTML(u,null)}</div>`).join('')}</div>`:'')}
  ${sec('Preparadas no campo',o.prep.length?`<div class="qx">${o.prep.map(t=>`<button class="pri" data-rp="${t.uid}">Disparar ${esc(t.name)}</button>`).join('')}</div>`:'')}
  ${sec('Habilidades que funcionam como Reação',o.abs.length?`<div class="qx">${o.abs.flatMap(u=>abilities(u).filter(a=>a.id==='ab'||isReactAb(u)).map(a=>`<button class="pri" data-rab="${u.uid}|${a.id}">${esc(u.name)}: ${esc(a.label)}</button>`)).join('')}</div>`:'')}
  ${o.en.length?`<p class="small muted">Energias com Reação (${o.en.map(e=>esc(e.name)).join(', ')}): feche esta janela, use-as pelo ícone ⚡ e depois clique em Passar.</p>`:''}
  ${!o.inter.length&&!o.hand.length&&!o.prep.length&&!o.abs.length&&!o.en.length?'<p class="muted">Você não tem nenhuma resposta possível para isto.</p>':''}
  <div class="row"><button class="pri" data-rpass>Passar (deixar resolver)</button><button data-rhide>Usar outra Reação ou habilidade…</button></div><label class="chk small"><input type="checkbox" data-rauto> Passar automaticamente nas próximas janelas (desliga no painel ao lado)</label>`,'resp');
 m.onclick=e=>{const g=x=>e.target.closest(x);let el;
  if((el=g('[data-ri]'))){closeModal();return respIntercept(findU(+el.dataset.ri))}
  if((el=g('[data-rh]'))){closeModal();return respPlayHand(findU(+el.dataset.rh))}
  if((el=g('[data-rp]'))){closeModal();return respFire(findU(+el.dataset.rp))}
  if((el=g('[data-rab]'))){const[uid,ab]=el.dataset.rab.split('|');closeModal();B.respHide=A.seq;B.sel={type:'unit',uid:+uid};return act('ab',{dataset:{ab}})}
  if(g('[data-rauto]')){B.autoPass=true;lsSet(LSAP,true);closeModal();log(`${G.p[me].name} passa.`);return resolveResp(false)}
  if(g('[data-rpass]')){closeModal();log(`${G.p[me].name} passa.`);return resolveResp(false)}
  if(g('[data-rhide]')){B.respHide=A.seq;closeModal();render()}}}

async function clickCard(x){const me=ME();if(me<0||G.over)return;const s=B.sel;const su=s&&findU(s.uid);
 if(s&&s.mode==='trap'&&x.loc==='board')return clickCell(x.r,x.col);
 if(myTurn()&&su){
  if(s.type==='unit'&&x.owner!==me&&canAttack(su,x))return tryAttack(su,x);
  if(s.type==='hand'&&!s.mode){const k=needsTarget(su);if(k&&k!=='place'&&k!=='row'&&validTargets(me,su).includes(x))return playAt(su,x);if(k==='row'&&x.loc==='board')return playAt(su,{row:x.r})}
  if(s.type==='ability'&&abilityTargets(su,s.ab).includes(x)){useAbility(su,s.ab.id,x,s.disc);B.sel=null;commit();return peekHand(su)}}
 if(!myTurn()&&su&&s.type==='ability'&&abilityTargets(su,s.ab).includes(x)){useAbility(su,s.ab.id,x,s.disc);B.sel=null;commit();return}
 if(x.owner===me&&x.loc==='hand'){B.sel=s&&s.uid===x.uid?null:{type:'hand',uid:x.uid};B.hide=false;B.hover=x.uid;return render()}
 if(x.owner===me&&alive(x)&&!x.trap){B.sel=s&&s.uid===x.uid?null:{type:'unit',uid:x.uid};B.hover=x.uid;return render()}
 B.hover=x.uid;render()}
async function clickCell(r,c){const me=ME();const s=B.sel;const u=s&&findU(s.uid);if(!u)return;
 if(s.mode==='trap'){if(trapCells(me).some(p=>p.r===r&&p.c===c)){const disc=await pay(u,u.cost);if(!disc)return;if(setTrap(me,u,{r,c},disc)){B.sel=null;commit()}}return}
 if(!myTurn())return;
 if(s.type==='hand'){const k=needsTarget(u);if(k==='place'&&placementCells(me,u).some(p=>p.r===r&&p.c===c)&&canPlay(me,u)&&canAffordFull(me,u))return playAt(u,{r,c});if(k==='row'&&canPlay(me,u))return playAt(u,{row:r})}
 if(s.type==='unit'){const m=moveTargets(u).find(m=>m.r===r&&m.c===c);if(m){const from=u.loc==='board'?{r:u.r,c:u.col}:null;const inv=doMove(u,m);afterMove(u,inv,from)}}}
async function clickBase(pi){const me=ME();const s=B.sel;const u=s&&findU(s.uid);if(!u||pi!==me)return;
 if(s.mode==='trap'){const disc=await pay(u,u.cost);if(!disc)return;if(setTrap(me,u,{base:true},disc)){B.sel=null;commit()}return}
 if(!myTurn())return;
 if(s.type==='hand'&&needsTarget(u)==='place'&&canPlay(me,u)){if(!canBaseTake(me,u))return toast(isUnit(u)?'Base cheia: no máximo 4 unidades (além do Líder).':'No máximo 2 Barreiras na base.');return playAt(u,{base:true})}
 if(s.type==='unit'){const m=moveTargets(u).find(m=>m.base);if(m){doMove(u,m);B.sel=null;commit()}}}
async function act(a,el){const me=ME();const s=B.sel;const u=s&&findU(s.uid);
 if(a==='leave')return leave();
 if(a==='endhide'){B.endHide=G.turnNo;return render()}
 if(a==='tocaia'){B.hide=!B.hide;return render()}
 if(a==='undo')return undoMove();
 if(a==='fsm'){const on=!document.body.classList.contains('fsm');if(on){document.body.classList.add('fsm');try{const r=document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen({navigationUI:'hide'});if(r&&r.catch)r.catch(()=>{})}catch(e){}}else{document.body.classList.remove('fsm');try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}}return render()}
 if(a==='bigb'){B.big=!B.big;lsSet('calamitas.bigb',B.big);document.body.classList.toggle('bigb',B.big);return render()}
 if(a==='delgame')return deleteGame(B.code);
 if(a==='copylog'){const txt=`Calamitas 0.5 — partida ${B.code}\n`+G.log.join('\n');try{await navigator.clipboard.writeText(txt);toast('Histórico copiado')}catch(e){modal(`<h3>Histórico</h3><textarea style="width:100%;height:50vh">${esc(txt)}</textarea><div class="row"><button data-mcancel>Fechar</button></div>`).onclick=e=>{if(e.target.closest('[data-mcancel]'))closeModal()}}return}
 if(a==='cancel'){B.sel=null;return render()}
 if(a==='playnow'&&u)return playAt(u,null);
 if(a==='trap'&&u){B.sel={...s,mode:'trap'};return render()}
 if(a==='manual'&&u){if(G.resp&&G.resp.by===me)return respPlayHand(u);const k0=effCost(me,u);const xr=await askExtra(u,k0.R);const disc=await pay(u,k0);if(!disc)return;if(playManual(me,u,disc)){if(xr&&energyAvail(me)>=xr){payR(me,xr);log(`${G.p[me].name} paga ${xr}R a mais em ${u.name}.`)}B.sel=null;
  if(G.turn===me&&!G.resp&&(u.c.t==='Tática'||u.c.t==='Reação')){const ev={kind:'play',by:me,name:u.name,ctype:u.c.t,dmg:false};if(openResp(1-me,ev,{manual:{xr}})){log(`${G.p[1-me].name} pode responder a ${u.name}.`);commit();return}}
  commit();if(await manualAuto(u,xr))commit();peekHand(u)}return}
 if(a==='energycard'&&u){let disc=[];if(u.cost.D){disc=await chooseCards(`Descarte ${u.cost.D} carta para jogar ${u.name}`,G.p[me].hand.filter(x=>x!==u),u.cost.D);if(!disc)return}if(energyCard(me,u,disc)){B.sel=null;commit()}return}
 if(a==='nada'){const gl=G.p[me].grave.map((n,i)=>({n,i}));const d=await chooseCards('Nada É Perdido: qual carta do cemitério remover do jogo?',gl.map(o=>o.n),1,{names:true});if(d&&d[0]){const o=gl.find(o=>o.n===d[0]);if(o&&nadaUse(me,o.i)){commit()}}return}
 if(a==='basic'){const d=await chooseCards('Escolha 1 carta para remover do jogo e ganhar 1 Recurso Básico',G.p[me].hand,1);if(d&&d[0]&&energyBasic(me,d[0])){B.sel=null;commit()}return}
 if(a==='ab'&&u){const ab=abilities(u).find(x=>x.id===el.dataset.ab);if(!ab)return;const A=AB[u.name];let disc;if(ab.id==='desm'){const k=desmCost(u);if(k.D){disc=await chooseCards(`Desmontar: descarte ${k.D} carta`,G.p[me].hand,k.D);if(!disc)return}useAbility(u,'desm',null,disc);B.sel=null;return commit()}if(ab.id==='escape'){const k=parseCost(u.kw.escapista.toUpperCase());if(k.D){disc=await chooseCards(`Escapista: descarte ${k.D} carta`,G.p[me].hand,k.D);if(!disc)return}useAbility(u,'escape',null,disc);B.sel=null;return commit()}if(ab.id==='ab'&&A&&A.D){disc=await chooseCards(`Descarte ${A.D} carta para usar a habilidade`,G.p[me].hand,A.D);if(!disc)return}
  if(ab.t){B.sel={type:'ability',uid:u.uid,ab,disc};return render()}useAbility(u,ab.id,null,disc);B.sel=null;commit();if(ab.id==='gen'){const g0=genAb(u);const mc=g0&&g0.txt.match(/Consertar (\d) numa construção( ou unidade Droide)? sua/i);if(mc){const list=inPlay(ME()).filter(x=>x.dmg>0&&(x.c.t==='Construção'||(mc[2]&&x.c.cl==='Droide')));const t=await pickTarget(`${u.name}: Consertar ${mc[1]}`,list,false);if(t){t.dmg=Math.max(0,t.dmg-(+mc[1]));log(`${u.name} conserta ${mc[1]} de dano em ${t.name}.`);commit()}}}
 if(ab.id==='gen'){const g=genAb(u);const m=g&&g.txt.match(/cause (\d) de dano numa unidade inimiga adjacente/i);if(m){const t=await pickTarget(`${u.name}: unidade inimiga adjacente (${m[1]} de dano)`,orthAdjUnits(u,OPP()).filter(x=>!hiddenFor(x)),false);if(t){const d=dealDamage(null,t,+m[1]);log(`${u.name}: ${d} de dano em ${t.name}.`);checkDeaths();commit()}}}return peekHand(u)}
 if(a==='respopen'){B.respHide=0;return render()}
 if(a==='resppass'&&G.resp&&G.resp.by===me){log(`${G.p[me].name} passa.`);return resolveResp(false)}
 if(a==='end')return endMyTurn()}
async function endMyTurn(){const me=ME();if(!myTurn())return;const ex=handExcess(me);if(ex){const d=await chooseCards(`Limite de mão: descarte ${ex} carta(s)`,G.p[me].hand,ex,{cancel:false});discardCards(me,d)}
 B.sel=null;endTurn();if(!G.over)startTurn(1-me);commit()}
function tool(kind,u){const me=ME();const nm=G.p[me].name;const L=t=>log(`${nm} (manual): ${t}`);
 if(kind==='fire'){fireTrap(u);B.sel=null}
 else if(kind==='dmg+'){u.dmg++;L(`1 de dano em ${u.name}.`);checkDeaths()}
 else if(kind==='dmg-'){if(u.dmg>0){u.dmg--;L(`remove 1 de dano de ${u.name}.`)}}
 else if(kind==='cnt+'){u.cnt++;L(`marcador +1/+1 em ${u.name}.`)}
 else if(kind==='cnt-'){u.cnt--;L(`remove marcador +1/+1 de ${u.name}.`);checkDeaths()}
 else if(kind==='pa+'){u.pA=(u.pA||0)+1;L(`marcador +1/+0 em ${u.name}.`)}
 else if(kind==='pa-'){u.pA=(u.pA||0)-1;L(`remove marcador +1/+0 de ${u.name}.`)}
 else if(kind==='pd+'){u.pD=(u.pD||0)+1;L(`marcador +0/+1 em ${u.name}.`)}
 else if(kind==='pd-'){u.pD=(u.pD||0)-1;L(`remove marcador +0/+1 de ${u.name}.`);checkDeaths()}
 else if(kind==='ta+'){u.tA++;L(`${u.name} ganha +1/+0 até o fim do turno.`)}
 else if(kind==='ta-'){u.tA--;L(`${u.name} recebe −1/−0 até o fim do turno.`)}
 else if(kind==='td+'){u.tD++;L(`${u.name} ganha +0/+1 até o fim do turno.`)}
 else if(kind==='td-'){u.tD--;L(`${u.name} recebe −0/−1 até o fim do turno.`);checkDeaths()}
 else if(kind==='tap'){u.tapped=!u.tapped;L(`${u.tapped?'vira':'desvira'} ${u.name}.`)}
 else if(kind==='hand'){L(`devolve ${u.name} à mão do dono.`);bounce(u);B.sel=null}
 else if(kind==='kill'){L(`destrói ${u.name}.`);destroy(u,null);B.sel=null}
 checkWin();commit()}
async function ptool(kind){const me=ME(),op=1-me;const P=G.p[me];const nm=P.name;const L=t=>log(`${nm} (manual): ${t}`);
 if(kind==='life+'){if(P.leader){healPlayer(ME(),1)}else{P.life++;L(`ganha 1 de vida (${P.life}).`)}}
 else if(kind==='life-'){if(P.leader){hurtPlayer(ME(),1,null)}else{P.life--;L(`perde 1 de vida (${P.life}).`)}}
 else if(kind==='olife+'&&G.p[op].leader){healPlayer(op,1)}
 else if(kind==='olife-'&&G.p[op].leader){hurtPlayer(op,1,null)}
 else if(kind==='olife+'){G.p[op].life++;L(`${G.p[op].name} ganha 1 de vida (${G.p[op].life}).`)}
 else if(kind==='olife-'){G.p[op].life--;L(`${G.p[op].name} perde 1 de vida (${G.p[op].life}).`)}
 else if(kind==='draw'){draw(P);L('compra 1 carta.')}
 else if(kind==='discard'){const d=await chooseCards('Descartar quais cartas?',P.hand,P.hand.length,{min:1});if(!d||!d.length)return;discardCards(me,d);L(`descarta ${d.map(x=>x.name).join(', ')}.`)}
 else if(kind==='search'){const names=[...new Set(P.deck)].sort((a,b)=>a.localeCompare(b,'pt'));const d=await chooseCards('Procurar no deck: escolha 1 carta para a mão (o deck é embaralhado)',names,1,{names:true});if(!d||!d.length)return;const i=P.deck.lastIndexOf(d[0]);P.deck.splice(i,1);shuffle(P.deck);const x=mk(d[0],me);x.loc='hand';P.hand.push(x);L(`procura uma carta no deck e põe na mão.`)}
 else if(kind==='grave'){const names=[...new Set(P.grave)];const d=await chooseCards('Do cemitério para a mão: escolha 1 carta',names,1,{names:true});if(!d||!d.length)return;P.grave.splice(P.grave.lastIndexOf(d[0]),1);const x=mk(d[0],me);x.loc='hand';P.hand.push(x);L(`devolve ${d[0]} do cemitério para a mão.`)}
 else if(kind==='peek'){showOppHand(false);L(`olha a mão de ${G.p[op].name}.`)}
 else if(kind==='odiscard'){const d=await chooseCards(`Escolha a carta que ${G.p[op].name} descarta`,G.p[op].hand,1);if(!d||!d.length)return;discardCards(op,d);L(`faz ${G.p[op].name} descartar ${d[0].name}.`)}
 else if(kind==='shuffle'){shuffle(P.deck);L('embaralha o deck.')}
 else if(kind==='energy+'){P.pool++;L('gera 1 energia neste turno.')}
 checkWin();commit()}
function fakeCard(n,pi){B.fk=B.fk||{};const k=pi+'|'+n;if(!B.fk[k]||!CARDS[n]){if(!CARDS[n])return null;const x=mk(n,pi);x.loc='grave';B.fk[k]=x}const x=B.fk[k];B.fakes=B.fakes||{};B.fakes[x.uid]=x;return x}
function namesHTML(names,pi){return names.map(n=>{const x=fakeCard(n,pi);return x?`<div class="gvc">${frameHTML(x,'fp')}</div>`:`<div>${esc(n)}</div>`}).join('')}
function showGrave(pi){const P=G.p[pi];const ex=P.exiled||[];
 modal(`<h3>Cemitério de ${esc(P.name)} (${P.grave.length})</h3><p class="small muted">Da mais recente para a mais antiga. Passe o mouse para ampliar.</p><div class="pick">${namesHTML(P.grave.slice().reverse(),pi)||'<p class="muted">vazio</p>'}</div>${ex.length?`<details><summary>Fora de jogo (${ex.length})</summary><div class="pick">${namesHTML(ex.slice().reverse(),pi)}</div></details>`:''}<div class="row"><button data-mcancel>Fechar</button></div>`).onclick=e=>{if(e.target.closest('[data-mcancel]'))closeModal()}}
function showUnder(u){modal(`<h3>Sob ${esc(u.name)} (${(u.under||[]).length})</h3><div class="pick">${namesHTML((u.under||[]).slice().reverse(),u.owner)||'<p class="muted">nenhuma</p>'}</div><div class="row"><button data-mcancel>Fechar</button></div>`).onclick=e=>{if(e.target.closest('[data-mcancel]'))closeModal()}}
function pilesHTML(pi){const P=G.p[pi];const n=P.deck.length;const lay=Math.min(4,Math.ceil(n/12));return`<div class="bpiles"><div class="bdeck" title="Monte: ${n} cartas"><span class="lbl">Monte ${n}</span><div class="dstack" style="--lay:${lay}">${n?'<div class="dback"><b>CALAMITAS</b></div>':'<span class="muted small">vazio</span>'}</div></div>${gravePile(pi)}</div>`}
function gravePile(pi){const P=G.p[pi];const top=P.grave[P.grave.length-1];const x=top?fakeCard(top,pi):null;return`<div class="bgrv" data-grave="${pi}" title="Cemitério: clique para ver todas"><span class="lbl">Cemitério ${P.grave.length}</span>${x?frameHTML(x,'fp'):'<span class="muted small">vazio</span>'}</div>`}
function leave(){if(B.unsub){B.unsub();B.unsub=null}if(B.rh){try{B.rh.leave()}catch(e){}B.rh=null}clearInterval(B.timer);closeModal();B.code=null;G=null;B.doc=null;renderLobby()}

/* ---------- eventos ---------- */
document.addEventListener('click',e=>{if(!document.querySelector('#v-partida.on')||!G&&!e.target.closest('#bt'))return;
 if(e.target.closest('#bmodal'))return;
 const tg=e.target.closest('[data-tool]');if(tg){const u=findU(+tg.dataset.uid);if(u)tool(tg.dataset.tool,u);return}
 const av=e.target.closest('#bt [data-avu]');if(av){e.stopPropagation();const u=findU(+av.dataset.avu);if(u)activateFromIcon(u);return}
 const ea=e.target.closest('#bt [data-ena]');if(ea){e.stopPropagation();activateEnergy(+ea.dataset.ena);return}
 const qx=e.target.closest('[data-qx]');if(qx){const u=findU(+qx.dataset.uid);if(u)quickUse(u,+qx.dataset.qx);return}
 const pt=e.target.closest('[data-ptool]');if(pt)return ptool(pt.dataset.ptool);
 const gv=e.target.closest('[data-grave]');if(gv){e.preventDefault();return showGrave(+gv.dataset.grave)}const ud=e.target.closest('[data-under]');if(ud){e.preventDefault();const uu=findU(+ud.dataset.under);if(uu)return showUnder(uu)}
 const ac=e.target.closest('#bt [data-act]');if(ac)return act(ac.dataset.act,ac);
 if(!G||B.view!=='game')return;
 const pl=e.target.closest('[data-player]');if(pl){const s=B.sel,u=s&&findU(s.uid);if(u&&s.type==='unit'&&myTurn()){const t={player:+pl.dataset.player};if(canAttack(u,t))tryAttack(u,t)}return}
 const cd=e.target.closest('#bt [data-uid]');if(cd&&!e.target.closest('details')){const x=findU(+cd.dataset.uid);if(x)return clickCard(x)}
 const ce=e.target.closest('[data-cell]');if(ce){const[r,c]=ce.dataset.cell.split(',').map(Number);return clickCell(r,c)}
 const bs=e.target.closest('[data-base]');if(bs)return clickBase(+bs.dataset.base)});
document.addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('#bDet details.tl'))B.toolsOpen=e.target.open},true);
document.addEventListener('change',e=>{if(e.target.id==='hideChk')B.hide=e.target.checked});
document.addEventListener('mouseover',e=>{if(!G||B.view!=='game')return;const cd=e.target.closest('#bt .bbase [data-uid], #bt .bboard [data-uid], #bt .bhand [data-uid], #bt .docn, #bt .trp, #bt .ec[data-uid]');if(!cd)return;const id=+cd.dataset.uid;if(B.sel&&findU(B.sel.uid))return;if(id!==B.hover){B.hover=id;const el=$('#bDet');if(el)el.innerHTML=detailHTML(findU(id))}});
function enFake(el){const nm=el.dataset.en;const c=CARDS[nm];if(!c)return null;return{uid:-1,name:nm,c,cost:parseCost(c.cost),kw:{},tKw:{},mods:[],owner:+el.dataset.enp,loc:'energy',dmg:0,cnt:0}}
document.addEventListener('pointerover',e=>{if(!G||B.view!=='game')return;const el=e.target.closest&&e.target.closest('#bt .ec[data-en]');if(!el)return;const f=enFake(el);if(!f)return;if(!(B.sel&&findU(B.sel.uid))){const d=$('#bDet');if(d)d.innerHTML=`<h3 class="nh" style="--nc:${NATCOL[f.c.nat]||'#999'}">${esc(f.name)}</h3><p class="line"><b>Recurso</b> · ${esc(f.c.nat)}</p><p class="txt">${CalShared.kwHtml(f.c.h||'')}</p>`}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&B.view==='game'&&B.sel){B.sel=null;render()}});


/* ---------- carta ampliada ao passar o mouse ---------- */
const ZK='calamitas.zoom.v1';
B.zoomOn=lsGet(ZK,true);B.autoPass=!!lsGet(LSAP,false);B.big=!!lsGet('calamitas.bigb',false);if(B.big)document.body.classList.add('bigb');
const AK='calamitas.cardart.v1';B.artOn=lsGet(AK,true);document.documentElement.classList.toggle('arton',B.artOn);
function zoomHTML(u){
 if(hiddenFor(u))return`<div class="zc back"><span>${u.trap?'Carta virada para baixo':'Carta oculta'}</span></div>`;
 return frameHTML(u,'fz')}
let zt=null,zEl=null;
function zoomBox(){let z=$('#bzoom');if(!z){z=document.createElement('div');z.id='bzoom';document.body.appendChild(z)}return z}
function placeZoom(x,y){const z=zoomBox();const r=z.getBoundingClientRect();let L=x+18,T=y-r.height/2;if(L+r.width>innerWidth-8)L=x-r.width-18;if(L<8)L=8;T=Math.max(8,Math.min(T,innerHeight-r.height-8));z.style.left=L+'px';z.style.top=T+'px'}
function showZoom(u,x,y){if(!u)return;const z=zoomBox();z.innerHTML=zoomHTML(u);z.style.display='block';placeZoom(x,y)}
function hideZoom(){clearTimeout(zt);zt=null;zEl=null;const z=$('#bzoom');if(z)z.style.display='none'}
function zoomTarget(t){return t.closest&&t.closest('#bt .bc[data-uid], #bmodal .bc[data-uid], #bt .ec[data-en], #bt .ec[data-uid]')}
function zU(el){return el.dataset.en?enFake(el):(findU(+el.dataset.uid)||(B.fakes&&B.fakes[+el.dataset.uid]))}
document.addEventListener('pointerover',e=>{if(e.pointerType==='touch'||!G||(!B.zoomOn&&!(e.target.closest&&(e.target.closest('#bmodal')||e.target.closest('.bgrv')))))return;const el=zoomTarget(e.target);if(!el){if(zEl)hideZoom();return}if(el===zEl)return;hideZoom();zEl=el;const x=e.clientX,y=e.clientY;zt=setTimeout(()=>showZoom(zU(el),x,y),180)});
document.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const z=$('#bzoom');if(z&&z.style.display==='block'){if(!zoomTarget(e.target))hideZoom();else placeZoom(e.clientX,e.clientY)}});
document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'){hideZoom();return}const el=zoomTarget(e.target);if(!el||!G)return;const x=e.clientX,y=e.clientY;zt=setTimeout(()=>{showZoom(zU(el),x,y);setTimeout(hideZoom,3500)},450)},true);
document.addEventListener('pointerup',e=>{if(e.pointerType==='touch')clearTimeout(zt)},true);
document.addEventListener('scroll',hideZoom,{passive:true});
document.addEventListener('input',e=>{if(e.target.id!=='fieldDk')return;const v=+e.target.value;const bb=$('#bt .bboard.fld');if(bb)bb.style.setProperty('--fdk',(v/100).toFixed(2));const l=$('#fieldDkV');if(l)l.textContent=v+'%'});
document.addEventListener('change',e=>{if(e.target.id==='apChk'){B.autoPass=e.target.checked;lsSet(LSAP,B.autoPass);return}if(e.target.id==='zoomChk'){B.zoomOn=e.target.checked;lsSet(ZK,B.zoomOn);if(!B.zoomOn)hideZoom()}
 if(e.target.id==='fieldDk'){B.fieldDk=+e.target.value;lsSet(FK,B.fieldDk)}
 if(e.target.id==='artChk'){B.artOn=e.target.checked;lsSet(AK,B.artOn);document.documentElement.classList.toggle('arton',B.artOn);if(G)render()}});


/* ===== v0.6.21: animações, sons, mão em leque, arrastar e seta de alvo ===== */
const SNDK='calamitas.snd.v1';B.snd=lsGet(SNDK,true);
let AC=null;function ac(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){AC=null}}if(AC&&AC.state==='suspended')AC.resume().catch(()=>{});return AC}
addEventListener('pointerdown',()=>{if(B.snd)ac()},{capture:true});
function tone(f,d,type,vol,f2,dl){const c=ac();if(!c)return;const t0=c.currentTime+(dl||0);const o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t0);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+d);g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(vol,t0+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t0+d);o.connect(g).connect(c.destination);o.start(t0);o.stop(t0+d+0.02)}
function noise(d,vol,ff,dl,hp){const c=ac();if(!c)return;const t0=c.currentTime+(dl||0);const n=Math.floor(c.sampleRate*d);const bf=c.createBuffer(1,n,c.sampleRate);const ch=bf.getChannelData(0);for(let i=0;i<n;i++)ch[i]=(Math.random()*2-1)*(1-i/n);const s=c.createBufferSource();s.buffer=bf;const fl=c.createBiquadFilter();fl.type=hp?'highpass':'lowpass';fl.frequency.value=ff;const g=c.createGain();g.gain.value=vol;s.connect(fl).connect(g).connect(c.destination);s.start(t0)}
const SFX={attack:()=>{noise(.16,.35,2500,0,true);tone(110,.18,'sine',.5,45,.13)},
 hit:()=>{tone(170,.12,'square',.08,80);noise(.08,.25,900)},
 heal:()=>{tone(520,.14,'sine',.12,780);tone(780,.18,'sine',.08,1040,.08)},
 death:()=>{tone(240,.55,'sawtooth',.09,55);noise(.45,.18,500)},
 play:()=>{noise(.07,.18,4000,0,true);tone(260,.1,'triangle',.18,380)},
 draw:()=>noise(.11,.14,5000,0,true),
 turn:()=>{tone(660,.16,'sine',.12);tone(990,.3,'sine',.1,null,.13)},
 trap:()=>{tone(1300,.09,'square',.07,350);noise(.22,.25,1400,.05)}};
const sfxT={};function sfx(k,dl){if(!B.snd||!SFX[k])return;const now=performance.now();if(sfxT[k]&&now-sfxT[k]<90)return;sfxT[k]=now;const go=()=>{try{SFX[k]()}catch(e){}};dl?setTimeout(go,dl):go()}
function fxEl(uid){return document.querySelector(`#bt .bboard [data-uid="${uid}"],#bt .bbase [data-uid="${uid}"]`)}
function fxSnap(){if(!G)return null;const m={};for(const p of[0,1])for(const u of inPlay(p)){if(u.uid==null)continue;const el=fxEl(u.uid);m[u.uid]={dmg:u.dmg||0,loc:u.loc,el:el?el.outerHTML:null,rect:el?el.getBoundingClientRect():null}}
 const me=ME();return{code:B.code,m,fx:G.fx?G.fx.n:0,fxd:G.fx,turn:G.turn,turnNo:G.turnNo,traps:(G.traps||[]).length,hand:me>=0&&G.p[me]?G.p[me].hand.length:0,trapRect:null}}
function floatNum(el,txt,cls,dl){if(!el)return;const r=el.getBoundingClientRect();const d=document.createElement('div');d.className='fxnum '+cls;d.textContent=txt;d.style.left=(r.left+r.width/2)+'px';d.style.top=(r.top+r.height*0.35)+'px';d.style.animationDelay=(dl||0)+'ms';document.body.appendChild(d);setTimeout(()=>d.remove(),1400+(dl||0))}
function ghost(p,dl){if(!p||!p.el||!p.rect)return;const w=document.createElement('div');w.className='fxghost';w.innerHTML=p.el;w.style.left=p.rect.left+'px';w.style.top=p.rect.top+'px';w.style.width=p.rect.width+'px';w.style.height=p.rect.height+'px';w.style.animationDelay=(dl||0)+'ms';document.body.appendChild(w);setTimeout(()=>w.remove(),900+(dl||0))}
function fxRun(a,b){if(!a||!b||a.code!==b.code||!B.anim)return;let dl=0;
 if(b.fx&&b.fx!==a.fx&&b.fxd){const f=b.fxd;const ae=fxEl(f.a);const tr=f.t!=null?fxEl(f.t):document.querySelector(`#bt [data-player="${f.p}"]`);const pa=a.m[f.a];
  const from=ae?ae.getBoundingClientRect():(pa&&pa.rect);const to=tr?tr.getBoundingClientRect():(f.t!=null&&a.m[f.t]&&a.m[f.t].rect);
  if(from&&to){const dx=(to.left+to.width/2)-(from.left+from.width/2),dy=(to.top+to.height/2)-(from.top+from.height/2);const k=0.62;
   if(ae&&ae.animate)ae.animate([{transform:'translate(0,0)',zIndex:20},{transform:`translate(${dx*k}px,${dy*k}px) scale(1.08)`,offset:.45,zIndex:20},{transform:'translate(0,0)',zIndex:20}],{duration:520,easing:'cubic-bezier(.3,.7,.4,1)'});
   if(tr&&tr.animate)tr.animate([{transform:'translate(0,0)'},{transform:'translate(0,0)',offset:.4},{transform:'translate(4px,-2px)',offset:.5},{transform:'translate(-4px,2px)',offset:.62},{transform:'translate(2px,0)',offset:.75},{transform:'translate(0,0)'}],{duration:520})}
  sfx('attack');dl=260}
 let hurt=0,heal=0,died=0;
 for(const id in a.m){const p=a.m[id],q=b.m[id];if(!q||q.loc==='grave'){if(p.loc!=='hand'){ghost(p,dl+120);died++}continue}
  const el=fxEl(id);if(q.dmg>p.dmg){floatNum(el,'-'+(q.dmg-p.dmg),'dmg',dl);hurt++}else if(q.dmg<p.dmg){floatNum(el,'+'+(p.dmg-q.dmg),'heal',dl);heal++}}
 let entered=0;for(const id in b.m)if(!a.m[id]){const el=fxEl(id);if(el){el.classList.add('fxin');entered++}}
 if(hurt)sfx('hit',dl);if(heal)sfx('heal',dl);if(died)sfx('death',dl+150);if(entered&&b.fx===a.fx)sfx('play');
 if(b.traps<a.traps)sfx('trap');if(b.turn!==a.turn)sfx('turn',dl+200);else if(b.hand>a.hand)sfx('draw')}
/* mão em leque: distribui e sobrepõe as cartas quando não cabem */
function fanHand(){const h=document.querySelector('#bt .bhand');if(!h)return;const cs=[...h.querySelectorAll(':scope > .bc')];const n=cs.length;if(!n)return;h.classList.add('fan');
 const W=h.clientWidth-16,cw=cs[0].offsetWidth||108;const need=n*cw+(n-1)*6;const ov=need>W&&n>1?Math.min(cw*0.62,(need-W)/(n-1)+6):0;
 cs.forEach((c,i)=>{const t=n>1?(i-(n-1)/2)/((n-1)/2):0;c.style.setProperty('--rot',(t*Math.min(10,n*1.2)).toFixed(2)+'deg');c.style.setProperty('--dy',(Math.abs(t)*Math.min(14,n*1.6)).toFixed(1)+'px');c.style.marginLeft=i&&ov?(-ov)+'px':'';c.style.zIndex=i+1})}
addEventListener('resize',()=>{try{fanHand()}catch(e){}});
B.anim=lsGet('calamitas.anim.v1',true);
let FXP=null;const _render0=render;render=function(){_render0.apply(this,arguments);try{fanHand()}catch(e){}let b=null;try{b=fxSnap();fxRun(FXP,b)}catch(e){console.warn(e)}FXP=b;try{arrowSync()}catch(e){}};
/* seta de alvo e arrastar cartas da mão */
const ARWD=document.createElement('div');ARWD.innerHTML='<svg id="fxarrow" xmlns="http://www.w3.org/2000/svg"><defs><marker id="fxah" markerWidth="5" markerHeight="5" refX="2.6" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill="#ffcf4a"/></marker></defs><path class="fxap" d="M0,0" stroke="#ffcf4a" stroke-width="6" fill="none" stroke-linecap="round" marker-end="url(#fxah)" opacity=".9"/></svg>';const ARW=ARWD.firstChild;
document.body.appendChild(ARW);let MX=-1,MY=-1;
function selEl(){const s=B.sel;if(!s||!G)return null;if(s.type==='hand'){const u=findU(s.uid);const k=u&&!s.mode&&needsTarget(u);if(!k||k==='place')return null;return document.querySelector(`#bt .bhand [data-uid="${s.uid}"]`)}if(!['unit','ability'].includes(s.type))return null;return fxEl(s.uid)}
function arrowSync(){const el=selEl();const p=ARW.querySelector('.fxap');if(!el||MX<0||DR){ARW.style.display='none';return}const r=el.getBoundingClientRect();const x0=r.left+r.width/2,y0=r.top+r.height/2;const dx=MX-x0,dy=MY-y0;if(Math.hypot(dx,dy)<30){ARW.style.display='none';return}
 const cx=(x0+MX)/2-dy*0.18,cy=(y0+MY)/2+dx*0.18;p.setAttribute('d',`M${x0},${y0} Q${cx},${cy} ${MX},${MY}`);ARW.style.display='block'}
let DR=null,eatClick=false;
document.addEventListener('mousemove',e=>{MX=e.clientX;MY=e.clientY;if(DR){const d=Math.hypot(e.clientX-DR.x,e.clientY-DR.y);if(!DR.on&&d>10){DR.on=true;const g=DR.el.cloneNode(true);g.classList.add('fxdrag');g.style.width=DR.el.offsetWidth+'px';g.style.height=DR.el.offsetHeight+'px';document.body.appendChild(g);DR.g=g;DR.el.classList.add('fxsrc');hideZoom();const u=findU(DR.uid);if(u&&!(B.sel&&B.sel.uid===DR.uid))clickCard(u)}
  if(DR.on&&DR.g){DR.g.style.left=(e.clientX-DR.g.offsetWidth/2)+'px';DR.g.style.top=(e.clientY-DR.g.offsetHeight*0.6)+'px'}}arrowSync()},{passive:true});
document.addEventListener('mousedown',e=>{if(e.button!==0||!G||B.view!=='game'||ME()<0)return;const c=e.target.closest('#bt .bhand > .bc[data-uid]');if(!c)return;DR={uid:+c.dataset.uid,el:c,x:e.clientX,y:e.clientY,on:false}});
document.addEventListener('mouseup',e=>{const d=DR;DR=null;if(!d||!d.on)return;if(d.g)d.g.remove();d.el.classList.remove('fxsrc');
 const t=document.elementFromPoint(e.clientX,e.clientY);const drop=t&&t.closest('#bt [data-cell], #bt [data-base], #bt .bboard [data-uid], #bt .bbase [data-uid], #bt [data-player]');
 if(drop&&!document.querySelector('#bmodal .row, #bmodal .pick')&&B.sel&&B.sel.uid===d.uid)drop.click();eatClick=true;setTimeout(()=>{eatClick=false},60);arrowSync()});
document.addEventListener('click',e=>{if(eatClick){eatClick=false;e.stopPropagation();e.preventDefault()}},true);
document.addEventListener('change',e=>{if(e.target.id==='sndChk'){B.snd=e.target.checked;lsSet(SNDK,B.snd);if(B.snd){ac();sfx('play')}}if(e.target.id==='animChk'){B.anim=e.target.checked;lsSet('calamitas.anim.v1',B.anim)}});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('fsm')){document.body.classList.remove('fsm');try{if(G)render()}catch(e){}}});
window.trapMatchesDbg=trapMatches;window.__calDebug={playAt,askTraps,commit:()=>commit(),tryAttack,resolveResp,respOptions,startAttack,respPlayHand,afterMove,setDefense,pushResp,findU,askTraps,peekHand,me:()=>ME(),act,manualAuto,clickCard,B};
addEventListener('calamitas-art',()=>{try{if(G)render()}catch(e){}});
window.CalBattle={show(){if(!window.CalShared||!CalShared.D()){setTimeout(()=>this.show(),300);return}init();if(B.view==='lobby')renderLobby()}};
}

/* v0.6.20: texto das cartas se ajusta ao espaço (diminui a letra antes de cortar) */
(function(){const MIN={fp:7,fz:10.5};let q=false;
 function fit(){q=false;document.querySelectorAll('.bc.fr .ftx:not([data-fit])').forEach(el=>{const card=el.closest('.bc.fr');const mode=card.classList.contains('fz')?'fz':card.classList.contains('fp')?'fp':null;if(!mode||!el.clientHeight)return;el.dataset.fit='1';el.style.fontSize='';let f=parseFloat(getComputedStyle(el).fontSize);const mn=MIN[mode];
  while(el.scrollHeight>el.clientHeight+1&&f>mn){f=Math.max(mn,f-0.5);el.style.fontSize=f+'px';el.style.lineHeight='1.15'}
  card.classList.toggle('ftcut',el.scrollHeight>el.clientHeight+1)})}
 new MutationObserver(()=>{if(!q){q=true;requestAnimationFrame(fit)}}).observe(document.body,{childList:true,subtree:true});})();
