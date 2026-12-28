// ===== Calamitas 0.5 — motor de regras (sem DOM), versão para partida online entre dois jogadores =====
const ROWS=4, COLS=5;
const vanRow=p=>p===0?2:1, rearRow=p=>p===0?3:0;
const ownRows=p=>[vanRow(p),rearRow(p)];
const ORTH=[[1,0],[-1,0],[0,1],[0,-1]];
let G=null, UID=1;
const OPT={adj:'orth',baseDiscount:true,draw:'first1',noSick:false,voar:'rev',grupoLarva:true};
// Alcance: até 2 casas em linha reta (frente, trás ou lados) ou 1 na diagonal
function alcReach(dr,dc){return(dr===0&&dc>=1&&dc<=2)||(dc===0&&dr>=1&&dr<=2)||(dr===1&&dc===1)}
function meleeReach(dr,dc){return OPT.adj==='col'?(dc===0&&dr===1):OPT.adj==='orth'?(dr+dc===1):(dr<=1&&dc<=1)}

function parseCost(s){let R=0,D=0;if(!s||s==='-'||s==='None')return{R,D};for(const part of String(s).split(';')){const m=part.trim().match(/^(\d*)([RD])$/);if(m){const n=+(m[1]||1);if(m[2]==='R')R+=n;else D+=n}}return{R,D}}
function kwOf(c){const t=(c.h||'').toLowerCase().replace(/\(adulto:[^)]*\)/,'');const num=re=>{const m=t.match(re);return m?+m[1]:0};const inim=t.match(/inimigo (\S+) (\d)/);
 return{voar:c.t!=='Modificação'&&/(^|[.;]\s*)voar\b/.test(t),pairar:/(^|[.;]\s*)pairar\b/.test(t),interceptar:/interceptar/.test(t)&&(c.t==='Unidade'||c.t==='Construção'),alcance:/longo alcance/.test(t)?0:(/\balcance\b/.test(t)&&c.t==='Unidade'?(num(/alcance (\d)/)||1):0),longo:/longo alcance/.test(t)&&c.t==='Unidade',antecip:/antecipa/.test(t)&&c.t==='Unidade',inic:/iniciativa/.test(t)&&c.t!=='Tática',escudo:num(/escudo (\d)/),
 veneno:num(/veneno (\d)/),atropelar:/^atropelar|; ?atropelar/.test(t),sangue:/sangue na [áa]gua/.test(t),aquatico:/aqu[áa]tico/.test(t),rasante:/rasante|mobilidade/.test(t),
 tocaia:/tocaia/.test(t),segundo:/segundo f[ôo]lego/.test(t),contra:/contra[- ]ataque/.test(t)?(num(/contra[- ]ataque (\d)/)||2):0,defensor:/defensor/.test(t)&&c.t==='Unidade',cerco:/cerco/.test(t)&&c.t!=='Tática'?(num(/cerco (\d)/)||1):0,
 ecdise:/ecdise/.test(t),barreira:/barreira/.test(t)&&c.t==='Construção',onboard:/pode ser colocada no (tabuleiro|campo de batalha)/.test(t),rebanho:/(^|[.;]\s*)rebanho\b/.test(t)&&c.t==='Unidade',escapista:(t.match(/escapista (\d*[rd])/)||[])[1]||'',antiaereo:/anti-?a[ée]reo/.test(t),
 agua:/(^|,\s*)Água\b/.test(c.cat||'')||/conta como uma carta [áa]gua/.test(t),unico:/^único/.test(t)||/herói/i.test(c.cat||''),
 provocar:/provocar/.test(t),camuflagem:/camuflagem/.test(t)&&c.t==='Unidade',multi:/multi-?ataque/.test(t)&&c.t==='Unidade',critico:/golpe cr[íi]tico/.test(t)?(num(/golpe cr[íi]tico (\d)/)||2):0,
 frenetico:/fren[ée]tico/.test(t),furia:num(/f[úu]ria (\d)/),inimigo:inim?{k:inim[1].replace(/[;.,]/g,''),n:+inim[2]}:null,sabotador:/sabotador/.test(t),necro:/necr[óo]fago/.test(t),mergulho:num(/mergulho (\d)/),infiltrador:/infiltrador/.test(t)&&c.t==='Unidade',sniper:/^sniper|; ?sniper/.test(t)&&c.t==='Unidade',
 regen:num(/regenerar (\d)/),prevenir:num(/prevenir (\d)/),orbital:/(^|[.;]\s*)orbital\b/.test(t)&&c.t!=='Tática',sessil:/s[ée]ssil/.test(t),eclosao:num(/eclos[ãa]o (\d)/),tinta:/\btinta\b/.test(t)&&c.t==='Unidade',guarda:num(/guarda (\d)/),move2:/pode se mover at[ée] 2 casas/.test(t),
 cardume:/(^|[.;]\s*)cardume\b/.test(t)&&c.t==='Unidade',ecto:c.t==='Unidade'?((t.match(/ectotermia (\+1\/\+1|\+1 de movimento|recuperar \d)/)||[])[1]||''):'',instavel:c.t==='Unidade'?((t.match(/(?:^|[.;]\s*)inst[áa]vel ([^.;]+)/)||[])[1]||'').trim():'',alfa:/(^|[.;]\s*)alfa\b/.test(t)&&c.t==='Unidade',meta:c.t==='Unidade'?num(/metamorfose (\d)/):0,teia:/(^|[.;]\s*)teia\b/.test(t)&&c.t==='Unidade',vibracao:/vibra[çc][ãa]o/.test(t)&&c.t==='Unidade',
 sombras:/não pode ser alvo de habilidades, táticas/.test(t),pinned:/não pode se mover/.test(t)&&c.t==='Unidade'&&/^grupo; não pode se mover/.test(t)}}
function totalCost(c){const k=parseCost(c.cost);return k.R+k.D}
function mk(name,owner){const c=CARDS[name];return{uid:UID++,name,c,owner,kw:kwOf(c),cost:parseCost(c.cost),dmg:0,cnt:0,tA:0,tD:0,buffs:[],mods:[],eggs:0,
 fresh:true,moved:false,attacked:false,tapped:false,hidden:false,loc:null,r:-1,col:-1,defUsed:false,sfUsed:false,tintaUsed:false,noAttackUntil:0,doomed:false,tKw:{}}}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function log(s){G.log.push(s);if(G.log.length>400)G.log.splice(0,G.log.length-400);if(G.onLog)G.onLog(s)}
function token(name,owner,a,d,extra){CARDS[name]=CARDS[name]||Object.assign({n:name,cost:'-',t:'Unidade',cl:'',cat:'Ficha',a,d,h:'',nat:G.p[owner].nat},extra||{});return mk(name,owner)}

function newGame(specs,first){UID=1;
 const mkP=(spec)=>{const nat=spec.nat,name=spec.name;const deck=[];for(const[n,q]of Object.entries(spec.cards))if(CARDS[n])for(let i=0;i<q;i++)deck.push(n);
  return{name,nat,life:30,deck:shuffle(deck),hand:[],grave:[],base:[],energy:[],docs:[],pool:0,actions:5,energyPlayed:false,playedUnit:false,deaths:0,blockType:null,blockUntil:0}};
 G={p:[mkP(specs[0]),mkP(specs[1])],board:Array.from({length:ROWS},()=>Array(COLS).fill(null)),turn:first,first,turnNo:0,log:[],over:null,onLog:null,deathsThisTurn:0};
 specs.forEach((sp,i)=>{const lc=sp.leaderCard;if(!lc)return;CARDS[lc.n]=Object.assign({},lc,{t:'Unidade',cost:'-',lead:true});const x=mk(lc.n,i);x.isLeader=true;x.fresh=false;x.loc='base';G.p[i].base.push(x);G.p[i].leader=x.uid});
 for(const P of G.p)for(let i=0;i<6;i++)draw(P);
 return G}
function draw(P){if(!P.deck.length){P.decked=(P.decked||0)+1;log(`${P.name}: deck vazio, sem compra (${P.decked} de dano).`);hurtPlayer(G.p.indexOf(P),P.decked,null);return null}const u=mk(P.deck.pop(),G.p.indexOf(P));u.loc='hand';P.hand.push(u);return u}
function drawN(p,n){for(let i=0;i<n;i++)draw(G.p[p])}
function mulligan(pi,uids){const P=G.p[pi];const out=P.hand.filter(u=>uids.includes(u.uid));P.hand=P.hand.filter(u=>!uids.includes(u.uid));
 for(let i=0;i<out.length;i++)draw(P);for(const u of out)P.deck.push(u.name);shuffle(P.deck);if(out.length)log(`${P.name} trocou ${out.length} carta(s).`)}

// ----- consultas -----
const cell=(r,c)=>(r>=0&&r<ROWS&&c>=0&&c<COLS)?G.board[r][c]:undefined;
function boardCards(p){const o=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const x=G.board[r][c];if(x&&(p===undefined||x.owner===p))o.push(x)}return o}
function inPlay(p){return[...boardCards(p),...G.p[p].base]}
const units=p=>inPlay(p).filter(u=>u.c.t==='Unidade');
const isUnit=u=>u&&u.c&&u.c.t==='Unidade';
function leaderOf(p){const P=G.p[p];if(!P||!P.leader)return null;return[...P.base,...G.board.flat().filter(Boolean)].find(x=>x.uid===P.leader&&x.owner===p)||null}
function lifeOf(p){const P=G.p[p];if(P.leader){const L=leaderOf(p);return L?Math.max(0,dfn(L)-L.dmg):0}return P.life}
function leaderMoves(u){return/pode sair da base/i.test(u.c.h||'')}
function leaderOkFor(card){return!/destrua|controle|devolva|m[ãa]o d|c[óo]pia|sacrifique|remova do jogo|n[ãa]o l[íi]der/i.test((card&&card.c&&card.c.h)||'')}
function leaderKw(u,k){if(!u||!u.c||u.isLeader)return false;const L=leaderOf(u.owner);if(!L)return false;
 if(L.name==='Rainha Mãe'&&k==='atropelar'&&isUnit(u)&&u.c.nat==='Insetos')return true;
 if(L.name==='Karkharos, o Rei-Tubarão'&&k==='sangue'&&isUnit(u)&&u.c.nat==='Peixes')return true;return false}
function leaderStat(u,k){if(!u||!u.c||u.isLeader)return 0;const L=leaderOf(u.owner);if(!L)return 0;
 if(k==='a'&&L.name==='Rainha Mãe'&&isUnit(u)&&u.c.nat==='Insetos')return 1;
 if(k==='a'&&L.name==='Oduru, o Mandril Rubro'&&isUnit(u)&&u.c.nat==='Mamíferos'&&u.loc==='board'&&L.loc==='board'&&Math.abs(u.r-L.r)+Math.abs(u.col-L.col)===1)return 1;
 if(k==='d'&&L.name==='Brakkar, Rei-Pinça de Tongata'&&u.c.t==='Construção')return 2;
 if(k==='a'&&L.name==='Zhorra, Capitã dos Nadadores'&&isUnit(u)&&u.c.nat==='Crustáceos'&&(hasK(u,'antecip')||hasK(u,'rasante')))return 1;return 0}
const alive=u=>u&&(u.loc==='board'||u.loc==='base');
const hasDoc=(p,n)=>G.p[p].docs.some(d=>d.name===n);
const anyDoc=n=>hasDoc(0,n)||hasDoc(1,n);
const hasCons=(p,n)=>inPlay(p).some(x=>x.name===n);
const hasK=(u,k)=>!kwOffK(u,k)&&!!(u.kw[k]||u.tKw[k]||(u.instKw&&u.instKw[k])||u.mods.some(m=>m.kw&&m.kw[k])||kwTimed(u,k)||(G&&G.p&&leaderKw(u,k)));
const kwOffK=(u,k)=>!!(u.kwNo&&u.kwNo.some(e=>e.k===k&&e.exp>=G.turnNo));const kwTimed=(u,k)=>(u.kwT||[]).filter(e=>e.k===k&&e.exp>=G.turnNo).reduce((m,e)=>Math.max(m,+e.v||1),0);
const kwN=(u,k)=>kwOffK(u,k)?0:Math.max(+u.kw[k]||0,...u.mods.map(m=>m.kw&&+m.kw[k]||0),+u.tKw[k]||0,kwTimed(u,k));
function isWarm(u){if(!u||!u.kw||!u.kw.ecto)return false;if((u.sunT||0)>=G.turnNo)return true;return!!u.warm&&!u.moved&&!u.attacked}
function isPresa(u){if(!u||!isUnit(u))return false;return(u.noMoveUntil||0)>=G.turnNo||((G.p[u.owner].webT||0)>=G.turnNo&&!hasK(u,'voar'))}
const SOCIAL=['Formicus','Apus','Waspus','Termitus'];
function hasRainha(p){return inPlay(p).some(x=>isUnit(x)&&/rainha/i.test(x.c.cat||''))}
function hasGado(p){return inPlay(p).some(x=>isUnit(x)&&/\bgado\b/i.test(x.c.cat||''))}
function casteOf(u){if(!u||!u.c||u.c.nat!=='Insetos'||!SOCIAL.includes(u.c.cl))return'';const c=u.c.cat||'';return/oper[áa]ria/i.test(c)?'op':/soldado/i.test(c)?'sol':/rainha/i.test(c)?'rai':''}
function alfaOn(u){return inPlay(u.owner).some(x=>x!==u&&isUnit(x)&&x.kw&&x.kw.alfa&&x.c.cl&&x.c.cl===u.c.cl)}
function adultCard(c){const h=c.h||'';const m=h.match(/metamorfose (\d)\s*\(adulto:\s*(\d+)\/(\d+)(?:;\s*([^)]*))?\)/i);if(!m)return null;const ad=(m[4]||'').trim();
 let rest=h.replace(m[0],'').replace(/^[\s.;]+/,'').replace(/[\s;]+$/,'').trim();const heads=ad.split(/;\s*/).map(x=>x.split(' ')[0].toLowerCase()).filter(Boolean);
 rest=rest.split(/(?<=[.;])\s*/).filter(x=>{const t=x.trim().toLowerCase().replace(/[.;]$/,'');if(!t)return false;if(x.includes(':'))return true;return!Object.values(KWL).concat(['golpe crítico','metamorfose']).some(k=>t.startsWith(k.toLowerCase()))}).join(' ').replace(/[;\s]+$/,'').trim();
 return Object.assign({},c,{a:+m[2],d:+m[3],h:[ad,rest].filter(Boolean).join('. '),adultOf:c.n})}
function becomeAdult(u){const nc=adultCard(u.c);if(!nc)return;u.c=nc;u.kw=kwOf(nc);u.adult=true;if((leaderOf(u.owner)&&leaderOf(u.owner).name==='Tchala, Mãe da Lagoa')){u.tKw.atropelar=true}log(`Metamorfose: ${u.name} vira adulto (${nc.a}/${nc.d}${nc.h?', '+nc.h:''}).`)}
function hasAgua(p){return !!G.p[p].aguaTurn||G.p[p].energy.some(e=>e.agua)||G.p[p].docs.some(d=>d.kw.agua)||inPlay(p).some(x=>x.kw.agua)}
function hasSangue(u){return u.kw.sangue||u.mods.some(m=>m.kw&&m.kw.sangue)||leaderKw(u,'sangue')||(u.c.cl==='Characus'&&inPlay(u.owner).some(x=>x.name==='Piranha Rainha'&&x!==u))}
function hasAtrop(u){return hasK(u,'atropelar')||(hasDoc(u.owner,'Frenesi Alimentar')&&hasSangue(u))}
const hasCerco=u=>hasK(u,'cerco');
function canBeTargetedBy(t,p){if(t.owner!==p&&t.kw&&t.kw.orbital)return false;if(t.owner!==p&&(t.invisT||0)>=G.turnNo)return false;return!(t.owner!==p&&t.kw.sombras)}
function buffSum(u,k){return u.buffs.reduce((s,b)=>s+(b[k]||0),0)}
function atk(u){let a=(u.c.a||0)+u.cnt+(u.pA||0)+u.tA+buffSum(u,'a')+leaderStat(u,'a')-(heldByHoppu(u)?1:0);for(const m of u.mods)a+=m.a||0;if(u.name==='Casamata')a+=(u.held||[]).length;
 if(isUnit(u)){const p=u.owner,nat=u.c.nat;
  if(u.kw.aquatico&&hasAgua(p))a+=1+(hasDoc(p,'Maré Alta')?1:0);
  if(nat==='Crustáceos'){if(hasCons(p,'Forja de Quitina')&&totalCost(u.c)>=2)a+=1;if(inPlay(p).some(x=>x.name==='Marechal das Pinças'&&x!==u))a+=1}
  if(hasDoc(p,'Frenesi Alimentar')&&hasSangue(u))a+=1;
  if(nat==='Mamíferos'&&hasCons(p,'Totem Força'))a+=1;
  if(u.name==='Faminto do Abismo')a+=Math.min(3,Math.max(0,5-G.p[1-p].hand.length));
  if(u.kw.rebanho)a+=units(p).filter(x=>x.name===u.name&&x!==u&&x.loc==='board').length;
  if(u.name==='Formiga Soldado')a+=units(p).filter(x=>x.c.cl==='Formicus'&&x!==u&&x.loc==='board').length;
  if(nat==='Insetos'&&hasDoc(p,'Horda Devastadora'))a+=Math.min(2,units(p).filter(x=>x.c.nat==='Insetos'&&x!==u).length);
  if(u.c.cl==='Droide'&&hasCons(p,'Torre Overboost'))a+=1;
  if(nat==='Mutantes'&&u.mods.length&&hasDoc(p,'Evolução Forçada'))a+=1;
  if(alfaOn(u))a+=1;
  if(u.eggs>0&&(leaderOf(1-p)&&leaderOf(1-p).name==='Ichnea, a Mãe Parasitoide'))a-=1;
  if(isPresa(u)&&(leaderOf(1-p)&&leaderOf(1-p).name==='Araneia, a Tecelã-Mãe'))a-=1;
  if(u.kw.cardume&&u.loc==='board'&&orthAdjUnits(u,p).some(x=>x!==u&&x.kw&&x.kw.cardume))a+=1;
  if(u.kw.ecto==='+1/+1'&&isWarm(u))a+=1;
  {const cs=casteOf(u);if(cs==='sol'&&hasRainha(p))a+=1;if(cs==='op'&&hasGado(p))a+=1}
  if(hasK(u,'voar')&&hasDoc(p,'Céu Dominado')&&G.turn===p)a+=1;
  if(nat==='Crustáceos'&&kwN(u,'escudo')>0&&hasDoc(p,'Disciplina da Carapaça'))a+=1;
  if(nat!=='Répteis'&&anyDoc('Seca Prolongada'))a-=1;
  if(u.name==='Coletor de Ossos')a+=G.deathsThisTurn}
 return Math.max(0,a)}
function dfn(u){let d=(u.c.d||0)+u.cnt+(u.pD||0)+u.tD+buffSum(u,'d')+leaderStat(u,'d')-(heldByHoppu(u)?1:0);for(const m of u.mods)d+=m.d||0;
 if(isUnit(u)){const p=u.owner,nat=u.c.nat;
  if(u.kw.aquatico&&hasAgua(p))d+=1;
  if(nat==='Mamíferos'&&hasCons(p,'Totem Proteção'))d+=1;
  if(u.kw.ecto==='+1/+1'&&isWarm(u))d+=1;
  if(u.kw.cardume&&hasDoc(p,'Lei do Cardume')&&u.loc==='board'&&orthAdjUnits(u,p).some(x=>x!==u&&x.kw&&x.kw.cardume))d+=1;
  if(u.name==='Faminto do Abismo')d+=Math.min(3,Math.max(0,5-G.p[1-p].hand.length));
  if(u.kw.rebanho)d+=units(p).filter(x=>x.name===u.name&&x!==u&&x.loc==='board').length;
  if(nat==='Répteis'&&hasDoc(p,'Bênção dos Tartus'))d+=1;
  if(/soldado/i.test(u.c.cat||'')&&hasDoc(p,'Lei Marcial'))d+=1;
  if(nat==='Mutantes'&&u.mods.length&&hasDoc(p,'Evolução Forçada'))d+=1;
  if(nat==='Mamíferos'&&orthAdjUnits(u,p).some(x=>x.name==='Nandi, a Elefante Matriarca'))d+=2;
  if(nat==='Peixes'&&inPlay(p).some(x=>x.name==='Thalassor, o Guardião de Atlântida'&&x!==u))d+=1;
  if(u.name==='Ermitão Fortaleza')d+=inPlay(p).filter(x=>x.c.t==='Construção').length;
  if(u.loc==='board')for(const[dr,dc]of ORTH){const x=cell(u.r+dr,u.col+dc);if(x&&x.owner===p&&x.name==='Bastião de Cracas')d+=1}
  if((u.c.cl==='Gastrus'||u.c.cl==='Bivalvus')&&hasDoc(p,'Hierarquia dos Oito')&&units(p).some(x=>x.c.cl==='Cefalus'))d+=2;
  if(nat==='Mutantes'&&totalCost(u.c)>0&&parseCost(u.c.cost).R>0&&G.p[p].energy.some(e=>e.name==='Veio de Urânio'))d+=1}
 return d}
const remaining=u=>dfn(u)-u.dmg;
function energyAvail(p){const P=G.p[p];if(P.noEnT===G.turnNo)return 0;return P.pool+P.energy.filter(e=>!e.tapped).reduce((s,e)=>s+e.gen,0)}
function canAffordK(p,k){return k.R<=energyAvail(p)&&k.D<=G.p[p].hand.length-1}
function baseCost(u){const k={R:u.cost.R,D:u.cost.D};if(OPT.baseDiscount&&u.c.t==='Unidade'&&k.R>0)k.R--;k.R+=taxR(u.owner,u);return k}
function isNecro(u){return!!(u&&u.kw&&u.kw.necro)}
function necroShort(p,k){return Math.max(0,k.R-energyAvail(p))+Math.max(0,k.D-(G.p[p].hand.length-1))}
// Necrófago: cada carta do cemitério removida do jogo paga 1 ponto de custo (R primeiro, depois D)
function necroK(p,u,k,n){const g=G.p[p].grave.length;n=Math.max(0,Math.min(n,g,k.R+k.D));const r=Math.min(n,k.R);return{k:{R:k.R-r,D:k.D-(n-r)},n}}
function canAfford(p,u){const k=effCost(p,u);if(canAffordK(p,k)||(u.c.t==='Unidade'&&canAffordK(p,baseCost(u))))return true;if(isNecro(u)){const g=G.p[p].grave.length;return necroShort(p,k)<=g||(u.c.t==='Unidade'&&necroShort(p,baseCost(u))<=g)}return false}
// custo com descontos de Líder (Kasai, Vexa, Ixaru)
function roundNo(){return Math.ceil((G.turnNo||1)/2)}
function effCost(p,u){const k={R:u.cost.R+taxR(p,u),D:u.cost.D};const L=leaderOf(p);const P=G.p[p];
 if(u.c.t==='Modificação'&&hasDoc(p,'Pesquisa e Desenvolvimento')&&P.pdT!==G.turnNo&&k.R>0)k.R--;
 if(u.c.t==='Reação'&&hasCons(p,'Templo da Lua')&&P.tlR!==roundNo()&&k.R>0)k.R--;
 if(u.c.t==='Modificação'&&/equipamento/i.test(u.c.cat||'')&&hasCons(p,'Arsenal de Pinças')&&k.D>0)k.D--;
 if(u.name==='Bombardeio Orbital'&&inPlay(p).some(x=>x.kw&&x.kw.orbital)&&k.R>0)k.R--;
 if(u.c.t==='Unidade'&&totalCost(u.c)>=4&&(P.bigPool||0)>0&&k.R>0){k.bigUse=Math.min(P.bigPool,k.R);k.R-=k.bigUse}
 if(!L)return k;
 if(L.name==='Unidade Zero, a Mente da Fábrica'&&u.c.t==='Unidade'&&/droide|ciborgue/i.test((u.c.cl||'')+' '+(u.c.cat||''))&&P.zeroT!==G.turnNo&&k.R>0){k.R--;k.zero=1}
 if(L.name==='Almirante Helena Kasai, de Terra Nova'&&u.c.t==='Modificação'&&/equipamento/i.test(u.c.cat||'')&&P.kasaiT!==G.turnNo&&k.D>0)k.D--;
 if(L.name==='Doutora Vexa, a Matriz'&&u.c.t==='Modificação'&&/muta[çc][ãa]o/i.test(u.c.cat||'')&&P.vexaT!==G.turnNo&&k.D>0)k.D--;
 if(L.name==='Ixaru, Xamã das Nove Vilas'&&u.c.t==='Reação'&&P.ixaruR!==roundNo()&&k.R>0)k.R--;
 return k}
// Peso do Abismo: a primeira carta que o adversário jogar em cada turno custa 1R a mais
function taxR(p,u){return u&&u.c.t!=='Recurso'&&u.c.t!=='Recurso Básico'&&hasDoc(1-p,'Peso do Abismo')&&G.p[p].taxT!==G.turnNo?1:0}
// Loucura X: marcadores no jogador; no início do turno dele, cada um vira 1 descarte ou 1 de dano, à escolha dele; depois saem todos
function addMadness(p,n){if(n<=0)return;G.p[p].madness=(G.p[p].madness||0)+n;log(`${G.p[p].name} recebe Loucura ${n} (total ${G.p[p].madness}).`)}
// Sussurro X: marcadores numa unidade inimiga (não Líder, não Herói); com 3, no turno de quem sussurrou, ela ataca uma carta do próprio dono
function canWhisper(t){return isUnit(t)&&alive(t)&&!t.isLeader&&!/her[óo]i/i.test(t.c.cat||'')}
function addWhisper(t,n,by){if(!canWhisper(t)||n<=0)return;t.whisper=(t.whisper||0)+n;log(`${t.name} recebe Sussurro ${n} (${t.whisper}).`);if(t.whisper>=3&&G.turn===by)queueWhisper(t,by)}
function queueWhisper(t,by){G.whQ=G.whQ||[];if(!G.whQ.some(q=>q.uid===t.uid))G.whQ.push({uid:t.uid,by})}
function whisperReach(u,t){if(t.player!==undefined||t.loc==='base')return u.loc==='base'||(u.loc==='board'&&u.r===rearRow(u.owner));
 if(t.loc!=='board')return false;if(u.loc==='base')return t.r===rearRow(u.owner);if(!voarOk(u,t))return false;
 if(hasK(u,'sniper')||u.kw.longo||hasK(u,'longo'))return true;const dr=Math.abs(u.r-t.r),dc=Math.abs(u.col-t.col);const al=Math.max(u.kw.alcance,kwN(u,'alcance'));return al?alcReach(dr,dc):meleeReach(dr,dc)}
function whisperTargets(u){const o=u.owner;const L=leaderOf(o);const xs=inPlay(o).filter(x=>x!==u&&alive(x)&&!x.trap&&!x.hidden&&whisperReach(u,x));return(!L&&whisperReach(u,{player:o}))?[...xs,{player:o}]:xs}
function whisperMoveCells(u){if(heldByHoppu(u)||u.kw.pinned||u.noMoveUntil>=G.turnNo||(isSessil(u)&&u.loc==='board'))return[];if(u.loc==='base'){const r=rearRow(u.owner),o=[];for(let c=0;c<COLS;c++)if(!G.board[r][c])o.push({r,c});return o}
 if(u.loc!=='board')return[];return ORTH.map(([dr,dc])=>({r:u.r+dr,c:u.col+dc})).filter(m=>cell(m.r,m.c)===null)}
function whisperMove(u,m){removeFrom(u);placeOnBoard(u,m.r,m.c);log(`Sussurro: ${u.name} é levada para outra casa.`)}
function doWhisper(u,t){u.whisper=0;if(!alive(u))return;log(`Sussurro: ${u.name} se volta contra o próprio dono!`);if(t.player!==undefined){hurtPlayer(t.player,atk(u),u)}else if(alive(t))combat(u,t);checkDeaths();checkWin()}
function markCost(p,u){const P=G.p[p];const tx=taxR(p,u);if(tx){P.taxT=G.turnNo;log(`Peso do Abismo: ${u.name} custa 1R a mais.`)}
 if(u.c.t==='Modificação'&&hasDoc(p,'Pesquisa e Desenvolvimento')&&P.pdT!==G.turnNo&&u.cost.R+tx>0){P.pdT=G.turnNo;log(`Pesquisa e Desenvolvimento: ${u.name} custa 1R a menos.`)}
 if(u.c.t==='Reação'&&hasCons(p,'Templo da Lua')&&P.tlR!==roundNo()&&u.cost.R+tx>0){P.tlR=roundNo();log(`Templo da Lua: ${u.name} custa 1R a menos.`)}
 const L=leaderOf(p);if(!L)return;const k0=u.cost,k1=effCost(p,u);if(L.name==='Almirante Helena Kasai, de Terra Nova'?!(u.c.t==='Modificação'&&/equipamento/i.test(u.c.cat||'')&&P.kasaiT!==G.turnNo&&k0.D>0):L.name==='Doutora Vexa, a Matriz'?!(u.c.t==='Modificação'&&/muta[çc][ãa]o/i.test(u.c.cat||'')&&P.vexaT!==G.turnNo&&k0.D>0):L.name==='Ixaru, Xamã das Nove Vilas'?!(u.c.t==='Reação'&&P.ixaruR!==roundNo()&&k0.R+tx>0):true)return;if(k0.R===k1.R-tx&&k0.D===k1.D)return;
 if(L.name==='Almirante Helena Kasai, de Terra Nova')P.kasaiT=G.turnNo;if(L.name==='Doutora Vexa, a Matriz')P.vexaT=G.turnNo;if(L.name==='Ixaru, Xamã das Nove Vilas')P.ixaruR=roundNo();log(`${L.name}: ${u.name} sai mais barata.`)}
// limites da base: 4 unidades (sem contar o Líder) e 2 Barreiras
const BASE_UNITS=5,BASE_WALLS=2;
function baseUnits(p){return G.p[p].base.filter(x=>isUnit(x)&&!x.isLeader).length}
function baseWalls(p){return G.p[p].base.filter(x=>x.kw&&x.kw.barreira).length}
function canBaseTake(p,u){if(isUnit(u))return baseUnits(p)<BASE_UNITS;if(u.c.t==='Construção'&&u.kw.barreira)return baseWalls(p)<BASE_WALLS;return true}
function toBase(p,x){if(!canBaseTake(p,x)){log(`Base de ${G.p[p].name} cheia: ${x.name} não entra.`);return false}x.loc='base';G.p[p].base.push(x);return true}
function canAffordFull(p,u){return canAffordK(p,u.cost)}
function uniqueBlocked(p,u){return u.kw.unico&&inPlay(p).concat(G.p[p].docs).some(x=>x.name===u.name)}
function isSick(u){return isUnit(u)&&u.fresh&&!hasK(u,'antecip')&&!(OPT.noSick&&G.turnNo>=3)}

// ----- dano e morte -----
function uidFind(uid){return[...boardCards(),...G.p[0].base,...G.p[1].base].find(x=>x.uid===uid)||null}
function heldByHoppu(u){if(!u||!u.hoppu)return false;const h=uidFind(u.hoppu);return!!h&&alive(h)&&h.tapped}
function eckiixFor(t,src){if(!src||!isUnit(src)||!isUnit(t)||t.loc!=='board')return null;const E=G.p[t.owner]&&G.p[t.owner].eck;if(!E||E.t!==G.turnNo||E.uid===t.uid)return null;const e=uidFind(E.uid);if(!e||!alive(e)||e.loc!=='board')return null;return Math.max(Math.abs(e.r-t.r),Math.abs(e.col-t.col))<=1?e:null}
function dealDamage0(src,t,n){if(n<=0||!alive(t))return 0;if((t.immuneT||0)>=G.turnNo){log(`${t.name} não recebe dano (Lamaçal).`);return 0}if(t.adaptNat&&src&&src.c&&src.c.nat===t.adaptNat){n=Math.max(0,n-3);if(!n){log(`${t.name}: Escudo 3 contra ${t.adaptNat}.`);return 0}}t.hurtT=G.turnNo;{const e=eckiixFor(t,src);if(e){log(`Eckiix protege ${t.name} e recebe o dano no lugar dela.`);t=e}}if(src&&t.c.t==='Construção'&&hasCerco(src))n+=kwN(src,'cerco');if(!(src&&src.name==='Pakka, a Tamarutaca Socadora'))n-=kwN(t,'escudo');if(t.prevent){const pv=Math.min(t.prevent,n);t.prevent-=pv;n-=pv}if(n<=0)return 0;t.dmg+=n;if(t.name==='Defensor Adaptativo'&&t.dmg<dfn(t)){t.cnt++;log('Defensor Adaptativo se adapta: +1/+1.')}return n}
function dealDamage(src,t,n){if(t&&typeof t==='object')t.lastHitP=src&&src.owner!==undefined?src.owner:(G.abSrc?G.abSrc.owner:G.turn);const d=dealDamage0(src,t,n);if(d>0&&t){t.dmgT=G.turnNo;
 if(src&&isUnit(src)&&src.c&&src.c.cl==='Rodentus'&&(t.c&&t.c.t==='Construção'||t.isLeader)&&t.owner!==src.owner)rhattaDraw(src.owner);
 {const sg=G.abSrc;if(sg&&(!src||src===sg)&&sg.c&&sg.c.cl==='Gymnotus'&&t.owner!==sg.owner&&t.loc==='board'&&(leaderOf(sg.owner)&&leaderOf(sg.owner).name==='Mbói-Ára, Senhora das Descargas')&&G.p[sg.owner].mboiT!==G.turnNo){G.p[sg.owner].mboiT=G.turnNo;const adj=units(t.owner).filter(x=>x!==t&&x.loc==='board'&&Math.abs(x.r-t.r)+Math.abs(x.col-t.col)===1&&alive(x)).sort((a,b)=>remaining(a)-remaining(b))[0];if(adj){log(`Mbói-Ára: a corrente salta para ${adj.name}.`);dealDamage0(null,adj,1)}}}}return d}
function rhattaDraw(p){if(!(leaderOf(p)&&leaderOf(p).name==='Rhatta, Matriarca dos Túneis')||G.p[p].rhattaD===G.turnNo)return;G.p[p].rhattaD=G.turnNo;draw(G.p[p]);log('Rhatta: um roedor causou estrago; compre 1 carta.')}
function removeFrom(u){if(u.loc==='trap'){const T=G.traps||[];const i=T.indexOf(u);if(i>=0)T.splice(i,1)}else if(u.loc==='board'){G.board[u.r][u.col]=null}else if(u.loc==='base'){const B=G.p[u.owner].base;B.splice(B.indexOf(u),1)}}
function destroy(u,killer){if(isUnit(u)&&!u.isLeader&&u.c.nat==='Moluscos'&&u.dmg>=dfn(u)&&G.traps){const tr=G.traps.find(t=>t.owner===u.owner&&t.loc==='trap'&&t.name==='Membro Regenerado');if(tr){G.traps=G.traps.filter(t=>t!==tr);tr.loc='grave';G.p[u.owner].grave.push(tr.name);u.dmg=0;log(`Membro Regenerado! ${u.name} se regenera e não é destruída.`);return}}if(u.name==='Ninho de Ovos'&&!(killer&&killer.owner===u.owner)){const near=u.loc==='board'?{loc:'board',r:u.r,col:u.col}:null;setTimeout0(()=>spawnSpiders(u.owner,3,near))}if(u.isLeader&&u.dmg<dfn(u)){log(`${u.name} é um Líder: só sai de jogo por dano.`);return}removeFrom(u);if(u.origOwner!==undefined){u.owner=u.origOwner;delete u.origOwner}if(u.isLeader){log(`${u.name}, Líder de ${G.p[u.owner].name}, caiu!`);if(!G.over){G.over={winner:1-u.owner};log(`${G.p[1-u.owner].name} venceu!`)}}u.loc='grave';if(u.c.cat!=='Ficha')G.p[u.owner].grave.push(u.name);log(`${u.name} (${G.p[u.owner].name}) foi destruída.`);if(isUnit(u)){G.deathsThisTurn++;onDeath(u,killer)}
 if(u.held&&u.held.length){const hs=u.held;u.held=[];u.under=[];if(u.name==='Casamata'){for(const x of hs){x.loc='grave';G.p[x.owner].grave.push(x.name);log(`${x.name} cai com a Casamata.`);G.deathsThisTurn++;onDeath(x,null)}}else{for(const x of hs){x.loc='base';x.r=-1;x.col=-1;x.fresh=false;G.p[x.owner].base.push(x);log(`${x.name} escapa do ${u.name} e volta para a base.`)}}}}
function checkDeaths(killer){for(const q of[0,1])for(const x of inPlay(q))if(x.ctrlUntil==='esporo'&&!x.mods.some(m=>m.name==='Esporo Controlador'))returnControl(x);let again=true;while(again){again=false;
 for(const u of[...boardCards(),...G.p[0].base,...G.p[1].base]){if(!u.trap&&dfn(u)<=u.dmg){
  if(tryRegen(u))continue;
  if(hasK(u,'frenetico')&&!u.doomed){u.doomed=true;log(`${u.name} está frenética: só cai no fim do turno.`);continue}
  if(u.doomed&&!G.endingTurn)continue;
  destroy(u,killer);again=true}}}runPost()}
// Regenerar X: quando seria destruída, paga X e volta com 1 de Defesa (uma vez por turno)
function canRegen(u){return!!u.kw.regen&&!u.isLeader&&u.regenUsedTurn!==G.turnNo&&energyAvail(u.owner)>=u.kw.regen&&dfn(u)>=1&&!u.regenNo}
function tryRegen(u){if(!canRegen(u))return false;G.regenAsk=G.regenAsk||[];if(!G.regenAsk.includes(u.uid)){G.regenAsk.push(u.uid);log(`${u.name} seria destruída: ${G.p[u.owner].name} decide se paga Regenerar.`)}return true}
function doRegen(u,yes){G.regenAsk=(G.regenAsk||[]).filter(x=>x!==u.uid);if(!G.regenAsk.length)G.regenAsk=null;if(!alive(u))return;if(yes&&canRegen(u)){payR(u.owner,u.kw.regen);u.dmg=dfn(u)-1;u.regenUsedTurn=G.turnNo;if(u.__instPending){u.__instPending=false;instGain(u)}log(`${u.name} regenera (paga ${u.kw.regen}R) e fica com 1 de Defesa.`)}else{u.regenNo=true;log(`${G.p[u.owner].name} não regenera ${u.name}.`);checkDeaths();u.regenNo=false}}
function hurtPlayer(p,n,src){if(n<=0)return;if(src&&isUnit(src)&&src.c&&src.c.cl==='Rodentus'&&src.owner!==p)rhattaDraw(src.owner);const L0=leaderOf(p);if(G.p[p].leader){if(L0){L0.dmg+=n;log(`${L0.name} (Líder de ${G.p[p].name}) sofre ${n} de dano${src?` de ${src.name}`:''} (vida ${lifeOf(p)}).`);checkDeaths()}return}G.p[p].life-=n;log(`${G.p[p].name} sofre ${n} de dano${src?` de ${src.name}`:''} (vida ${G.p[p].life}).`);checkWin()}
function venTrap(p){return(G.traps||[]).find(t=>t.loc==='trap'&&t.owner===1-p&&t.name==='Veneno Traiçoeiro')}
function healUnit(u,n){if(!u||n<=0||u.dmg<=0)return 0;const h=Math.min(n,u.dmg);if(isUnit(u)){const vt=venTrap(u.owner);if(vt){fireTrap(vt);draw(G.p[vt.owner]);const d=dealDamage(null,u,h);log(`Veneno Traiçoeiro: em vez de recuperar ${h}, ${u.name} recebe ${d} de dano.`);setTimeout0(()=>checkDeaths());return 0}}u.dmg-=h;return h}
function healPlayer(p,n){const P=G.p[p];{const L0=P.leader?leaderOf(p):null;const would=P.leader?(L0&&L0.dmg>0):P.life<30;const vt=venTrap(p);if(vt&&n>0&&would){fireTrap(vt);draw(G.p[vt.owner]);log(`Veneno Traiçoeiro: em vez de ganhar ${n} de vida, ${P.name} perde ${n}.`);hurtPlayer(p,n,null);return}}if(P.leader){const L=leaderOf(p);if(L&&L.dmg>0){const h=Math.min(n,L.dmg);L.dmg-=h;log(`${L.name} recupera ${h} de vida (vida ${lifeOf(p)}).`)}return}const before=P.life;P.life=Math.min(30,P.life+n);if(P.life>before)log(`${P.name} ganha ${P.life-before} de vida (vida ${P.life}).`)}
function checkWin(){if(G.over)return;const z=[0,1].filter(i=>G.p[i].life<=0);if(z.length===2){G.over={winner:-1};log('Os dois jogadores chegaram a 0: empate!')}else if(z.length){G.over={winner:1-z[0]};log(`${G.p[1-z[0]].name} venceu!`)}}
function setTimeout0(f){if(!G.__post)G.__post=[];G.__post.push(f)}
function runPost(){let k=0;while(G.__post&&G.__post.length&&k++<20){const f=G.__post.shift();f()}if(G.__post&&!G.__post.length)delete G.__post}
function onDeath(u,killer){const p=u.owner,opp=1-p;if(isUnit(u))for(const q of[0,1])for(const c of inPlay(q))if(c.name==='Cemitério de Batalha'&&c!==u){c.marks=(c.marks||0)+1;log('Cemitério de Batalha ganha 1 marcador.')}G.deathQ=G.deathQ||[];G.deathQ.push({uid:u.uid,owner:p,nat:u.c.nat,cl:u.c.cl,name:u.name,atk:isUnit(u)?atk(u):0,by:killer&&killer.owner!==undefined?killer.owner:(u.lastHitP!==undefined?u.lastHitP:G.turn)});
 if(isUnit(u)&&isPresa(u)&&units(opp).some(x=>x.kw.vibracao&&alive(x))){draw(G.p[opp]);log(`Vibração: ${u.name} estava Presa; ${G.p[opp].name} compra 1 carta.`);if((leaderOf(opp)&&leaderOf(opp).name==='Araneia, a Tecelã-Mãe')&&G.p[opp].araT!==G.turnNo){G.p[opp].araT=G.turnNo;draw(G.p[opp]);log('Araneia: compra 1 carta a mais.')}}
 if(u.name==='Escudos Suicidas'){const adj=u.loc==='board'||u.r>=0?ORTH.map(([dr,dc])=>cell(u.r+dr,u.col+dc)).filter(x=>x&&x.owner===opp&&isUnit(x)&&alive(x)):[];const t=adj.sort((a,b)=>remaining(a)-remaining(b))[0];if(t){dealDamage(null,t,1);log(`Escudos Suicidas explodem: 1 de dano em ${t.name}.`)}}
 if(hasDoc(p,'Ciclo da Vida'))draw(G.p[p]);
 if(hasDoc(p,'Retribuição Dolorosa')&&killer&&killer.owner===opp)hurtPlayer(opp,1,null);
 if(u.c.cl==='Aracnus')for(const x of units(p))if(x.name==='Acumulador de Ossos')x.cnt++;
 if(u.name==='Soldado Hakram'&&killer&&alive(killer)&&isUnit(killer)&&killer.owner===opp){log(`Soldado Hakram leva ${killer.name} junto.`);destroy(killer,null)}
 if(u.name==='Mutante Instável'){const t=boardCards(opp).filter(isUnit).sort((a,b)=>remaining(a)-remaining(b))[0];if(t){dealDamage(null,t,1);log(`Mutante Instável explode: 1 de dano em ${t.name}.`)}}
 if(u.name==='Baiacu Espinhoso'&&u.r>=0){}
 if(isUnit(u)&&u.c.cl==='Droide'&&!u.isLeader&&(leaderOf(p)&&leaderOf(p).name==='Unidade Zero, a Mente da Fábrica')){const x=token('Sucata',p,0,2,{nat:'Humanos',cl:'Sucata',cat:'Ficha',h:'Não vai para o cemitério.'});if(toBase(p,x))log(`Unidade Zero recolhe a Sucata de ${u.name}.`)}
 if(isUnit(u)&&u.c.nat==='Aracnídeos'&&!u.isLeader){const ts=units(p).find(x=>x.name==='Tessara, a Que Carrega a Ninhada'&&x!==u&&alive(x));if(ts&&G.p[p].tessT!==G.turnNo){G.p[p].tessT=G.turnNo;log('Tessara: um filhote salta da ninhada.');spawnSpiders(p,1,u)}if(u.name==='Tessara, a Que Carrega a Ninhada'){log('Tessara cai e a ninhada se espalha.');spawnSpiders(p,2,u)}}
 if(killer&&killer.name==='Lesma-do-Mar Ladra'&&alive(killer)&&killer.owner===opp){const ks=Object.keys(KWL).filter(k=>u.kw[k]&&!killer.kw[k]);const go=k=>{if(!k)return;const k2=Object.keys(KWL).find(x=>KWL[x]===k);if(!k2)return;killer.kw[k2]=u.kw[k2];log(`Lesma-do-Mar Ladra rouba ${k} de ${u.name}.`)};if(ks.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(opp,'Lesma-do-Mar Ladra: qual palavra-chave roubar?',ks.map(k=>KWL[k]),go);else if(ks.length)go(KWL[ks[0]])}
 if(killer&&isUnit(killer)&&killer.owner===opp&&!u.isLeader&&u.c.cat!=='Ficha'){const lg=inPlay(p).find(x=>x.name==='Lagoa de Recuperação'&&!x.held1);if(lg){const i=G.p[p].grave.lastIndexOf(u.name);if(i>=0)G.p[p].grave.splice(i,1);lg.held1={name:u.name,t:G.turnNo};lg.under=[u.name];log(`Lagoa de Recuperação guarda ${u.name}.`)}}}
const KWL={voar:'Voar',pairar:'Pairar',interceptar:'Interceptar',alcance:'Alcance',longo:'Longo Alcance',antecip:'Antecipação',inic:'Iniciativa',escudo:'Escudo',veneno:'Veneno',atropelar:'Atropelar',sangue:'Sangue na Água',aquatico:'Aquático',rasante:'Mobilidade',segundo:'Segundo Fôlego',contra:'Contra-Ataque',defensor:'Defensor',cerco:'Cerco',ecdise:'Ecdise',antiaereo:'Antiaéreo',provocar:'Provocar',camuflagem:'Camuflagem',multi:'Multi-Ataque',critico:'Golpe Crítico',frenetico:'Frenético',furia:'Fúria',necro:'Necrófago',mergulho:'Mergulho',infiltrador:'Infiltrador',sniper:'Sniper',regen:'Regenerar',guarda:'Guarda',cardume:'Cardume',teia:'Teia',vibracao:'Vibração'};

// ----- ataque -----
function isLanded(u){return!!(u&&u.landed&&hasK(u,'voar')&&!hasK(u,'pairar'))}
function voarOk(a,t){if(OPT.voar==='mob'||OPT.voar==='mob2')return true;return!hasK(t,'voar')||isLanded(t)||hasK(a,'voar')||a.kw.alcance||hasK(a,'alcance')||a.kw.longo||hasK(a,'longo')||a.kw.antiaereo||hasK(a,'sniper')}
function reachOk(a,t){if(hasK(a,'sniper')&&a.loc==='board')return true;if((a.kw.longo||hasK(a,'longo'))&&a.loc==='board'){if(t.loc==='board')return true;if(t.loc==='base')return a.r===rearRow(1-a.owner);return false}
 const opp=1-a.owner;if(t.loc==='base')return a.loc==='board'&&(a.r===rearRow(opp)||onTunnel(a)||(t.tun&&a.col===t.tun.c));
 if(a.loc==='base')return isUnit(a)&&t.r===rearRow(a.owner);
 const dr=Math.abs(a.r-t.r),dc=Math.abs(a.col-t.col);const al=Math.max(a.kw.alcance,kwN(a,'alcance'));return al?alcReach(dr,dc):meleeReach(dr,dc)}
function onTunnel(a){return!!a&&a.loc==='board'&&inPlay(a.owner).some(x=>x.name==='Túneis de Acesso'&&x.tun&&x.tun.r===a.r&&x.tun.c===a.col)}
function inTruce(u){return!!u&&u.truceT===G.turnNo}
function rawCanAttack(a,t){if(G.over||G.turn!==a.owner)return false;if(t&&t.trap)return false;if(t&&t.player===undefined&&((t.kw&&t.kw.orbital)||(t.invisT||0)>=G.turnNo||(t.name==='Mente de Colmeia'&&a.c.nat==='Insetos')))return false;if(inTruce(a)||heldByHoppu(a)||(t&&t.player===undefined&&inTruce(t)))return false;
 if(a.moved&&(a.kw.alcance||kwN(a,'alcance')||a.kw.longo||hasK(a,'longo')))return false;
 if(a.attacked||a.tapped||(a.kw.barreira&&!(a.held&&a.held.length&&a.name==='Casamata'))||atk(a)<=0||a.noAttackUntil>=G.turnNo)return false;
 if(isSick(a))return false;
 if(G.pending&&G.pending.inv!==undefined)return false;
 if(a.c.t==='Construção'&&a.loc!=='board')return false;
 const opp=1-a.owner;
 if(t.player!==undefined)return t.player===opp&&!G.p[opp].leader&&((a.loc==='board'&&a.r===rearRow(opp))||onTunnel(a)||(hasK(a,'sniper')&&a.loc==='board'));
 if(!alive(t)||t.owner!==opp)return false;
 if(!(OPT.baseVoar&&a.loc==='base')&&!voarOk(a,t))return false;
 return reachOk(a,t)}
// Ataque à base: primeiro as Barreiras da base (muralha), depois quem tem Provocar; sem nenhuma das duas, o atacante escolhe
const isWallT=t=>t&&t.loc==='base'&&t.kw&&t.kw.barreira;
function baseWallBlocks(a,t){const o=1-a.owner;if(!(t.player!==undefined||t.loc==='base'))return false;if(isWallT(t))return false;return G.p[o].base.some(x=>x!==t&&isWallT(x)&&alive(x)&&rawCanAttack(a,x))}
function challenger(a){if(!a.chal||a.chal.t<G.turnNo)return null;const L=uidFind(a.chal.by);return L&&alive(L)?L:null}
function canAttack(a,t){if(!rawCanAttack(a,t))return false;const o=1-a.owner;{const L=challenger(a);if(L&&rawCanAttack(a,L))return t===L}
 const prov=inPlay(o).filter(x=>hasK(x,'provocar')&&rawCanAttack(a,x)),walls=hasK(a,'infiltrador')?[]:G.p[o].base.filter(x=>isWallT(x)&&rawCanAttack(a,x));
 if(t.player!==undefined)return!prov.length&&!walls.length;
 if(prov.includes(t)||walls.includes(t))return true;
 if(prov.length)return false;
 if(walls.length&&t.loc==='base')return false;
 const opts=inPlay(o).filter(x=>x!==t&&rawCanAttack(a,x));
 if(hasK(t,'camuflagem')&&opts.some(x=>!hasK(x,'camuflagem')))return false;
 return true}
// Invasão: ao entrar na retaguarda inimiga. Até 2 unidades da base atacam o invasor (1 ação cada); quem defende fica virado e não ataca no próximo turno.
const isInvasion=t=>t&&(t.player!==undefined||t.loc==='base');
function canDefend(b,inv){return!heldByHoppu(b)&&(inv.defBy||0)<2&&!G.over&&G.turn!==b.owner&&b.loc==='base'&&isUnit(b)&&alive(b)&&!b.tapped&&!b.defUsed&&atk(b)>0&&G.p[b.owner].actions>=1&&alive(inv)&&inv.owner!==b.owner&&inv.loc==='board'&&inv.r===rearRow(b.owner)&&(OPT.baseVoar||voarOk(b,inv))}
function interceptCells(x,a){if(a.loc!=='board')return[];const o=[];for(const[dr,dc]of ORTH){const r=a.r+dr,c=a.col+dc;if(cell(r,c)===null&&ownRows(x.owner).includes(r))o.push({r,c})}return o}
function canIntercept(x,a,t){return!G.over&&G.turn!==x.owner&&alive(x)&&hasK(x,'interceptar')&&!x.tapped&&!x.defUsed&&x!==t&&!isSessil(x)&&G.p[x.owner].actions>=1&&alive(a)&&a.owner!==x.owner&&isInvasion(t)&&interceptCells(x,a).length>0}
function doIntercept(x,a,c,t){if(!canIntercept(x,a,t))return false;G.p[x.owner].actions--;x.defUsed=true;removeFrom(x);placeOnBoard(x,c.r,c.c);a.attacked=true;log(`Interceptar: ${x.name} entra na frente de ${a.name} e vira o alvo.`);combat(a,x);return true}
function canStrikeBack(t,a){if(t.__pack&&t.matT===G.turnNo+':'+a.owner)return false;if(!(isUnit(t)||t.c.t==='Construção')||(t.kw.barreira&&!(t.held&&t.held.length&&t.name==='Casamata'))||atk(t)<=0||hasK(t,'sniper'))return false;
 if(t.loc==='base')return isUnit(t)&&(OPT.voar==='rev'||OPT.voar==='revd'||voarOk(t,a))&&a.loc==='board'&&a.r===rearRow(t.owner);
 if(t.loc!=='board')return false;if(!(OPT.voar==='rev'||OPT.voar==='revd')&&!voarOk(t,a))return false;
 if(a.loc==='base')return true;
 const dr=Math.abs(a.r-t.r),dc=Math.abs(a.col-t.col);const al=Math.max(t.kw.alcance,kwN(t,'alcance'));if(t.kw.longo||hasK(t,'longo'))return false;return al?alcReach(dr,dc):meleeReach(dr,dc)}
function attackTargets(a){const o=[];const opp=1-a.owner;for(const t of inPlay(opp))if(canAttack(a,t))o.push(t);if(canAttack(a,{player:opp}))o.push({player:opp});return o}
function invadedBase(t){return t&&t.loc==='board'&&t.r===rearRow(1-t.owner)}
function orthAdjUnits(t,owner){const o=[];if(t.loc==='base'){if(owner!==t.owner)for(const x of boardCards(owner))if(isUnit(x)&&invadedBase(x)&&x.owner!==t.owner)o.push(x);return o}if(t.loc!=='board')return o;for(const[dr,dc]of ORTH){const x=cell(t.r+dr,t.col+dc);if(x&&x.owner===owner&&isUnit(x))o.push(x)}if(invadedBase(t)&&owner===1-t.owner)for(const x of G.p[owner].base)if(isUnit(x)&&alive(x))o.push(x);return o}
function reveal(u){if(u.hidden){u.hidden=false;log(`${u.name} é revelada!`);if(u.kw.tocaia&&(leaderOf(u.owner)&&leaderOf(u.owner).name==='Kaimar, Senhor do Lodo')){u.tA+=1;u.tKw.atropelar=true;log(`Kaimar: ${u.name} sai do lodo com +1/+0 e Atropelar.`)}if(u.name==='Grakhul, o Crocodilo do Pântano'){u.tKw.inic=true;log('Grakhul sai do lodo com Iniciativa.')}}}
function inimOne(i,t){if(!i||!t.c)return 0;const k=i.k.toLowerCase();return(t.c.nat||'').toLowerCase().startsWith(k.slice(0,5))||(t.c.cl||'').toLowerCase()===k?i.n:0}
function inimBonus(a,t){let n=inimOne(a.kw.inimigo,t);const h=G.p[a.owner]&&G.p[a.owner].hunt;if(h&&h.t===G.turnNo&&isUnit(a)&&a.c.nat==='Aves')n+=inimOne({k:h.k,n:1},t);return n}

function combat(a,t,opts={}){G.fx={n:((G.fx&&G.fx.n)||0)+1,a:a.uid,t:t&&t.uid!==undefined?t.uid:null,p:t&&t.player!==undefined?t.player:null};a.__d0=a.dmg;t.__d0=t.dmg;t.__pack=!!(isUnit(a)&&isUnit(t)&&a.c.nat==='Mamíferos'&&t.matT===G.turnNo+':'+a.owner&&hasDoc(a.owner,'Lei da Matilha'));if(isUnit(a)&&a.c.nat==='Mamíferos')t.matT=G.turnNo+':'+a.owner;const __ah=a.hidden&&a.name==='Assassino Astuto';reveal(a);
 if(t.player!==undefined){let n=atk(a)+(atk(a)>0?kwN(a,'critico'):0);hurtPlayer(t.player,n,a);onPlayerHit(a);return}
 const __th=t.hidden&&t.name==='Assassino Astuto';reveal(t);
 {const as=__ah?a:(__th?t:null);if(as){const o=as===a?t:a;const ok=as===a||canStrikeBack(t,a);if(ok&&alive(o)&&isUnit(o)){const d=dealDamage(as,o,3);log(`Assassino Astuto se revela: ${d} de dano em ${o.name}.`);if(o.dmg>=dfn(o)){checkDeaths();return}}}}
 if(t.tinta||(hasK(t,'tinta')&&!t.tintaUsed&&t.loc==='board')){const cells=ORTH.map(([dr,dc])=>[t.r+dr,t.col+dc]).filter(([r,c])=>cell(r,c)===null&&ownRows(t.owner).includes(r));
  if(cells.length){t.tintaUsed=true;const[r,c]=cells[0];G.board[t.r][t.col]=null;placeOnBoard(t,r,c);log(`${t.name} solta Tinta e escapa! O ataque é cancelado.`);return}}
 log(`${a.name} ataca ${t.name}.`);
 if(t.name==='Sapo-Flecha'&&alive(t)&&t.loc==='board'&&a.loc==='board'&&canStrikeBack(t,a)){const fw=vanRow(t.owner)-rearRow(t.owner);const dr=a.r-t.r;if(dr===0||Math.sign(dr)===-Math.sign(fw)){log(`Sapo-Flecha: atacada pela lateral ou por trás, destrói ${a.name}!`);destroy(a,t);checkDeaths();return}}
 if(t.name==='Raia-Elétrica'&&alive(t)&&canStrikeBack(t,a)){const d=dealDamage(null,a,2);log(`Raia-Elétrica dá um choque de ${d} em ${a.name} antes do combate.`);if(a.dmg>=dfn(a)){checkDeaths();return}}
 const ia=inimBonus(a,t),it=inimBonus(t,a);if(ia){a.tA+=ia;a.tD+=ia}if(it){t.tA+=it;t.tD+=it}
 if(t.kw.furia&&isUnit(t)){t.tA+=t.kw.furia;t.tD+=t.kw.furia}
 const exl=(t.name==='Oduru, o Mandril Rubro'&&!a.isLeader)?3:0;if(exl)t.tD+=exl;
 const va=kwN(a,'veneno'),vt=kwN(t,'veneno');
 let defX=0;if(t.kw.defensor){defX=atk(t);t.tA-=defX;t.tD+=defX}
 let A=atk(a)+(hasSangue(a)&&t.dmg>0&&isUnit(t)?2:0);{const mg=Math.max(kwN(a,'mergulho'),(isUnit(a)&&a.c.nat==='Aves'&&!hasK(a,'voar')&&(leaderOf(a.owner)&&leaderOf(a.owner).name==='Kuroba, Grão-Mestre dos Corredores'))?1:0);if(a.moved&&mg&&!opts.noDive){A+=mg;log(`Mergulho: ${a.name} ganha +${mg} de Ataque.`)}}
 if(a.name==='Língua Afiada'&&hasK(t,'voar'))A+=2;if(t.isLeader&&A>0)A+=kwN(a,'critico');const hunt=x=>x.isLeader||/her[óo]i/i.test(x.c.cat||'');if(a.name==='Caçador de Recompensas'&&hunt(t))A+=2;if((OPT.voar==='mob'||OPT.voar==='mob2')&&a.kw.antiaereo&&hasK(t,'voar'))A+=2;
 const back=!opts.noBack&&canStrikeBack(t,a);let B=back?atk(t)+(atk(t)>0?kwN(t,'contra'):0):0;if(t.name==='Língua Afiada'&&hasK(a,'voar'))B+=2;if(back&&t.name==='Caçador de Recompensas'&&hunt(a))B+=2;if((OPT.voar==='mob'||OPT.voar==='mob2')&&back&&t.kw.antiaereo&&hasK(a,'voar'))B+=2;
 const aFirst=hasK(a,'inic')&&!hasK(t,'inic'),tFirst=hasK(t,'inic')&&!hasK(a,'inic')&&back;let over=0;
 let dT=0,dA=0;const hitT=()=>{const rem=Math.max(0,remaining(t));const d=dealDamage(a,t,A);dT=d;if(t.dmg>=dfn(t))over=Math.max(0,d-rem)};
 const hitA=()=>{if(B>0)dA=dealDamage(t,a,B)};
 if(aFirst){hitT();if(t.dmg<dfn(t))hitA()}else if(tFirst){hitA();if(a.dmg<dfn(a))hitT()}else{hitT();hitA()}
 if(defX){t.tA+=defX;t.tD-=defX}
 // Veneno X: quem recebe dano de combate desta carta recebe -0/-X até o fim do turno
 if(va&&dT>0&&isUnit(t)&&alive(t)){t.tD-=va;log(`Veneno: ${t.name} recebe -0/-${va}.`)}
 if(vt&&dA>0&&isUnit(a)&&alive(a)){a.tD-=vt;log(`Veneno: ${a.name} recebe -0/-${vt}.`)}
 if(dT>0)waspCall(a);if(dA>0)waspCall(t);
 {const lt=a.name==='Lathra, a Viúva-Negra'?a:t.name==='Lathra, a Viúva-Negra'?t:null;if(lt&&alive(lt)){const o=lt===a?t:a;if(isUnit(o)&&o.owner!==lt.owner&&!o.isLeader&&o.dmg>=dfn(o)){log('Lathra: a ninhada se alimenta. Nasce 1 Aranhinha.');spawnSpiders(lt.owner,1)}}}
 if(dT>0&&a.mods.some(m=>m.name==='Língua Elástica')&&alive(t)&&isUnit(t)&&!t.isLeader&&t.loc==='board'&&a.loc==='board'){const dr=Math.sign(a.r-t.r),dc=Math.sign(a.col-t.col);const m=(dr&&!dc)||(!dr&&dc)?{r:t.r+dr,c:t.col+dc}:null;if(m&&cell(m.r,m.c)===null){removeFrom(t);placeOnBoard(t,m.r,m.c);log(`Língua Elástica: ${t.name} é puxada 1 casa.`)}}
 if(a.name==='Lula-Vampira do Abismo'&&dT>0&&alive(t))addWhisper(t,1,a.owner);if(t.name==='Lula-Vampira do Abismo'&&dA>0&&alive(a))addWhisper(a,1,t.owner);
 const killed=t.dmg>=dfn(t)&&!hasK(t,'frenetico');
 if(a.name==='Peixe-Faca Faiscante'){const s=orthAdjUnits(t,t.owner)[0];if(s){dealDamage(a,s,1);log(`Faísca: 1 de dano em ${s.name}.`)}}
 if(killed&&over>0&&hasAtrop(a)){if(t.loc==='base'){const bh=baseNext(t);if(bh){const d=dealDamage(a,bh,over);log(`Atropelar: ${d} de dano em ${bh.name}.`)}else{log(`Atropelar: ${over} de dano passa para o adversário.`);hurtPlayer(t.owner,over,a)}}else{const bh=behindOf(t);if(bh){const d=dealDamage(a,bh,over);log(`Atropelar: ${d} de dano em ${bh.name}, atrás do alvo.`)}else log('Atropelar: não há ninguém atrás do alvo; o excedente se perde.')}}
 const aKilled=a.dmg>=dfn(a);
 if(aKilled&&isUnit(a)){a.__killer=t}
 checkDeathsCombat(a,t);
 if(killed&&alive(a)){if(hasK(a,'segundo')&&!a.sfUsed){a.sfUsed=true;a.attacked=false;log(`${a.name}: Segundo Fôlego!`)}
  if(a.c.nat==='Crustáceos'&&isUnit(a)&&hasDoc(a.owner,'Código de Tongata')){a.cnt++;log(`Código de Tongata: +1/+1 em ${a.name}.`)}
  if(a.name==='Assassino do Deserto'){a.cnt++;log('Assassino do Deserto cresce.')}}
 if(ia&&alive(a)){a.tA-=ia;a.tD-=ia}if(it&&alive(t)){t.tA-=it;t.tD-=it}if(exl&&alive(t))t.tD-=exl;t.__pack=false;
 for(const x of[a,t])if(alive(x)&&isUnit(x)&&(x.c.cl==='Gastrus'||x.c.cl==='Bivalvus')&&(leaderOf(x.owner)&&leaderOf(x.owner).name==='Ostrys, Mãe-Pérola do Recife Antigo')){x.pD=(x.pD||0)+1;log(`Ostrys: ${x.name} ganha 1 marcador +0/+1.`)}
 if(alive(a)&&isUnit(a)&&a.owner===G.turn&&a.loc==='board'&&G.p[a.owner].postMvT!==G.turnNo){const Lq=leaderOf(a.owner);const ok=Lq&&((Lq.name==='Kuroba, Grão-Mestre dos Corredores'&&a.c.nat==='Aves'&&!hasK(a,'voar'))||(Lq.name==='Zhorra, Capitã dos Nadadores'&&a.c.nat==='Crustáceos'));if(ok){G.p[a.owner].postMvT=G.turnNo;a.postMove=true;log(`${Lq.name}: ${a.name} pode se mover 1 casa depois do ataque.`)}}
 {const pz=(x,y)=>{if(isUnit(x)&&isUnit(y)&&x.c.nat==='Insetos'&&alive(y)&&y.dmg>0&&!y.isLeader&&!/her[óo]i/i.test(y.c.cat||'')&&hasDoc(x.owner,'Parasitoides')&&G.p[x.owner].paraT!==G.turnNo&&y.__d0!==undefined&&y.dmg>y.__d0){G.p[x.owner].paraT=G.turnNo;y.eggs+=2;y.eggsBy=x.owner;log(`Parasitoides: ${x.name} oviposita em ${y.name} (2 ovos).`)}};pz(a,t);pz(t,a)}
 if(t.name==='Labirinto de Teia'&&alive(t)&&alive(a)&&isUnit(a)&&!a.isLeader){removeFrom(a);a.loc='held';t.held=(t.held||[]).concat([a]);t.under=t.held.map(x=>x.name);log(`Labirinto de Teia: ${a.name} fica presa sob o labirinto.`);return}
 if(!opts.second&&hasK(a,'multi')&&alive(a)&&!G.over){const t2=orthAdjUnits(t.loc==='board'?t:{loc:'x'},t.owner).find(x=>x!==t&&rawCanAttack(a,x))||inPlay(t.owner).find(x=>x!==t&&alive(x)&&rawCanAttack(a,x)&&x.loc==='board'&&t.loc==='board'&&Math.abs(x.r-t.r)+Math.abs(x.col-t.col)===1);
  if(t2){log(`${a.name}: Multi-Ataque!`);combat(a,t2,{second:true})}}}
// na base, o excedente vai para quem tem Provocar, depois para a Barreira; sem nenhuma, para o adversário
function baseNext(t){const B=G.p[t.owner].base.filter(x=>x!==t&&alive(x)&&!x.isLeader);return B.find(x=>x.kw.barreira||hasK(x,'provocar'))||null}
function behindOf(t){if(t.loc!=='board')return null;const rr=rearRow(t.owner);if(t.r===rr)return null;const dir=rr>t.r?1:-1;const x=cell(t.r+dir,t.col);return x&&x.owner===t.owner&&alive(x)&&!x.trap&&(isUnit(x)||x.c.t==='Construção')?x:null}
function checkDeathsCombat(a,t){for(const u of[...boardCards(),...G.p[0].base,...G.p[1].base])if(!u.trap&&dfn(u)<=u.dmg){const killer=u===t?a:u===a?t:null;
  if(tryRegen(u))continue;
  if(hasK(u,'frenetico')){if(!u.doomed){u.doomed=true;log(`${u.name} está frenética: só cai no fim do turno.`)}continue}
  destroy(u,killer)}runPost()}
function onPlayerHit(a){if(['Patrulheiro Dedicado','Mestre das Trocas'].includes(a.name)){draw(G.p[a.owner]);log(`${a.name}: compra 1 carta.`)}}
function waspCall(x){if(x.name!=='Esquadrão de Ataque'||x.wspT===G.turnNo)return;x.wspT=G.turnNo;log('Esquadrão de Ataque chama o enxame: busca outra unidade Waspus.');tutor(x.owner,c=>c.cl==='Waspus'&&c.t==='Unidade'&&c.n!=='Esquadrão de Ataque','uma unidade Waspus')}
function doAttack(a,t){if(!canAttack(a,t))return false;a.attacked=true;a.flew=true;const pe=t.name==='Pescador Abissal'&&alive(t);if(pe){a.tA-=2;log(`Pescador Abissal: ${a.name} recebe -2/-0 neste combate.`)}combat(a,t);if(pe)a.tA+=2;if(a.cmT){const cm=a.cmT;a.cmT=null;if(alive(cm.tg)&&cm.tg.dmg>cm.d0){const r=cm.tg.dmg-cm.d0;cm.tg.dmg=cm.d0;log(`Contra-Muralha: ${cm.tg.name} conserta ${r} de dano.`)}if(alive(a)){const d=dealDamage(null,a,2);log(`Contra-Muralha: ${d} de dano em ${a.name}.`);checkDeaths()}}return true}
// Sabotador: ao invadir, se sobreviver à Defesa da base, causa dano igual ao Ataque numa construção inimiga (uma vez por invasão)
function sabTargets(u){const o=1-u.owner;return inPlay(o).filter(x=>x.c.t==='Construção'&&alive(x)&&!x.trap&&canBeTargetedBy(x,u.owner))}
function doSabotage(u,t){if(!alive(u)||!t||!alive(t))return;const n=dealDamage(u,t,atk(u));log(`Sabotador: ${u.name} causa ${n} de dano em ${t.name}.`);checkDeaths()}
function doDefend(b,inv){if(!canDefend(b,inv))return false;G.p[b.owner].actions--;b.defUsed=true;inv.defBy=(inv.defBy||0)+1;b.tapped=true;b.stayTapped=G.turnNo+1;b.noAttackUntil=Math.max(b.noAttackUntil||0,G.turnNo+1);log(`Defesa da base: ${b.name} ataca o invasor.`);combat(b,inv);return true}

// ----- movimento -----
function pinnedBy(u){if((G.p[u.owner].webT||0)>=G.turnNo&&!hasK(u,'voar'))return true;return orthAdjUnits(u,1-u.owner).some(x=>x.name==='Caracol do Rastro Viscoso')}
function isSessil(u){return u.kw.sessil||(OPT.sessil==='all'&&u.c.nat==='Moluscos')||(OPT.sessil==='bg'&&(u.c.cl==='Bivalvus'||u.c.cl==='Gastrus'))}
function moveTargets(u){if(u.postMove&&G.turn===u.owner&&isUnit(u)&&u.loc==='board'&&!G.over){const cs=[];for(const[dr,dc]of ORTH){const r=u.r+dr,c=u.col+dc;if(r>=0&&r<G.board.length&&c>=0&&c<COLS&&!G.board[r][c])cs.push({r,c})}return cs}if(G.over||G.turn!==u.owner||!isUnit(u)||heldByHoppu(u)||u.moved||u.tapped||u.kw.pinned||u.noMoveUntil>=G.turnNo)return[];if(u.isLeader&&!leaderMoves(u))return[];if(isSessil(u)&&u.loc==='board')return[];if(isSick(u))return[];if(u.attacked&&(u.kw.alcance||u.kw.longo||hasK(u,'alcance')||hasK(u,'longo')))return[];
 if(u.loc==='base'){if(G.p[u.owner].actions<1)return[];const r=rearRow(u.owner),o=[];for(let c=0;c<COLS;c++)if(!G.board[r][c])o.push({r,c,fromBase:true});return o}
 if(pinnedBy(u))return[];
 const o=[];const seen=new Set();const add=m=>{const k=m.r+','+m.c;if(!seen.has(k)){seen.add(k);o.push(m)}};
 {const aq=hasK(u,'voar')&&leaderOf(u.owner)&&leaderOf(u.owner).name==='Aquilon, Decano do Conselho';const steps=1+((u.kw.move2||aq||(u.isLeader&&u.name==='Aquilon, Decano do Conselho'))?1:0)+(hasK(u,'move1')?1:0)+(u.kw.ecto==='+1 de movimento'&&isWarm(u)?1:0);const steps2=(hasDoc(1-u.owner,'Elevação das Águas')&&!hasK(u,'aquatico')&&!hasK(u,'voar'))?Math.min(steps,1):steps;
  let fr=[{r:u.r,c:u.col}];const vis=new Set([u.r+','+u.col]);for(let s=0;s<steps2;s++){const nx=[];for(const p of fr)for(const[dr,dc]of ORTH){const r=p.r+dr,c=p.c+dc,k=r+','+c;if(vis.has(k))continue;vis.add(k);if(cell(r,c)===null){add({r,c});nx.push({r,c})}}fr=nx}}
 for(const[dr,dc]of ORTH){const r=u.r+dr,c=u.col+dc;if(cell(r,c)!==null&&cell(r,c)!==undefined)
  {if((u.kw.rasante||(OPT.voar==='mob2'&&hasK(u,'voar')))&&cell(r+dr,c+dc)===null)add({r:r+dr,c:c+dc,jump:true})}}
 if((OPT.voar==='mob'||OPT.voar==='mob2'||OPT.voar==='revd')&&hasK(u,'voar'))for(const[dr,dc]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const r=u.r+dr,c=u.col+dc;if(cell(r,c)===null)add({r,c})}
 if(u.r===rearRow(u.owner)&&canBaseTake(u.owner,u))o.push({base:true});return o}
function placeOnBoard(u,r,c){u.loc='board';u.r=r;u.col=c;G.board[r][c]=u}
function doMove(u,m){const r0=u.loc==='board'?u.r:-1;u.postMove=false;if(m.fromBase){G.p[u.owner].actions--;removeFrom(u);placeOnBoard(u,m.r,m.c);log(`${u.name} sai da base.`)}
 else if(m.base){removeFrom(u);u.loc='base';u.r=-1;u.col=-1;G.p[u.owner].base.push(u);log(`${u.name} volta para a base.`)}
 else{G.board[u.r][u.col]=null;placeOnBoard(u,m.r,m.c)}
 u.moved=true;
 if(u.loc==='board'&&!hasK(u,'voar')){for(const g of orthAdjUnits(u,1-u.owner).concat(boardCards(1-u.owner).filter(x=>x.c.t==='Construção'&&Math.abs(x.r-u.r)+Math.abs(x.col-u.col)===1)))if(g.kw.guarda){dealDamage(g,u,g.kw.guarda);log(`Guarda: ${g.name} fere ${u.name}.`)}checkDeaths()}
  const inv=alive(u)&&u.loc==='board'&&u.r===rearRow(1-u.owner)&&r0!==rearRow(1-u.owner);if(inv)u.invT=G.turnNo;return inv}

// ----- energia e custos -----
function payR(p,n){const P=G.p[p];const take=Math.min(P.pool,n);P.pool-=take;n-=take;
 const src=P.energy.filter(e=>!e.tapped).sort((a,b)=>a.gen-b.gen);
 while(n>0){let e=src.find(x=>x.gen<=n)||src[src.length-1];if(!e)break;src.splice(src.indexOf(e),1);e.tapped=true;n-=e.gen;if(n<0){P.pool+=-n;n=0}}}
function oriusOf(p){return inPlay(p).find(x=>x.name==='Orius, a Fortaleza nas Nuvens'&&!x.trap)}
function discardCards(p,list,asCost){const P=G.p[p];const O=asCost?oriusOf(p):null;for(const u of list){const i=P.hand.indexOf(u);if(i<0)continue;P.hand.splice(i,1);if(O){O.under=(O.under||[]).concat([u.name]);u.loc='under';log(`Orius: ${u.name} fica sob a fortaleza.`)}else{P.grave.push(u.name);u.loc='grave'}}}
function energyBasic(p,disc){const P=G.p[p];if(P.energyPlayed||G.turn!==p)return false;{const i=P.hand.indexOf(disc);if(i<0)return false;P.hand.splice(i,1);disc.loc='exiled';P.exiled=(P.exiled||[]).concat([disc.name])}P.energy.push({name:'Recurso Básico',gen:1,tapped:false,agua:false});P.energyPlayed=true;log(`${P.name} remove ${disc.name} do jogo e ganha 1 Recurso Básico.`);return true}
function energyCard(p,u,disc){const P=G.p[p];if(P.energyPlayed||G.turn!==p||u.c.t!=='Recurso')return false;if(u.cost.D>(disc||[]).length)return false;
 discardCards(p,disc||[],true);P.hand.splice(P.hand.indexOf(u),1);const m=(u.c.h||'').match(/gera (\d)/i);const gen=m?+m[1]:1;
 P.energy.push({name:u.name,gen,tapped:gen>=2,agua:u.kw.agua});P.energyPlayed=true;log(`${P.name} joga o Recurso ${u.name}.`);
 if(u.name==='Pedreira de Coral')tutor(p,c=>c.t==='Construção','uma construção');
 if(u.name==='Correntes Térmicas'){const fl=units(p).filter(x=>x.loc==='board'&&hasK(x,'voar')&&ORTH.some(([dr,dc])=>cell(x.r+dr,x.col+dc)===null));if(fl.length){const pick=x=>{if(!x)return;const cs=ORTH.map(([dr,dc])=>({r:x.r+dr,c:x.col+dc})).filter(m=>cell(m.r,m.c)===null);const go=m=>{if(!m||!alive(x))return;removeFrom(x);placeOnBoard(x,m.r,m.c);log(`Correntes Térmicas: ${x.name} plana para outra casa.`)};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(p,cs,go,`Correntes Térmicas: para onde ${x.name} se move?`);else go(cs[0])};if(fl.length>1&&typeof window!=='undefined'&&window.__calChoose){const lb=fl.map((x,i)=>`${x.name} #${i+1}`);window.__calChoose(p,'Correntes Térmicas: qual unidade com Voar se move 1 casa?',[...lb,'Nenhuma'],c=>pick(fl[lb.indexOf(c)]))}else pick(fl[0])}}
 if(u.name==='Colmeia de Mel'){const cl=u.c.cl||'Formicus';const x=token('Larva ('+cl+')',p,1,1,{nat:'Insetos',cl,cat:'Ficha'});x.fresh=true;if(toBase(p,x))log(`${P.name}: Colmeia de Mel cria 1 ficha Larva na base.`)}
 if(u.name==='Gruta Úmida'){if(typeof window!=='undefined'&&window.__calReorder&&P.deck.length>1)window.__calReorder(p,2,'Gruta Úmida');else log(`${P.name}: Gruta Úmida olha o topo do deck.`)}
 if(u.name==='Corrente Fria'){draw(P);queueDiscard(p,1,'Corrente Fria')}
 return true}
function aiPickDiscard(p){return G.p[p].hand.slice().sort((a,b)=>totalCost(a.c)-totalCost(b.c))[0]}

// ----- efeitos de cartas -----
// alvo: 'enemyUnit','ownUnit','anyUnit','row','bounce','player'(oponente), null
const ownT=(p,f)=>units(p).filter(f||(()=>true));
const enT=(p,f)=>boardCards(1-p).filter(isUnit).filter(x=>canBeTargetedBy(x,p)).filter(f||(()=>true));
function tutor(p,f,label,qty){if(typeof window!=='undefined'&&window.__calSearch){window.__calSearch(p,f,label||'uma carta',qty||1);return null}const P=G.p[p];const i=P.deck.findIndex(n=>f(CARDS[n]));if(i<0)return null;const n=P.deck.splice(i,1)[0];shuffle(P.deck);const x=mk(n,p);x.loc='hand';P.hand.push(x);log(`${P.name} busca ${label||'uma carta'} no deck.`);return x}
// Descartes e olhadas com escolha do jogador (filas atendidas pela interface de quem escolhe)
function hasUI(){return typeof window!=='undefined'&&!!window.__calDiscard}
function queueDiscard(p,n,src,o={}){const P=G.p[p];if(!P.hand.length&&!o.after){return}if(!hasUI()){if(o.random){for(let i=0;i<n&&P.hand.length;i++){const x=P.hand[Math.floor(Math.random()*P.hand.length)];discardCards(p,[x]);log(`${P.name} descarta ${x.name} (aleatória).`)}}else discardChoice(p,n);if(o.after&&o.after.draw)drawN(p,o.after.draw);return}
 if(o.random){for(let i=0;i<n&&P.hand.length;i++){const x=P.hand[Math.floor(Math.random()*P.hand.length)];discardCards(p,[x]);log(`${src}: ${P.name} descarta ${x.name} (aleatória).`)}if(o.after&&o.after.draw)drawN(p,o.after.draw);return}
 G.discQ=(G.discQ||[]).concat([{p,n,src,bottom:!!o.bottom,after:o.after||null}])}
function queueOppPick(p,src,bottom){if(!G.p[1-p].hand.length){log(`${src}: a mão do adversário está vazia.`);return}if(!hasUI()){const P=G.p[1-p];const x=P.hand.slice().sort((a,b)=>totalCost(b.c)-totalCost(a.c))[0];discardCards(1-p,[x]);log(`${P.name} descarta ${x.name}.`);return}G.oppPickQ=(G.oppPickQ||[]).concat([{p,src,bottom:!!bottom}])}
function revealOppHand(p,src){const names=G.p[1-p].hand.map(x=>x.name);log(`${G.p[p].name} olha a mão do adversário (${src}).`);if(typeof window!=='undefined'&&window.__calShow)window.__calShow(p,`${src}: mão do adversário`,names.length?names:[])}
function queuePeek(p,src,n,deck,acts){const P=G.p[deck==='own'?p:1-p];if(!P.deck.length)return;G.peekQ=(G.peekQ||[]).concat([{p,src,n,deck,acts}])}
function discardChoice(p,n,filter){const P=G.p[p];const xs=P.hand.filter(filter||(()=>true)).sort((a,b)=>totalCost(a.c)-totalCost(b.c)).slice(0,n);discardCards(p,xs);if(xs.length)log(`${P.name} descarta ${xs.length} carta(s).`)}
function wipe(f){for(const u of[...boardCards(),...G.p[0].base,...G.p[1].base])if(f(u))destroy(u,null)}
function takeControl(t,p,until){if(!t||t.owner===p)return;if(t.origOwner===undefined)t.origOwner=t.owner;if(t.loc==='base'){const B0=G.p[t.owner].base;B0.splice(B0.indexOf(t),1);G.p[p].base.push(t)}t.owner=p;t.ctrlUntil=until;log(`${G.p[p].name} toma o controle de ${t.name}.`)}
function returnControl(t){if(!t||t.origOwner===undefined)return;const o=t.origOwner;if(alive(t)&&t.loc==='base'){const B0=G.p[t.owner].base;B0.splice(B0.indexOf(t),1);G.p[o].base.push(t)}t.owner=o;delete t.origOwner;delete t.ctrlUntil;if(alive(t))log(`${t.name} volta ao controle de ${G.p[o].name}.`)}
function bounce(t){if(t.origOwner!==undefined){returnControl(t)}removeFrom(t);const n=mk(t.name,t.owner);n.loc='hand';G.p[t.owner].hand.push(n);log(`${t.name} volta para a mão.`);aquilonDraw(t)}
function aquilonDraw(t){const L=leaderOf(t.owner);const P=G.p[t.owner];if(L&&L.name==='Aquilon, Decano do Conselho'&&isUnit(t)&&t.c.nat==='Aves'&&P.aqT!==G.turnNo){P.aqT=G.turnNo;draw(P);log('Aquilon: compra 1 carta.')}}
const MODS={'Esporo Controlador':{ctrl:1,tf:x=>!x.isLeader&&!/her[óo]i|ve[íi]culo/i.test(x.c.cat||'')&&totalCost(x.c)<=3},'Garra de Aço':{a:1,kw:{cerco:1}},'Essas Botas!':{a:2,kw:{atropelar:true}},'Exoesqueleto Reforçado':{d:1},'Escamas de Pedra':{d:1,cond:u=>u.c.nat==='Répteis'},'Asas Majestosas':{kw:{voar:true},draw:1},
 'Garras de Metal Afiadas':{a:1,kw:{mergulho:1}},'Lança Hakzam':{a:3,d:2},'Escudo de Plasma':{d:1},'Roupa de Batalha':{a:2,d:2,cond:u=>u.c.cl==='Humanos'},
 'Rifle de Precisão HkXTZ':{a:1,d:-1,kw:{sniper:true}},'Mutação Degenerativa':{a:-1,d:-1},'Ferrão Implantado':{kw:{veneno:1},cond:x=>x.c.nat==='Insetos'},'Glândula de Seda':{kw:{guarda:1},cond:x=>x.c.nat==='Aracnídeos'},'Pele Tóxica':{kw:{veneno:1},cond:x=>x.c.nat==='Anfíbios'},'Língua Elástica':{kw:{alcance:1}},'Barbatanas Serrilhadas':{a:1,kw:{sangue:true},cond:x=>x.c.nat==='Peixes'},'Escamas Blindadas':{kw:{escudo:1},cond:x=>x.c.nat==='Peixes'},'Rifle de Longo Alcance':{a:1,kw:{longo:true}},'Implante de Velocidade':{kw:{antecip:true}},'Asas Mecânicas':{kw:{voar:true}},
 'Impulso de Força':{a:2},'Impulso de Defesa':{d:2},'Impulso de Velocidade':{kw:{inic:true,antecip:true}},'Pernas Robustas':{kw:{atropelar:true}},'Membros Elásticos':{kw:{alcance:1}},'Megamutação':{a:2,d:2},
 'Adaga Envenenada':{kw:{veneno:1}},'Concha Implantada':{d:0,kw:{escudo:1},cond:u=>u.c.nat==='Moluscos'},'Coroa de Tentáculos':{kw:{multi:true}},'Armadura de Concha':{d:1},'Pulmão Adaptado':{a:1,d:1},'Presas Afiadas':{a:1,d:1,cond:u=>u.c.nat==='Mamíferos'},'Presas Peçonhentas':{kw:{veneno:2}}};
const FX={
 'Mercado Negro':{t:null,play:(p,u)=>{const P=G.p[p];const top=P.deck.slice(-3).reverse();if(!top.length)return;if(typeof window!=='undefined'&&window.__calTop){window.__calTop(p,top)}else{P.deck.splice(P.deck.length-top.length);const k=top.shift();const x=mk(k,p);x.loc='hand';P.hand.push(x);P.deck.unshift(...top);log(`${P.name} fica com 1 carta do Mercado Negro.`)}}},
 'Arrastão':{t:'row',play:(p,u,t)=>{for(const x of boardCards(1-p).filter(x=>x.r===t.row&&isUnit(x)))dealDamage(u,x,1)}},
 'Descarga Elétrica':{t:'enemyUnit',play:(p,u,t)=>{dealDamage(null,t,3);if(units(p).some(x=>x.c.cl==='Gymnotus'))for(const x of orthAdjUnits(t,1-p))dealDamage(null,x,1)}},
 'Isca de Sangue':{t:'enemyUnit',play:(p,u,t)=>{dealDamage(null,t,1);for(const x of units(p))if(hasSangue(x))x.tA+=1}},
 'Cheia do Rio':{play:(p)=>{G.p[p].aguaTurn=true;draw(G.p[p])}},
 'Redemoinho':{t:'bounce',f:x=>totalCost(x.c)<=2,play:(p,u,t)=>bounce(t)},
 'Carga de Pinças':{play:p=>{for(const x of units(p))if(x.c.nat==='Crustáceos')x.tA+=2}},
 'Muda Coletiva':{play:p=>{for(const x of units(p))if(x.c.nat==='Crustáceos'){healUnit(x,x.dmg);x.cnt++;x.attacked=true}}},
 'Círculo de Cura':{play:p=>{const n=2+(G.xR||0);for(const x of units(p))healUnit(x,n)}},
 'Bênção da Natureza':{play:p=>{const n=units(p).filter(x=>x.c.nat==='Mamíferos').length>=4?2:1;for(const x of units(p))if(x.loc==='board'&&x.c.nat==='Mamíferos'){x.tA+=n;x.tD+=n}}},
 'Feromônio de Ataque':{play:p=>{const cl={};for(const x of units(p))if(x.c.nat==='Insetos'&&x.c.cl)cl[x.c.cl]=(cl[x.c.cl]||0)+1;const list=Object.entries(cl).sort((a,b)=>b[1]-a[1]).map(e=>e[0]);const bonus=2+(G.xR||0);const go=c=>{if(!c)return;for(const x of units(p))if(x.c.nat==='Insetos'&&x.c.cl===c)x.buffs.push({a:bonus,exp:G.turnNo+1});log(`Feromônio de Ataque: unidades ${c} ganham +${bonus}/+0 até o fim da rodada.`)};if(list.length>1&&typeof window!=='undefined'&&window.__calChoose)window.__calChoose(p,'Feromônio de Ataque: qual clã?',list,go);else go(list[0])}},
 'Feromônio de Agregação':{play:p=>{if(typeof window!=='undefined'&&window.__calSearch)return tutor(p,c=>c.nat==='Insetos'&&c.t==='Unidade','até 2 unidades Insetos do mesmo clã',2);const x=tutor(p,c=>c.nat==='Insetos'&&c.t==='Unidade','uma unidade Inseto');if(x&&x.c.cl)tutor(p,c=>c.nat==='Insetos'&&c.t==='Unidade'&&c.cl===x.c.cl,'outra')}},
 'Convocar Colmeia':{play:p=>{const P=G.p[p];for(let i=0;i<5&&P.deck.length;i++){const n=P.deck.pop();if(CARDS[n].t==='Unidade'&&CARDS[n].nat==='Insetos'){const x=mk(n,p);x.loc='hand';P.hand.push(x)}else P.grave.push(n)}log('Convocar Colmeia revela 5 cartas.')}},
 'A Serviço da Rainha!':{play:p=>{const P=G.p[p];while(P.deck.length){const n=P.deck.pop();if(CARDS[n].t==='Unidade'&&CARDS[n].nat==='Insetos'){const x=mk(n,p);const cells=placementCells(p,x);if(cells.length)placeOnBoard(x,cells[0].r,cells[0].c);else toBase(p,x);log(`A serviço da rainha: ${n} entra em jogo.`);break}else P.grave.push(n)}}},
 'Matar Hospedeiro':{t:'enemyUnit',f:x=>totalCost(x.c)<=4,play:(p,u,t)=>{destroy(t,null);tutor(p,c=>c.nat==='Insetos'&&c.t==='Unidade','uma unidade Inseto')}},
 'Sol do Meio-Dia':{play:p=>{for(const x of units(p))if(x.c.nat==='Répteis')x.buffs.push({a:1,d:1,exp:G.turnNo+2})}},
 'Sabedoria Transcendente':{play:p=>{drawN(p,5);queueDiscard(p,2,'Sabedoria Transcendente')}},
 'Explosão Solar':{play:p=>wipe(isUnit)},
 'Ceifar Almas':{play:p=>{let n=0;for(const x of boardCards().filter(x=>isUnit(x)&&(x.r===1||x.r===2))){destroy(x,null);n++}healPlayer(p,n)}},
 'Benefício Sapiente':{play:p=>healPlayer(p,G.p[p].hand.length)},
 'Ventos Favoráveis':{play:p=>{for(const x of units(p))if(x.c.nat==='Aves')x.tKw.inic=true}},
 'Área de Nidificação':{play:p=>{const cl={};for(const x of units(p))if(x.c.cl)cl[x.c.cl]=(cl[x.c.cl]||0)+1;drawN(p,Object.values(cl).reduce((s,v)=>s+Math.floor(v/2),0))}},
 'Nova Tecnologia Disponível':{play:p=>{drawN(p,2);queueDiscard(p,1,'Nova Tecnologia Disponível')}},
 'Vantagem Tática':{play:p=>{for(const x of ownT(p,x=>x.loc==='board').sort((a,b)=>atk(b)-atk(a)).slice(0,2))x.buffs.push({a:1,d:1,exp:G.turnNo+1})}},
 'Temporada de Caça':{play:p=>{const o=1-p;const opts=[G.p[o].nat,...new Set(inPlay(o).filter(x=>isUnit(x)&&x.c.cl&&!/^o da/.test(x.c.cl)).map(x=>x.c.cl))].filter(Boolean);const go=k=>{if(!k)return;G.p[p].hunt={k,t:G.turnNo};log(`Temporada de Caça: suas Aves ganham Inimigo ${k} 1 até o fim do turno.`)};if(opts.length>1&&typeof window!=='undefined'&&window.__calChoose)window.__calChoose(p,'Temporada de Caça: qual presa?',opts,go);else go(opts[0])}},
 'Trégua do Conselho':{t:'anyUnit',play:(p,u,t)=>{t.truceT=G.turnNo;log(`Trégua: ${t.name} não ataca nem pode ser atacada até o fim do turno.`)}},
 'Teias Escondidas':{play:p=>{G.p[1-p].webT=G.turnNo+1;log('Teias Escondidas: unidades inimigas sem Voar não se movem até o seu próximo turno.')}},
 'Canhão de Íons':{t:'enemyAny',f:x=>!x.isLeader,play:(p,u,t)=>{dealDamage({kw:{cerco:2},mods:[],tKw:{},c:{}},t,8)}},
 'Dominação Mental':{t:'enemyUnit',f:x=>!x.isLeader&&totalCost(x.c)<=3,play:(p,u,t)=>{takeControl(t,p,G.turnNo+1);t.fresh=false;t.moved=false;t.attacked=false;t.tapped=false;log(`Dominação Mental: ${t.name} pode mover e atacar neste turno.`)}},
 'Mutação Espontânea':{t:'ownUnit',f:x=>x.c.nat==='Mutantes',play:(p,u,t)=>{const P=G.p[p];const ns=[...new Set(P.deck.filter(n=>CARDS[n]&&CARDS[n].t==='Modificação'&&/muta/i.test(CARDS[n].cat||'')))];if(!ns.length){log('Mutação Espontânea: nenhuma Modificação Mutação no deck.');return}const go=n=>{if(!n)n=ns[0];const i=P.deck.indexOf(n);if(i<0||!alive(t))return;P.deck.splice(i,1);shuffle(P.deck);t.mods.push(Object.assign({name:n},MODS[n]||{}));log(`Mutação Espontânea: ${t.name} recebe ${n}.`);dealDamage(null,t,1);log(`${t.name} recebe 1 de dano.`);checkDeaths()};if(ns.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(p,'Mutação Espontânea: qual Modificação?',ns,go);else go(ns[0])}},
 'Sucessão':{play:p=>{const P=G.p[p];const gs=[...new Set(P.grave.filter(n=>CARDS[n]&&CARDS[n].t==='Unidade'&&CARDS[n].nat==='Mamíferos'))];if(!gs.length){log('Sucessão: nenhuma unidade Mamíferos no cemitério.');return}const go=n=>{if(!n)n=gs[0];const i=P.grave.lastIndexOf(n);if(i<0)return;P.grave.splice(i,1);const cl=CARDS[n].cl;log(`Sucessão: ${n} é removida do jogo; busca um Mamífero ${cl}.`);tutor(p,c=>c&&c.t==='Unidade'&&c.nat==='Mamíferos'&&c.cl===cl,'uma unidade '+cl)};if(gs.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(p,'Sucessão: qual unidade do cemitério remover do jogo?',gs,go);else go(gs[0])}},
 'Raios Gama':{t:'ownUnit',f:x=>x.c.nat==='Mutantes',play:(p,u,t)=>t.buffs.push({a:3,d:1,exp:G.turnNo})},
 'Mutação Seletiva':{play:p=>tutor(p,c=>c.t==='Modificação'&&/muta/i.test(c.cat||''),'uma Mutação')},
 'N.U.K.E.':{play:p=>wipe(x=>!x.isLeader&&(isUnit(x)||x.c.t==='Construção'))},
 'Eclipse Lunar':{play:p=>{G.p[p].pool+=2}},
 'Canção Hipnotizante':{play:p=>queueDiscard(1-p,1,'Canção Hipnotizante')},
 'Frustrar Planos':{play:p=>{for(const q of[0,1]){const n=G.p[q].hand.length;discardCards(q,G.p[q].hand.slice());drawN(q,n);log(`Frustrar Planos: ${G.p[q].name} descarta ${n} e compra ${n}.`)}}},
 'Coaxar da Chuva':{play:p=>{const t=inPlay(p).some(x=>/templo/i.test(x.name));drawN(p,t?3:2)}},
 'Tempestade de Raios':{play:p=>{for(const x of[...boardCards()].filter(x=>isUnit(x)&&hasK(x,'voar')))dealDamage(null,x,4)}},
 'Monções':{play:p=>drawN(p,3)},
 'Inundação Prolongada':{play:p=>{const P=G.p[1-p];for(let i=0;i<5&&P.deck.length;i++)P.grave.push(P.deck.pop());log(`${P.name} descarta 5 cartas do topo do deck.`)}},
 'Sussurro na Mente':{t:'enemyUnit',f:(x)=>canWhisper(x),play:(p,u,t)=>addWhisper(t,2,p)},

 'Tempestade Psíquica':{play:p=>{queueDiscard(1-p,1,'Tempestade Psíquica');addMadness(1-p,1);draw(G.p[p])}},
 'Rasante em Formação':{play:p=>{const xs=units(p).filter(x=>hasK(x,'voar'));for(const x of xs){x.tA+=1;x.tKw.move1=true}log(`Rasante em Formação: ${xs.length} unidade(s) com Voar ganham +1/+0 e +1 casa de movimento.`)}},
 'Decreto da Octarquia':{play:p=>{const P=G.p[1-p];const cnt={};for(const u of P.hand)cnt[u.c.t]=(cnt[u.c.t]||0)+1;const t=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];P.blockType=t?t[0]:'Unidade';P.blockUntil=G.turnNo+2;log(`Decreto: ${P.name} não pode jogar ${P.blockType} até o fim da próxima rodada.`)}},
 'Sabedoria das Profundezas':{play:p=>drawN(p,2)},
 'Afogar Memórias':{t:'enemyUnit',f:x=>totalCost(x.c)<=2,play:(p,u,t)=>{removeFrom(t);t.loc='deck';G.p[t.owner].deck.unshift(t.name);log(`${t.name} vai para o fundo do deck.`)}},
 'Maré Vermelha':{play:p=>{for(const x of[...boardCards(),...G.p[0].base,...G.p[1].base].filter(isUnit)){const k=x.c.nat==='Moluscos'?1:2;x.tA-=k;x.tD-=k}}},
 'Ecos do Abismo':{play:p=>{const P=G.p[p];const top=P.deck.slice(-3).reverse();if(!top.length)return;if(typeof window!=='undefined'&&window.__calTop){window.__calTop(p,top,'Ecos do Abismo')}else{P.deck.splice(P.deck.length-top.length);top.sort((a,b)=>totalCost(CARDS[b])-totalCost(CARDS[a]));const keep=top.shift();const x=mk(keep,p);x.loc='hand';P.hand.push(x);P.deck.unshift(...top)}}},
 'Regeneração Celular':{play:p=>{for(const x of ownT(p).sort((a,b)=>b.dmg-a.dmg).slice(0,2))healUnit(x,x.dmg)}},
 'Revoada':{play:p=>spawnLarvae(p,3,'Formicus')},
 'Reconstruir':{play:p=>{const c=inPlay(p).filter(x=>x.c.t==='Construção').sort((a,b)=>b.dmg-a.dmg)[0];if(c)c.dmg=0;draw(G.p[p])}},
};
function placementCells(p,u){const o=[];if(u.c.t==='Unidade'||(u.c.t==='Construção'&&(u.kw.barreira||u.kw.onboard)))for(const r of ownRows(p))for(let c=0;c<COLS;c++)if(!G.board[r][c])o.push({r,c});return o}
function needsTarget(u){if(u.c.t==='Unidade'||u.c.t==='Construção')return'place';if(u.name==='Esporo Controlador')return'enemyUnit';if(u.c.t==='Modificação')return'ownUnit';const f=FX[u.name];return f&&f.t||null}
function validTargets(p,u){const r0=_vt(p,u);return Array.isArray(r0)?r0.filter(x=>!x||!x.isLeader||leaderOkFor(u)):r0}
function _vt(p,u){const k=needsTarget(u);if(k==='place')return placementCells(p,u);const f=FX[u.name]||{};const flt=f.f||(MODS[u.name]&&MODS[u.name].tf)||(()=>true);
 if(k==='enemyUnit')return enT(p).filter(flt);
 if(k==='enemyAny')return boardCards(1-p).filter(x=>canBeTargetedBy(x,p)).filter(flt);
 if(k==='ownUnit'){const m=MODS[u.name];return units(p).filter(x=>!m||!m.cond||m.cond(x)).filter(flt)}
 if(k==='bounce')return[...units(0),...units(1)].filter(x=>canBeTargetedBy(x,p)).filter(flt);
 if(k==='row')return[0,1,2,3].map(r=>({row:r}));return[]}
function isSupported(name){const c=CARDS[name];if(!c)return false;if(['Unidade','Construção','Recurso','Recurso Básico'].includes(c.t))return true;if(c.t==='Modificação')return!!MODS[name];if(c.t==='Doutrina')return DOCS.includes(name);return!!FX[name]}
const DOCS=['Pesquisa e Desenvolvimento','Ciclo das Chuvas','Nada É Perdido','Ninho Fértil','Maré Alta','Frenesi Alimentar','Lei do Cardume','Código de Tongata','Ciclo da Vida','Horda Devastadora','Parasitas Escondidos','Bênção dos Tartus','Seca Prolongada','Retribuição Dolorosa','Informante Infiltrado','Mente Coletiva','Peso do Abismo','Hierarquia dos Oito','Tecido Regenerativo'];
function canPlay(p,u){const P=G.p[p];if(G.over||G.turn!==p||u.c.t==='Recurso'||u.c.t==='Recurso Básico')return false;
 if(P.blockType&&P.blockUntil>=G.turnNo&&u.c.t===P.blockType)return false;
 if(needsTarget(u)&&needsTarget(u)!=='place'&&needsTarget(u)!=='row'&&!validTargets(p,u).length)return false;
 return P.actions>=1&&canAfford(p,u)&&!uniqueBlocked(p,u)}
function tokenCells(p,x,near){let cs=placementCells(p,x);if(near&&near.loc==='board'){const adj=cs.filter(c=>Math.abs(c.r-near.r)+Math.abs(c.c-near.col)===1);if(adj.length)cs=adj}const rr=rearRow(p);return cs.sort((a,b)=>(b.r===rr)-(a.r===rr)||a.c-b.c)}
// cria fichas uma a uma: retaguarda primeiro; quem cria escolhe a casa quando joga neste aparelho
function spawnTokens(p,n,make,label,near){let left=n;const step=()=>{if(left<=0||G.over)return;left--;const x=make();if(x.__merged){step();return}const cs=tokenCells(p,x,near);
 const done=c=>{if(c)placeOnBoard(x,c.r,c.c);else toBase(p,x);step()};
 if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(p,cs,done,`${label}: onde a ficha entra? (${n-left} de ${n})`);else done(cs[0]||null)};
 log(`${G.p[p].name} cria ${n} ficha(s) ${label}.`);step()}
function spawnLarvae(p,n,cl){cl=cl||'Formicus';const nm='Larva ('+cl+')';spawnTokens(p,n,()=>{if(OPT.grupoLarva){const ex=boardCards(p).find(x=>x.name===nm&&(x.grp||1)<3);if(ex){ex.cnt++;ex.grp=(ex.grp||1)+1;return{__merged:true}}}return token(nm,p,1,1,{nat:'Insetos',cl,cat:'Ficha',h:'Grupo. Não vai para o cemitério.'})},'Larva')}
function spawnSpiders(p,n,near){spawnTokens(p,n,()=>token('Aranhinha',p,1,1,{nat:'Aracnídeos',cl:'Aracnus',cat:'Ficha',h:'Veneno 1. Não vai para o cemitério.'}),'Aranhinha',near)}
function spawnTurret(p,near){spawnTokens(p,1,()=>token('Torreta',p,3,4,{nat:'Humanos',cl:'Droide',cat:'Ficha',t:'Unidade',h:'Alcance. Não vai para o cemitério.'}),'Torreta',near)}
// efeitos de texto que criam fichas (Reações, Armadilhas)
function tokensFromText(p,text,ctx){const low=(text||'').toLowerCase();let m=low.match(/crie (\d+) fichas? larva/);if(m){let n=+m[1];const m3=low.match(/; (\d+) se a unidade tiver custo total (\d+) ou mais/);if(m3&&ctx&&ctx.unit&&totalCost(ctx.unit.c)>=+m3[2])n=+m3[1];spawnLarvae(p,n,ctx&&ctx.cl||'Formicus');return true}
 m=low.match(/crie (\d+) fichas? aranhinha/);if(m){spawnSpiders(p,+m[1]);return true}return false}
function onEnter(p,u){if(isUnit(u)&&u.kw&&u.kw.meta&&!u.adult&&(leaderOf(p)&&leaderOf(p).name==='Tchala, Mãe da Lagoa')){u.metaN=(u.metaN||0)+1;log(`Tchala: ${u.name} entra com 1 marcador de Metamorfose.`);if(u.metaN>=u.kw.meta)becomeAdult(u)}if(u.name==='Túneis de Acesso'){const cs=[];for(const r of ownRows(p))for(let c=0;c<COLS;c++)if(!inPlay(p).some(x=>x.tun&&x.tun.r===r&&x.tun.c===c))cs.push({r,c});const go=m=>{if(!m)m=cs[0];if(!m)return;u.tun={r:m.r,c:m.c};log(`Túneis de Acesso cavados na coluna ${m.c+1} (${m.r===rearRow(p)?'retaguarda':'vanguarda'}).`)};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(p,cs,go,'Túneis de Acesso: em qual casa do seu campo?');else go(cs[0])}if(u.name==='Ninho Avançado'){const P=G.p[p];const av=P.hand.filter(x=>x.c.nat==='Aves'&&x.c.t==='Unidade');const go=x=>{if(!x||!P.hand.includes(x))return;P.hand.splice(P.hand.indexOf(x),1);u.under=[x.name];log(`Ninho Avançado: ${P.name} coloca ${x.name} sob o ninho.`)};if(!av.length)log('Ninho Avançado: nenhuma unidade Aves na mão.');else if(av.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(p,'Ninho Avançado: qual unidade Aves fica sob o ninho?',av.map(x=>x.name),n=>go(av.find(x=>x.name===n)));else go(av[0])}
 if(u.name==='Brontar, o Colosso Radioativo'){for(const x of[...units(0),...units(1)])if(x!==u&&x.loc==='board')dealDamage(u,x,1);log('Brontar: 1 de dano em cada outra unidade no campo de batalha.');checkDeaths()}
 if(u.name==='Capivara Pacífica'){const xs=units(p).filter(x=>x!==u&&x.c.nat==='Mamíferos'&&x.dmg>0);if(xs.length){const go=x=>{if(!x)return;healUnit(x,2);log(`Capivara Pacífica: ${x.name} recupera 2.`)};if(xs.length>1&&typeof window!=='undefined'&&window.__calChoose){const lb=xs.map((x,i)=>`${x.name} (${x.dmg} de dano) #${i+1}`);window.__calChoose(p,'Capivara Pacífica: qual unidade Mamíferos recupera 2?',lb,c=>go(xs[lb.indexOf(c)]))}else go(xs[0])}}
 if(u.name==='Ermitão Catador'){const P=G.p[p];const ms=[...new Set(P.grave.filter(n=>CARDS[n]&&CARDS[n].t==='Modificação'&&/equipamento/i.test(CARDS[n].cat||'')))];const go=n=>{if(!n||n==='Nenhuma')return;const i=P.grave.lastIndexOf(n);if(i<0)return;P.grave.splice(i,1);const m=MODS[n]||{};u.mods.push(Object.assign({name:n},m));log(`Ermitão Catador veste ${n} do cemitério.`)};if(ms.length){if(typeof window!=='undefined'&&window.__calChoose)window.__calChoose(p,'Ermitão Catador: anexar qual Equipamento do cemitério?',[...ms,'Nenhuma'],go);else go(ms[0])}}
 if(u.name==='Especialista Adaptativo'){const nats=['Humanos','Mutantes','Mamíferos','Répteis','Insetos','Aves','Aracnídeos','Anfíbios','Peixes','Moluscos','Crustáceos'];const opn=(G.p[1-p].deckNat)||nats.find(n=>inPlay(1-p).some(x=>x.c.nat===n))||nats[0];const go=n=>{u.adaptNat=n;log(`Especialista Adaptativo escolhe ${n}: Escudo 3 contra essa nação.`)};if(typeof window!=='undefined'&&window.__calChoose)window.__calChoose(p,'Especialista Adaptativo: escolha uma nação',[opn,...nats.filter(n=>n!==opn)],go);else go(opn)}
 if(u.name==='Choco Gigante')queueOppPick(p,'Choco Gigante');if(u.name==='Beija-Flor Mensageiro'){draw(G.p[p]);log('Beija-Flor Mensageiro: compra 1 carta.')}
 if(isUnit(u)&&u.c.nat==='Aves'&&hasDoc(p,'Canto da Revoada')){const P=G.p[p];if(P.avesT!==G.turnNo){P.avesT=G.turnNo;P.avesN=0}P.avesN++;if(P.avesN===2){draw(P);log('Canto da Revoada: compra 1 carta.')}}

 if(u.kw.eclosao)spawnLarvae(p,u.kw.eclosao,u.c.cl);if(u.name==='Barreira de Energia'&&u.loc==='board'){const x=token('Campo de Energia',p,0,2,{t:'Construção',cl:'',cat:'Ficha',h:'Barreira. Não vai para o cemitério.',nat:'Humanos'});const cs=placementCells(p,x).filter(c=>Math.abs(c.r-u.r)+Math.abs(c.c-u.col)===1);if(cs.length>1&&typeof window!=='undefined'&&window.__calPlace){window.__calPlace(p,x,cs,u)}else if(cs.length){placeOnBoard(x,cs[0].r,cs[0].c);x.fresh=true;log(`${G.p[p].name} cria um Campo de Energia 0/2 ao lado da Barreira.`)}else{UID--;log('Barreira de Energia: sem casa vazia adjacente para o Campo de Energia.')}}if(u.name==='Kraken, Soberano dos Oito')addMadness(1-p,2);if(u.name==='Arauto da Octarquia')addMadness(1-p,1);
 if(hasDoc(1-p,'Informante Infiltrado')&&(isUnit(u)||u.c.t==='Construção'))hurtPlayer(p,1,null);
 if(isUnit(u))G.p[p].playedUnit=true}
function playCard(p,u,target,disc,opts={}){const P=G.p[p];if(!canPlay(p,u))return false;if(target&&target.base&&!canBaseTake(p,u))return false;let k=target&&target.base?baseCost(u):effCost(p,u);let necroN=0;if(isNecro(u)){const want=opts.necro!=null?opts.necro:necroShort(p,k);const r=necroK(p,u,k,want);k=r.k;necroN=r.n}if(!canAffordK(p,k))return false;if(necroN){let ex;if(opts.necroIdx&&opts.necroIdx.length===necroN){const ix=opts.necroIdx.slice().sort((a,b)=>b-a);ex=ix.map(i=>P.grave.splice(i,1)[0]).filter(Boolean)}else ex=P.grave.splice(0,necroN);P.exiled=(P.exiled||[]).concat(ex);log(`Necrófago: ${P.name} remove ${necroN} carta(s) do cemitério para pagar ${u.name}.`)}if(k.D>(disc||[]).length)return false;
 markCost(p,u);if(k.zero){P.zeroT=G.turnNo;log('Unidade Zero: a primeira unidade Droide/Ciborgue do turno custa 1R a menos.')}if(k.bigUse){P.bigPool-=k.bigUse;log(`Ostrys: ${k.bigUse} energia de pérola usada em ${u.name}.`)}P.actions--;payR(p,k.R);discardCards(p,(disc||[]).slice(0,k.D),true);P.hand.splice(P.hand.indexOf(u),1);if(u.c.t==='Construção'&&P.consDisc)clearConsDisc(p);
 {const L=leaderOf(p);if(L&&L.name==='Brakkar, Rei-Pinça de Tongata'&&u.c.t==='Construção'&&P.brakkarT!==G.turnNo){P.brakkarT=G.turnNo;P.actions++;log('Brakkar: a primeira construção do turno não gasta ação.')}}
 {const L=leaderOf(p);if(L&&L.name==='Rhatta, Matriarca dos Túneis'&&u.c.t==='Unidade'&&u.c.cl==='Rodentus'&&P.rhattaT!==G.turnNo){P.rhattaT=G.turnNo;P.actions++;log('Rhatta: a primeira unidade Rodentus do turno não gasta ação.')}
  if(L&&L.name==='Kaimar, Senhor do Lodo'&&opts.hidden&&u.kw.tocaia&&P.kaimarT!==G.turnNo){P.kaimarT=G.turnNo;P.actions++;log('Kaimar: a primeira unidade oculta do turno não gasta ação.')}}
 const t=u.c.t,nm=P.name;
 if(t==='Unidade'||t==='Construção'){u.fresh=true;u.inT=G.turnNo;if(target&&target.base){u.loc='base';P.base.push(u)}else placeOnBoard(u,target.r,target.c);
  if(opts.hidden&&u.kw.tocaia)u.hidden=true;log(u.hidden?`${nm} joga uma carta oculta.`:`${nm} joga ${u.name}${u.loc==='base'?' na base':''}.`);onEnter(p,u);checkDeaths();return true}
 if(t==='Doutrina'){u.loc='doc';P.docs.push(u);log(`${nm} joga a Doutrina ${u.name}.`);return true}
 if(t==='Modificação'){const m=MODS[u.name]||{};target.mods.push(Object.assign({name:u.name,uid:u.uid},m));log(`${nm} equipa ${u.name} em ${target.name}.`);if(m.draw)drawN(p,m.draw);if(m.ctrl)takeControl(target,p,'esporo');return true}
 log(`${nm} joga ${u.name}.`);if(opts.defer){P.grave.push(u.name);u.loc='grave';return 'defer'}const f=FX[u.name];if(f)f.play(p,u,target);
 P.grave.push(u.name);u.loc='grave';checkDeaths();return true}

// ----- habilidades ativadas -----
// tap: vira; cost {R,D}; t: alvo; use(u,t)
function ninhoKw(c){const names=(typeof CALKW!=='undefined'?CALKW:[]);return(c.h||'').split(/[;.]\s*/).map(x=>x.trim()).filter(x=>x&&names.some(k=>k!=='ativar'&&k!=='sacrifique'&&k!=='preparar'&&x.toLowerCase().startsWith(k))).join('; ')}
const AB={
 'Esquadrão Antipraga':{label:'Ativar: 2 de dano em cada unidade Insetos inimiga na coluna',tap:1,board:1,use:u=>{const l=units(1-u.owner).filter(x=>x.loc==='board'&&x.col===u.col&&x.c.nat==='Insetos'&&alive(x));for(const x of l)dealDamage(null,x,2);log(`Esquadrão Antipraga: 2 de dano em ${l.length} unidade(s) Insetos.`)}},
 'Tanque de Mutagênico':{label:'Ativar: uma unidade Mutantes sua ganha +2/+0 no turno',tap:1,t:'ownUnit',f:(u,x)=>x.c.nat==='Mutantes',use:(u,t)=>{t.tA+=2;log(`Tanque de Mutagênico: ${t.name} ganha +2/+0 até o fim do turno.`)}},
 'Ninho Aquecido':{label:'Ativar: remova 2 de dano de uma unidade Répteis sua',tap:1,t:'ownUnit',f:(u,x)=>x.c.nat==='Répteis'&&x.dmg>0,use:(u,t)=>{const h=healUnit(t,2);log(`Ninho Aquecido: ${t.name} remove ${h} de dano.`)}},
 'Basilisco do Sol':{label:'Ativar: a unidade inimiga alvo recebe -2/-0 até o fim da rodada',tap:1,t:'enemyUnit',use:(u,t)=>{t.buffs.push({a:-2,exp:G.turnNo+1});log(`Basilisco do Sol: ${t.name} recebe -2/-0 até o fim da rodada.`)}},
 'Bardo Andarilho':{label:'1R, Ativar: uma unidade alvo não pode atacar neste turno',tap:1,R:1,t:'anyUnit',use:(u,t)=>{t.noAttackUntil=Math.max(t.noAttackUntil||0,G.turnNo);log(`Bardo Andarilho: ${t.name} não pode atacar neste turno.`)}},
 'Acampamento Rebelde':{label:'Ativar: crie 1 ficha Desertor 1/1 na base (máx. 2)',tap:1,cond:u=>[...G.p[u.owner].base,...boardCards(u.owner)].filter(x=>x.name==='Desertor').length<2,use:u=>{const P=G.p[u.owner];const x=token('Desertor',u.owner,1,1,{nat:'Rebelde',cl:'Desertor',cat:'Ficha'});x.fresh=true;if(toBase(u.owner,x))log(`${P.name}: Acampamento Rebelde cria 1 ficha Desertor na base.`)}},
 'Turuí, o Grande Poraquê':{label:'Ativar: 2 de dano nos inimigos adjacentes',tap:1,board:1,use:u=>{for(const x of orthAdjUnits(u,1-u.owner))dealDamage(null,x,2)}},
 'Poraquê Gerador':{label:'Ativar: 2 de dano numa unidade inimiga adjacente ou na diagonal próxima',tap:1,board:1,t:'enemyUnit',f:(u,x)=>x.loc==='board'&&Math.abs(x.r-u.r)<=1&&Math.abs(x.col-u.col)<=1,use:(u,t)=>dealDamage(null,t,2)},
 'Catapulta de Conchas':{label:'1R, Ativar: 2 de dano no tabuleiro',tap:1,R:1,t:'enemyAny',use:(u,t)=>dealDamage(u,t,2)},
 'Grito Estridente':{label:'Ativar: alvo recebe -1/-2 no turno',tap:1,board:1,t:'enemyUnit',use:(u,t)=>{t.tA-=1;t.tD-=2}},
 'Ladrão Esguio':{label:'Ativar: compre 1 e descarte 1',tap:1,use:u=>{draw(G.p[u.owner]);queueDiscard(u.owner,1,'Ladrão Esguio')}},
 'Contrabandista':{label:'Ativar: descarte 1 e compre 1',tap:1,cond:u=>G.p[u.owner].hand.length>0,use:u=>queueDiscard(u.owner,1,'Contrabandista',{after:{draw:1}})},
 'Drone de Investigação':{label:'Ativar: olhe a carta do topo do seu deck (pode ir para o fundo)',tap:1,use:u=>queuePeek(u.owner,'Drone de Investigação',1,'own',['bottom'])},
 'Batedor Desertor':{label:'1D, Ativar: olhe o topo do deck do adversário; se for unidade, compre 1',tap:1,D:1,use:u=>{const p=u.owner,o=G.p[1-p];const top=o.deck[o.deck.length-1];if(!top){log('Batedor Desertor: o deck do adversário está vazio.');return}const un=CARDS[top]&&CARDS[top].t==='Unidade';log(`Batedor Desertor: o topo do deck de ${o.name} é ${top}${un?'; uma unidade, '+G.p[p].name+' compra 1 carta':''}.`);if(un)draw(G.p[p]);if(typeof window!=='undefined'&&window.__calShow)window.__calShow(p,'Batedor Desertor: topo do deck do adversário',[top])}},
 'Coruja Vigia':{label:'Ativar: olhe o topo do deck do adversário (pode ir para o fundo)',tap:1,use:u=>queuePeek(u.owner,'Coruja Vigia',1,'opp',['bottom'])},
 'Vigia Noturno':{label:'1D;1R, Ativar: o adversário escolhe 1 carta da mão dele para ir ao fundo do deck',tap:1,D:1,R:1,use:u=>queueDiscard(1-u.owner,1,'Vigia Noturno',{bottom:true})},
 'Patrulheiros do Bosque':{label:'Ativar: olhe o topo do seu deck (pode ir para o fundo)',tap:1,use:u=>queuePeek(u.owner,'Patrulheiros do Bosque',1,'own',['bottom'])},
 'Prole Abençoada':{label:'1R, Sacrifique: busque uma unidade Anfíbios',R:1,sac:1,use:u=>tutor(u.owner,c=>c.nat==='Anfíbios'&&c.t==='Unidade','uma unidade Anfíbios')},
 'Diatus':{label:'1R, Ativar: Parasitar 2',tap:1,R:1,board:1,t:'enemyUnit',f:(u,x)=>!/herói|líder/i.test(x.c.cat||''),use:(u,t)=>{t.eggs+=2;t.eggsBy=u.owner;log(`${t.name} recebe 2 ovos.`)}},
 'Matriarca Pulgão':{label:'Ativar: crie ficha Pulgão 0/2 na base',tap:1,use:u=>{const x=token('Pulgão (ficha)',u.owner,0,2,{h:'Sacrifique: gere 1 energia.',nat:'Insetos',cl:'Sternhus'});x.fresh=false;toBase(u.owner,x)}},
 'Esquadrão Bombardeiro':{label:'1R, Ativar: 1 de dano em todas as unidades inimigas',tap:1,R:1,board:1,use:u=>{for(const x of boardCards(1-u.owner).filter(isUnit))dealDamage(null,x,1)}},
 'Hipnotizador Exuberante':{label:'1R, Ativar: o adversário descarta 1 carta',tap:1,R:1,use:u=>queueDiscard(1-u.owner,1,'Hipnotizador Exuberante')},
 'Apache 2V':{label:'Ativar: 2 de dano numa unidade com Voar',tap:1,board:1,t:'enemyUnit',f:(u,x)=>hasK(x,'voar'),use:(u,t)=>dealDamage(null,t,2)},
 'Daggoon':{noReact:1,label:'1R: teleporta para uma casa vazia do campo de batalha (1 vez por turno, antes de atacar)',R:1,board:1,cond:u=>!u.attacked&&u.dagT!==G.turnNo,use:u=>{u.dagT=G.turnNo;const cs=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(G.board[r][c]===null)cs.push({r,c});if(!cs.length)return;const go=c=>{if(!c||!alive(u))return;const from={r:u.r,c:u.col};const r0=u.r;G.board[u.r][u.col]=null;placeOnBoard(u,c.r,c.c);u.moved=true;log(`Daggoon se teleporta para outra casa.`);const inv=c.r===rearRow(1-u.owner)&&r0!==c.r;if(typeof window!=='undefined'&&window.__calAfterMove)window.__calAfterMove(u,inv,from)};if(typeof window!=='undefined'&&window.__calCell)window.__calCell(u.owner,cs,go,'Daggoon: para onde?');else go(cs[0])}},
 'Olho Laser':{label:'Ativar: dano igual ao Ataque (campo de batalha, ou base se estiver invadindo)',tap:1,board:1,t:'enemyAll',f:(u,x)=>(x.loc==='board'&&isUnit(x))||(x.loc==='base'&&!x.isLeader&&invadedBase(u)),use:(u,t)=>dealDamage(null,t,atk(u))},
 'Gigante da Pradaria':{label:'2D: dano igual ao custo total das cartas descartadas',D:2,t:'enemyAll',f:(u,x)=>x.loc==='board',use:(u,t)=>{const n=G.__discSum||0;dealDamage(null,t,n);log(`Gigante da Pradaria arremessa: ${n} de dano em ${t.name}.`)}},
 'Eckiix, o Protetor':{label:'1D: protege suas unidades a até 1 casa (diagonal conta) até o fim do turno',D:1,board:1,use:u=>{G.p[u.owner].eck={uid:u.uid,t:G.turnNo};log('Eckiix assume a guarda: o dano de combate em suas unidades vizinhas vai para ele até o fim do turno.')}},
 'Hoppu Yasai, o Lutador':{label:'Ativar: imobiliza uma unidade (sem atacar, defender, mover; -1/-1) enquanto Hoppu ficar virado',tap:1,t:'enemyUnit',use:(u,t)=>{t.hoppu=u.uid;checkDeaths()}},
 'Coletor Subterrâneo':{label:'Ativar: gere 1 energia',tap:1,use:u=>{G.p[u.owner].pool++}},
 'Casamata':{noReact:1,label:'Uma unidade Soldado sua adjacente entra na Casamata (máx. 4)',board:1,t:'ownUnit',cond:u=>(u.held||[]).length<4,f:(u,x)=>x!==u&&x.loc==='board'&&!x.isLeader&&/soldado/i.test(x.c.cat||'')&&Math.abs(x.r-u.r)+Math.abs(x.col-u.col)===1,use:(u,t)=>{removeFrom(t);t.loc='held';u.held=(u.held||[]).concat([t]);u.under=u.held.map(x=>x.name);log(`${t.name} entra na Casamata (${u.held.length}/4).`)}},
 'Lagoa de Recuperação':{noReact:1,label:'Ativar: coloque a unidade guardada numa casa vazia sua',tap:1,cond:u=>!!u.held1&&G.turnNo>u.held1.t+1&&ownRows(u.owner).some(r=>G.board[r].some(c=>c===null)),use:u=>{const n=u.held1.name;const cs=[];for(const r of ownRows(u.owner))for(let c=0;c<COLS;c++)if(G.board[r][c]===null)cs.push({r,c});const go=m=>{if(!m||!u.held1)return;u.held1=null;u.under=[];const x=mk(n,u.owner);x.fresh=true;placeOnBoard(x,m.r,m.c);log(`Lagoa de Recuperação devolve ${n} ao campo.`);onEnter(u.owner,x);checkDeaths()};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(u.owner,cs,go,'Lagoa de Recuperação: em qual casa?');else go(cs[0])}},
 'Metamorfo Acelerado':{noReact:1,label:'2R: vira cópia de uma unidade (custo total até 3, não Líder, não Herói) até o fim da rodada',R:2,t:'anyUnit',f:(u,x)=>x!==u&&!x.isLeader&&!/her[óo]i/i.test(x.c.cat||'')&&totalCost(x.c)<=3&&!x.hidden,use:(u,t)=>{if(!u.cSave){u.cSave=u.c;u.kwCopySave=u.kw}u.c=Object.assign({},t.c);u.kw=kwOf(t.c);u.copyUntil=G.turnNo+1;log(`Metamorfo Acelerado vira uma cópia de ${t.name} (${t.c.a}/${t.c.d}).`)}},
 'Lar de Expurgo':{label:'Sacrifique: cancele a Tática/Reação em resposta, ou remova do jogo uma Doutrina',sac:1,use:u=>{const W=G.resp;if(W&&W.ev.kind==='play'&&(W.ev.ctype==='Tática'||W.ev.ctype==='Reação')&&W.ev.by!==u.owner){W.cancel=true;log(`Lar de Expurgo: ${W.ev.name} será cancelada.`);return}const ds=[...G.p[1-u.owner].docs,...G.p[u.owner].docs];if(!ds.length){log('Lar de Expurgo: não há Doutrina para remover.');return}const go=n=>{const d=ds.find(x=>x.name===n)||ds[0];const P=G.p[d.owner];P.docs.splice(P.docs.indexOf(d),1);d.loc='exile';log(`Lar de Expurgo remove do jogo a Doutrina ${d.name}.`)};if(ds.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(u.owner,'Lar de Expurgo: qual Doutrina remover do jogo?',ds.map(x=>x.name),go);else go(ds[0].name)}},
 'Psicozangão':{label:'Ativar: a Tática do adversário que mira uma unidade dele passa a mirar o Psicozangão',tap:1,cond:u=>G.turn!==u.owner&&(!G.resp||psiOk(u)),use:u=>{if(!psiOk(u)){log('Psicozangão: não há carta para desviar.');return}G.resp.after.fx.t={uid:u.uid};log(`Psicozangão desvia ${G.resp.ev.name} para si.`)}},
 'Unidade Zero, a Mente da Fábrica':{noReact:1,label:'Ativar: sacrifique 2 fichas Sucata e compre 1 carta',tap:1,cond:u=>inPlay(u.owner).filter(x=>x.name==='Sucata').length>=2,use:u=>{const ss=inPlay(u.owner).filter(x=>x.name==='Sucata').slice(0,2);for(const x of ss){removeFrom(x);x.loc='exile'}draw(G.p[u.owner]);log('Unidade Zero recicla 2 Sucatas e compra 1 carta.')}},
 'Ozzrak, o Reator Vivo':{label:'Ativar: uma unidade Mutantes sua ganha Instável +1/+0',tap:1,t:'ownUnit',f:(u,x)=>x!==u&&x.c.nat==='Mutantes'&&!x.isLeader&&!/her[óo]i/i.test(x.c.cat||'')&&!x.kw.instavel,use:(u,t)=>{t.kw.instavel='+1/+0';log(`Ozzrak: ${t.name} fica Instável.`)}},
 'Ichnea, a Mãe Parasitoide':{label:'Ativar: Parasitar 1 numa unidade inimiga que recebeu dano neste turno',tap:1,t:'enemyUnit',f:(u,x)=>x.dmgT===G.turnNo&&!x.isLeader&&!/her[óo]i/i.test(x.c.cat||''),use:(u,t)=>{t.eggs+=1;t.eggsBy=u.owner;log(`Ichnea oviposita em ${t.name} (1 ovo).`)}},
 'Mbói-Ára, Senhora das Descargas':{label:'1R, Ativar: desvire uma unidade Gymnotus sua',tap:1,R:1,t:'ownUnit',f:(u,x)=>x!==u&&x.c.cl==='Gymnotus'&&x.tapped,use:(u,t)=>{t.tapped=false;log(`Mbói-Ára recarrega ${t.name}.`)}},
 'Ostrys, Mãe-Pérola do Recife Antigo':{label:'Ativar: gere 1 energia (só para unidades de custo total 4 ou mais)',tap:1,use:u=>{const P=G.p[u.owner];P.bigPool=(P.bigPool||0)+1;log('Ostrys gera 1 energia de pérola (só para unidades de custo total 4+).')}},
 'Xamã da Chuva':{label:'Ativar: gere 1 energia',tap:1,use:u=>{G.p[u.owner].pool++}},
 'Ninja do Pântano':{label:'1R, Ativar: 2 de dano numa unidade',tap:1,R:1,board:1,t:'enemyUnit',use:(u,t)=>dealDamage(null,t,2)},
 'Destruidor Subterrâneo':{label:'Ativar: dano = Ataque numa construção',tap:1,board:1,t:'enemyAny',f:(u,x)=>x.c.t==='Construção',use:(u,t)=>dealDamage(null,t,atk(u))},
 'Vidente':{label:'1R, Ativar: olhe a mão do adversário e escolha 1 para ele descartar',tap:1,R:1,use:u=>queueOppPick(u.owner,'Vidente')},
 'Templo da Inspiração':{label:'Ativar: unidade sua ganha +2/+0',tap:1,t:'ownUnit',use:(u,t)=>t.buffs.push({a:2,exp:G.turnNo+1})},
 'Sépia Hipnótica':{label:'Ativar: Sussurro 1 numa unidade inimiga',tap:1,t:'enemyUnit',f:(u,x)=>canWhisper(x),use:(u,t)=>addWhisper(t,1,u.owner)},
 'Náutilo Ancião':{label:'Ativar: olhe as 2 primeiras cartas do seu deck; 1 vai para a mão e a outra para o fundo',tap:1,use:u=>{const P=G.p[u.owner];const top=P.deck.slice(-2).reverse();if(!top.length){log('Náutilo Ancião: deck vazio.');return}const go=n=>{const i=P.deck.lastIndexOf(n);if(i<0)return;P.deck.splice(i,1);const x=mk(n,u.owner);x.loc='hand';P.hand.push(x);const rest=top.filter((m,k)=>k!==top.indexOf(n));for(const r of rest){const j=P.deck.lastIndexOf(r);if(j>=0){P.deck.splice(j,1);P.deck.unshift(r)}}log(`Náutilo Ancião: ${P.name} fica com 1 carta e põe ${rest.length} no fundo do deck.`)};if(top.length>1&&typeof window!=='undefined'&&window.__calPickName)window.__calPickName(u.owner,'Náutilo Ancião: qual carta vai para a mão? (a outra vai para o fundo)',top,go);else go(top[0])}},
 'Infiltradores Suicidas':{label:'Sacrifique: destrua uma construção',sac:1,t:'enemyAny',f:(u,x)=>x.c.t==='Construção',use:(u,t)=>destroy(t,null)},
 'Lambaridis':{label:'Sacrifique: gere 1 energia',sac:1,use:u=>{G.p[u.owner].pool++}},
 'Pulgão':{label:'Sacrifique: gere 1 energia',sac:1,use:u=>{G.p[u.owner].pool++}},
 'Pulgão (ficha)':{label:'Sacrifique: gere 1 energia',sac:1,use:u=>{G.p[u.owner].pool++}},
 'Necromante Formicus':{label:'1R, Ativar: traz uma Formicus de custo até 2 do cemitério',tap:1,R:1,cond:u=>G.p[u.owner].grave.some(n=>CARDS[n].cl==='Formicus'&&CARDS[n].t==='Unidade'&&totalCost(CARDS[n])<=2),use:u=>{const P=G.p[u.owner];const i=P.grave.findIndex(n=>CARDS[n].cl==='Formicus'&&CARDS[n].t==='Unidade'&&totalCost(CARDS[n])<=2);if(i<0)return;const n=P.grave.splice(i,1)[0];const x=mk(n,u.owner);const cs=placementCells(u.owner,x);if(cs.length)placeOnBoard(x,cs[0].r,cs[0].c);else toBase(u.owner,x);log(`${n} volta do cemitério.`)}},
 'General Impiedoso':{label:'Sacrifique 1 Formicus: +1/+1 no General',cond:u=>units(u.owner).some(x=>x!==u&&x.c.cl==='Formicus'),use:u=>{const v=units(u.owner).filter(x=>x!==u&&x.c.cl==='Formicus').sort((a,b)=>totalCost(a.c)+atk(a)-totalCost(b.c)-atk(b))[0];if(v){destroy(v,null);u.cnt++}}},
 'Coletoras':{label:'Sacrifique: busca um Recurso no deck',sac:1,use:u=>tutor(u.owner,c=>c.t==='Recurso','um Recurso')},
 'B5D4':{label:'1R: +2/+0 no turno',R:1,use:u=>{u.tA+=2}},

 'Guerreiro Robusto':{label:'1D: +0/+2 no turno',D:1,use:u=>{u.tD+=2}},
 'Garça Marcial':{label:'1D: +2/+1 no turno',D:1,use:u=>{u.tA+=2;u.tD+=1}},
 'Mutante Adaptativo':{label:'1R: +2/+0 no turno',R:1,once:1,use:u=>{u.tA+=2}},
 'Médico de Batalha':{label:'Ativar: previne 3 de dano numa unidade (Reação)',tap:1,react:1,t:'ownUnit',use:(u,t)=>{t.prevent=(t.prevent||0)+3}},
 'Ixaru, Xamã das Nove Vilas':{label:'Ativar: previne 2 de dano numa unidade (Reação)',tap:1,react:1,t:'ownUnit',use:(u,t)=>{t.prevent=(t.prevent||0)+2}},
 'Uhgow Wey, o Ancião de Jhangdakan':{label:'Ativar: unidade alvo -2/-0 no turno (Reação)',tap:1,react:1,t:'enemyUnit',use:(u,t)=>{t.tA-=2}},
 'Almirante Helena Kasai, de Terra Nova':{label:'Ativar: mova uma unidade sua para casa vazia adjacente (Reação)',tap:1,react:1,t:'ownUnit',f:(u,x)=>x.loc==='board'&&!x.isLeader&&ORTH.some(([dr,dc])=>cell(x.r+dr,x.col+dc)===null&&x.r+dr!==rearRow(1-x.owner)),use:(u,t)=>{const cs=ORTH.map(([dr,dc])=>({r:t.r+dr,c:t.col+dc})).filter(c=>cell(c.r,c.c)===null&&c.r!==rearRow(1-t.owner));const go=c=>{G.board[t.r][t.col]=null;placeOnBoard(t,c.r,c.c);log(`Kasai move ${t.name}.`)};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(u.owner,cs,go,`Kasai: para onde ${t.name} vai?`);else if(cs.length)go(cs[0])}},
 "Nyx'theral, Voz da Octarquia":{label:'Ativar: compre 1 e descarte 1 (Reação)',tap:1,react:1,use:u=>{draw(G.p[u.owner]);queueDiscard(u.owner,1,"Nyx'theral")}},
 'Doutora Vexa, a Matriz':{label:'Ativar: +1/+1 numa unidade Mutantes sua com Modificação',tap:1,t:'ownUnit',f:(u,x)=>x.c.nat==='Mutantes'&&x.mods.length>0,use:(u,t)=>{t.cnt++}},
};
function clearConsDisc(p){const P=G.p[p];P.consDisc=0;for(const x of P.hand)if(x.costOrig){x.cost=x.costOrig;delete x.costOrig}}
function applyConsDisc(p){const P=G.p[p];P.consDisc=1;for(const x of P.hand)if(x.c.t==='Construção'&&!x.costOrig&&x.cost.D>0){x.costOrig={...x.cost};x.cost={R:x.cost.R,D:x.cost.D-1}}}
Object.assign(AB,{
 'Caranguejo Pedreiro':{label:'Ativar: próxima construção custa 1D a menos',tap:1,use:u=>applyConsDisc(u.owner)},
 'Torre do Eco Psíquico':{label:'Ativar: olhe as 2 primeiras cartas do deck do adversário',tap:1,use:u=>{if(G.p[1-u.owner].deck.length)G.peekQ=(G.peekQ||[]).concat([{p:u.owner,src:'Torre do Eco Psíquico',n:2}])}},
 'Jabuti Ancião':{label:'Ativar: compre 1 carta',tap:1,use:u=>draw(G.p[u.owner])},
 'Marih Thakas':{label:'Ativar: Trégua numa unidade alvo (Reação)',tap:1,react:1,t:'anyUnit',use:(u,t)=>{t.truceT=G.turnNo;log(`Marih Thakas media uma trégua: ${t.name} não ataca nem pode ser atacada até o fim do turno.`)}},
 'Oduru, o Mandril Rubro':{label:'Ativar, Desafio: uma unidade inimiga só pode atacar este Líder até o fim da rodada (Reação)',tap:1,react:1,t:'enemyUnit',f:(u,x)=>x.loc==='board',use:(u,t)=>{t.chal={by:u.uid,t:G.turn===t.owner?G.turnNo:G.turnNo+1};log(`${u.name} desafia ${t.name}: até o fim da rodada, ela só pode atacá-lo.`)}},
 'Orius, a Fortaleza nas Nuvens':{label:'1R, Ativar: coloque na sua mão 1 carta sob Orius',tap:1,R:1,cond:u=>(u.under||[]).length>0,use:u=>{const go=n=>{const i=u.under.indexOf(n);if(i<0)return;u.under.splice(i,1);const x=mk(n,u.owner);x.loc='hand';G.p[u.owner].hand.push(x);log(`Orius: ${G.p[u.owner].name} pega ${n} de baixo da fortaleza.`)};if(typeof window!=='undefined'&&window.__calPickName&&u.under.length>1)window.__calPickName(u.owner,'Orius: qual carta vai para a mão?',u.under.slice(),go);else go(u.under[u.under.length-1])}},
 'Ninho Avançado':{label:'1D: crie uma ficha Filhote de Ninho 2/2 com o clã e as palavras-chave da unidade sob o Ninho',D:1,cond:u=>(u.under||[]).length>0,use:u=>{const src=CARDS[u.under[0]];const cl=src.cl||'';const kws=ninhoKw(src);spawnTokens(u.owner,1,()=>token('Filhote de '+src.n,u.owner,2,2,{nat:'Aves',cl,cat:'Ficha',h:kws}),'Filhote de Ninho')}},
 'Comandante de Batalhão':{label:'1R: uma unidade Soldado sua ganha +1/+1 até o fim do turno',R:1,t:'ownUnit',f:(u,x)=>/soldado/i.test((x.c.cat||'')+' '+x.name),use:(u,t)=>{t.tA++;t.tD++}},
 'Assimilador de Corpos':{label:'1R, remova do jogo uma unidade do seu cemitério: +1/+1 até o fim do turno',R:1,cond:u=>G.p[u.owner].grave.some(n=>CARDS[n]&&CARDS[n].t==='Unidade'),use:u=>{const P=G.p[u.owner];const i=P.grave.findIndex(n=>CARDS[n]&&CARDS[n].t==='Unidade');const n=P.grave.splice(i,1)[0];P.exiled=(P.exiled||[]).concat([n]);u.tA++;u.tD++;log(`Assimilador de Corpos absorve ${n}.`)}},
 'Crisor Agni, o Acrobata':{label:'1R: mova para uma casa vazia adjacente (pode ser Reação)',R:1,react:1,board:1,cond:u=>ORTH.some(([dr,dc])=>cell(u.r+dr,u.col+dc)===null),use:u=>{const cs=ORTH.map(([dr,dc])=>({r:u.r+dr,c:u.col+dc})).filter(m=>cell(m.r,m.c)===null);const go=m=>{if(!m||!alive(u))return;removeFrom(u);placeOnBoard(u,m.r,m.c);log(`${u.name} salta para outra casa.`)};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(u.owner,cs,go,'Crisor Agni: para qual casa?');else go(cs[0])}},
 'Saltador de Adagas':{noReact:1,label:'1D: mova para uma casa vazia adjacente; depois pode atacar',D:1,board:1,cond:u=>ORTH.some(([dr,dc])=>cell(u.r+dr,u.col+dc)===null),use:u=>{const cs=ORTH.map(([dr,dc])=>({r:u.r+dr,c:u.col+dc})).filter(m=>cell(m.r,m.c)===null);const go=m=>{if(!m||!alive(u))return;removeFrom(u);placeOnBoard(u,m.r,m.c);u.moved=true;u.attacked=false;log(`${u.name} salta e pode atacar.`)};if(cs.length>1&&typeof window!=='undefined'&&window.__calCell)window.__calCell(u.owner,cs,go,'Saltador de Adagas: para qual casa?');else go(cs[0])}},
 'Candiru':{label:'Sacrifique: Parasitar 3 numa unidade inimiga adjacente (não Líder)',sac:1,board:1,t:'enemyUnit',f:(u,x)=>x.loc==='board'&&!x.isLeader&&Math.abs(x.r-u.r)+Math.abs(x.col-u.col)===1,use:(u,t)=>{t.eggs+=3;t.eggsBy=u.owner;log(`${t.name} recebe 3 ovos.`)}},
 'Altar de Sacrifício':{label:'Sacrifique 1 unidade sua: ganhe vida igual à Defesa dela',t:'ownUnit',f:(u,x)=>!x.isLeader,use:(u,t)=>{const n=dfn(t);destroy(t,null);healPlayer(u.owner,n)}},
 'Cultivo de Fungos':{label:'Remova 1 marcador de fungo: uma unidade ganha +1/+1 até o fim do turno',cond:u=>(u.fungus||0)>0,t:'anyUnit',use:(u,t)=>{u.fungus--;t.tA++;t.tD++}},
 'Cemitério de Batalha':{label:'Remova 1 marcador: gere 1 energia',cond:u=>(u.marks||0)>0,use:u=>{u.marks--;G.p[u.owner].pool++}},
  'Ostra Perlífera':{label:'Ativar: gere 1 energia',tap:1,use:u=>{G.p[u.owner].pool++}},
 'Criadouro':{label:'Ativar: crie 1 Alevino 1/1 na base',tap:1,use:u=>{const x=token('Alevino (ficha)',u.owner,1,1,{nat:'Peixes',cl:'',cat:'Ficha'});x.fresh=true;x.inT=G.turnNo;toBase(u.owner,x)}},
});
function psiOk(u){const W=G.resp;if(!W||W.ev.kind!=='play'||W.ev.by===u.owner||!W.after||!W.after.fx||!W.after.fx.t||W.after.fx.t.uid===undefined)return false;const tg=boardCards().concat(G.p[0].base,G.p[1].base).find(x=>x.uid===W.after.fx.t.uid);return!!tg&&tg.owner===W.ev.by&&canBeTargetedBy(u,W.ev.by)}
const PREVAB={};function abOf(u){const a=AB[u.name];if(a)return a;const n=u.kw&&u.kw.prevenir;if(!n)return null;return PREVAB[n]||(PREVAB[n]={label:`Prevenir ${n}: previna os próximos ${n} de dano numa unidade sua neste turno (Reação)`,tap:1,react:1,t:'ownUnit',use:(u,t)=>{t.prevent=(t.prevent||0)+n;log(`${t.name} vai prevenir ${n} de dano neste turno.`)}})}
function genAb(u){if(abOf(u))return null;const h=u.c.h||'';const i=h.search(/Ativar[:,]/);if(i<0)return null;
 const pre=h.slice(Math.max(0,h.lastIndexOf('.',i-1)+1,h.lastIndexOf(';',i-1)+1),i);const R=(pre.match(/(\d)R/)||[])[1];
 const txt=h.slice(i).replace(/^Ativar[:,]\s*/,'').split(/(?<=\.)\s/)[0];return{R:R?+R:0,txt}}
function quickAbs(u){const o=[];{const ab=AB[u.name];if(ab&&(ab.R||ab.D))return o}const re=/(?:^|[.;]\s*)(\d)R:\s*([^.]+)\./g;let m;while((m=re.exec(u.c.h||'')))o.push({R:+m[1],txt:m[2]});return o}
function canQuick(u){const P=G.p[u.owner];return!G.over&&alive(u)&&!u.trap&&u.loc!=='hand'&&P.actions>=1&&quickAbs(u).length>0}
function useQuick(u,i,k){const q=quickAbs(u)[i];const P=G.p[u.owner];k=Math.max(1,k|0);if(!q||P.actions<1||q.R*k>energyAvail(u.owner))return false;
 P.actions--;payR(u.owner,q.R*k);const t=q.txt;let m,done=true;
 if((m=t.match(/remova (\d) de dano desta unidade/i)))healUnit(u,(+m[1])*k);
 else if((m=t.match(/ganha \+(\d)\/\+(\d) até o fim do turno/i))){u.tA+=(+m[1])*k;u.tD+=(+m[2])*k}
 else if((m=t.match(/ganha Escudo \+(\d) até o fim do turno/i)))u.tKw.escudo=kwN(u,'escudo')+(+m[1])*k;
 else if((m=t.match(/ganha (Atropelar|Iniciativa) até o fim do turno/i)))u.tKw[m[1].toLowerCase()==='atropelar'?'atropelar':'inic']=true;
 else done=false;
 log(`${u.name}: paga ${q.R*k}R${k>1?` (${k} vezes)`:''}. ${t}${done?'':' (efeito manual)'}.`);return true}
function hasActivation(u){return!!(u.kw.teia||casteOf(u)==='op'||AB[u.name]||genAb(u)||(u.kw.ecdise&&!u.ecdUsed)||quickAbs(u).length)}
const isReactAb=u=>{const a=abOf(u);return!!u.kw.teia||casteOf(u)==='op'||!!(a&&!a.noReact)||!!(!a&&genAb(u))||!!u.kw.escapista||(u.whisper||0)>0||/pode ser usad[ao] como rea[çc][ãa]o/i.test(u.c.h||'')};
function desmCost(u){const m=(u.c&&u.c.h||'').match(/Desmontar (\d)\s*([RD])/i);if(!m)return null;return m[2].toUpperCase()==='R'?{R:+m[1],D:0}:{R:0,D:+m[1]}}
function abilities(u){if(G.over||!alive(u))return[];const mine=G.turn===u.owner;if(!mine&&!isReactAb(u))return[];const o=[];const P=G.p[u.owner];if(P.actions<1)return o;if(isSick(u)&&mine)return o;
 if((u.whisper||0)>0&&P.actions>=2)o.push({id:'unwhisper',label:`Remover 1 Sussurro (${u.whisper}), 2 ações`,t:null});
 if(u.kw.escapista&&isUnit(u)&&!u.isLeader){const k=parseCost(u.kw.escapista.toUpperCase());if(k.R<=energyAvail(u.owner)&&k.D<=P.hand.length)o.push({id:'escape',label:`${u.kw.escapista.toUpperCase()}, Escapista: volta para a mão (Reação)`,t:null})}
 {const dm=desmCost(u);if(mine&&dm&&(u.loc==='board'||u.loc==='base')&&!u.isLeader&&dm.R<=energyAvail(u.owner)&&dm.D<=P.hand.length)o.push({id:'desm',label:`Desmontar ${dm.R?dm.R+'R':dm.D+'D'}: a carta volta para a mão`,t:null})}
 if(mine&&u.kw.ecdise&&!u.ecdUsed&&u.dmg>0&&!u.attacked&&!u.tapped&&energyAvail(u.owner)>=1)o.push({id:'ecdise',label:'1R, Ecdise (uma vez): cura todo o dano e +1/+1',t:null});
 if(u.kw.teia&&u.loc==='board'&&!u.tapped&&!(u.attacked&&isUnit(u))&&!(isSick(u)&&mine))o.push({id:'teia',label:'Teia: Ativar: unidade inimiga a até 2 casas fica Presa até o fim da rodada',t:'teia'});
 if(casteOf(u)==='op'&&hasRainha(u.owner)&&!u.tapped&&!(u.attacked&&isUnit(u))&&!(isSick(u)&&mine))o.push({id:'opEn',label:'Operária: Ativar: gere 1 energia',t:null});
 const a=abOf(u);if(a){if(a.tap&&(u.tapped||u.attacked&&isUnit(u)))return o;if(a.board&&u.loc!=='board')return o;if(a.once&&u.onceUsed===G.turnNo)return o;
  if((a.R||0)>energyAvail(u.owner)||(a.D||0)>P.hand.length)return o;if(a.cond&&!a.cond(u))return o;if(!mine&&a.noReact)return o;o.push({id:'ab',label:a.label,t:a.t||null})}
 if(!a){const g=genAb(u);if(g&&!u.tapped&&!(u.attacked&&isUnit(u))&&g.R<=energyAvail(u.owner))o.push({id:'gen',label:'Ativar (efeito manual): '+g.txt,t:null})}
 return o}
function abilityTargets(u,ab){if(ab.id==='teia')return enT(u.owner).filter(x=>x.loc==='board'&&u.loc==='board'&&Math.abs(u.r-x.r)+Math.abs(u.col-x.col)<=((leaderOf(u.owner)&&leaderOf(u.owner).name==='Araneia, a Tecelã-Mãe')?3:2));if(ab.id!=='ab')return[];const a=abOf(u);const opp=1-u.owner;const f=a.f?(x=>a.f(u,x)):(()=>true);
 if(a.t==='enemyUnit')return enT(u.owner).filter(f);if(a.t==='anyUnit')return[...units(0),...units(1)].filter(x=>canBeTargetedBy(x,u.owner)&&!x.trap).filter(f);if(a.t==='enemyAny')return boardCards(opp).filter(x=>canBeTargetedBy(x,u.owner)).filter(f);if(a.t==='enemyAll')return[...boardCards(opp),...G.p[opp].base].filter(x=>!x.trap&&!x.hidden&&canBeTargetedBy(x,u.owner)).filter(f);if(a.t==='ownUnit')return units(u.owner).filter(f);return[]}
function useAbility(u,id,t,disc){G.abSrc=u;try{return useAbility0(u,id,t,disc)}finally{G.abSrc=null}}
function useAbility0(u,id,t,disc){const ab=abilities(u).find(a=>a.id===id);if(!ab)return false;if(ab.t&&!abilityTargets(u,ab).includes(t))return false;
 const P=G.p[u.owner];P.actions--;
 if(id==='ecdise'){payR(u.owner,1);u.tapped=true;healUnit(u,u.dmg);u.cnt++;u.ecdUsed=true;log(`${u.name} usa Ecdise.`);if(u.name==='Ondara, a Lagosta Imortal'){draw(P);draw(P);log('Lagosta Imortal: compra 2 cartas.')}if(hasCons(u.owner,'Berçário de Muda')&&P.bercT!==G.turnNo){P.bercT=G.turnNo;draw(P);log('Berçário de Muda: compra 1 carta.')}checkDeaths();return true}
 if(id==='teia'){u.tapped=true;t.noMoveUntil=Math.max(t.noMoveUntil||0,G.turnNo+1);log(`${u.name} lança Teia: ${t.name} fica Presa até o fim da rodada.`);return true}
 if(id==='opEn'){u.tapped=true;P.pool++;log(`${u.name} (Operária) gera 1 energia.`);return true}
 if(id==='unwhisper'){P.actions--;u.whisper=Math.max(0,(u.whisper||0)-1);log(`${G.p[u.owner].name} afasta um Sussurro de ${u.name}.`);if(G.whQ)G.whQ=G.whQ.filter(q=>q.uid!==u.uid||u.whisper>=3);return true}
 if(id==='desm'){const k=desmCost(u);if(k.R)payR(u.owner,k.R);if(k.D){const d=disc&&disc.length?disc:P.hand.slice().sort((a,b)=>totalCost(a.c)-totalCost(b.c)).slice(0,k.D);discardCards(u.owner,d.slice(0,k.D),true)}log(`${u.name} é desmontada e volta para a mão.`);bounce(u);return true}
 if(id==='escape'){const k=parseCost(u.kw.escapista.toUpperCase());if(k.R)payR(u.owner,k.R);if(k.D){const d=disc&&disc.length?disc:P.hand.slice().sort((a,b)=>totalCost(a.c)-totalCost(b.c)).slice(0,k.D);discardCards(u.owner,d.slice(0,k.D),true)}log(`${u.name} usa Escapista.`);bounce(u);return true}
 if(id==='gen'){const g=genAb(u);if(g.R)payR(u.owner,g.R);u.tapped=true;log(`${u.name} ativa. Efeito manual: ${g.txt}`);return true}
 const a=abOf(u);if(a.R)payR(u.owner,a.R);G.__discSum=0;if(a.D){let d=disc&&disc.length?disc:[];if(d.length<a.D)d=[...d,...P.hand.filter(x=>!d.includes(x)).sort((x,y)=>totalCost(x.c)-totalCost(y.c)).slice(0,a.D-d.length)];d=d.slice(0,a.D);G.__discSum=d.reduce((s,x)=>s+totalCost(x.c),0);discardCards(u.owner,d,true)}
 if(a.tap)u.tapped=true;if(a.once)u.onceUsed=G.turnNo;
 log(`${u.name}: ${a.label}${t?' em '+t.name:''}.`);
 if(a.sac){a.use(u,t);destroy(u,null)}else a.use(u,t);checkDeaths();return true}

// ----- turnos -----
function startTurn(p){G.turn=p;G.turnNo++;G.deathsThisTurn=0;const P=G.p[p];
 for(const u of inPlay(p)){u.fresh=false;u.moved=false;u.attacked=false;u.landed=false;u.flew=false;u.tapped=(u.stayTapped||0)>=G.turnNo;u.defBy=0;u.sfUsed=false;u.tintaUsed=false}
 for(const u of inPlay(1-p)){u.defUsed=false;u.tintaUsed=false}
 for(const e of P.energy)e.tapped=false;P.actions=5;P.pool=0;P.energyPlayed=false;P.playedUnit=false;
 log(`— Turno ${G.turnNo}: ${P.name} —`);
 for(const u of units(p)){if(/^recuperar/.test(u.kw.ecto||'')&&isWarm(u)&&u.dmg>0){const n=+(u.kw.ecto.match(/\d/)||[1])[0];healUnit(u,n);log(`${u.name} (Aquecida) recupera ${n} de dano.`)}
  if(u.kw.meta&&!u.adult&&u.loc){u.metaN=(u.metaN||0)+1;log(`Metamorfose: ${u.name} ganha 1 marcador (${u.metaN}/${u.kw.meta}).`);if(u.metaN>=u.kw.meta)becomeAdult(u)}}
 if(hasDoc(p,'Ciclo das Chuvas')){const ms=units(p).filter(x=>x.kw.meta&&!x.adult&&alive(x)).sort((a,b)=>(b.kw.meta-(b.metaN||0)===1)-(a.kw.meta-(a.metaN||0)===1)||(b.metaN||0)-(a.metaN||0));const x=ms[0];if(x){x.metaN=(x.metaN||0)+1;log(`Ciclo das Chuvas: ${x.name} ganha 1 marcador de Metamorfose (${x.metaN}/${x.kw.meta}).`);if(x.metaN>=x.kw.meta)becomeAdult(x)}}
for(const x of units(1-p))if((x.whisper||0)>=3)queueWhisper(x,p);
 if(P.madness>0)G.madAsk={p};
 for(const c of inPlay(p)){if(c.name==='Cultivo de Fungos'){c.fungus=(c.fungus||0)+1;log('Cultivo de Fungos ganha 1 marcador de fungo.')}}
 if(hasCons(p,'Cidadela de Tongata'))for(const c of inPlay(p))if(c.c.t==='Construção'&&c.dmg>0)c.dmg--;
 let n=2;if(G.turnNo===1)n=OPT.draw==='first1'?1:0;else if(G.turnNo===2&&OPT.draw==='second1')n=1;
 {const L=leaderOf(p);if(L&&L.name==='Uhgow Wey, o Ancião de Jhangdakan'&&P.deck.length)G.startAsk={p,kind:'uhgow',draw:n};else{G.startAsk=null;for(let i=0;i<n;i++)draw(P)}}
 if(hasDoc(p,'Adaptação')){draw(P);queueDiscard(p,1,'Adaptação',{bottom:true})}
 for(const x of units(p))if(x.name==='Termaxa, o Ventre do Cupinzeiro'){log('Termaxa põe um ovo.');spawnLarvae(p,1,'Termitus')}
 if(hasDoc(p,'Ninho Fértil'))spawnLarvae(p,1,'Formicus');
 if(hasDoc(p,'Tecido Regenerativo'))for(const x of units(p))if(x.c.nat==='Moluscos')healUnit(x,1);
 if(hasDoc(p,'Mente Coletiva')&&G.p[1-p].deck.length){G.peekQ=(G.peekQ||[]).concat([{p,src:'Mente Coletiva',n:1}])}}
function endTurn(){const p=G.turn;clearConsDisc(p);G.endingTurn=true;const inst=units(p).filter(x=>x.kw.instavel&&alive(x));for(const x of inst){x.__ia=atk(x);x.__ir=x.r;x.__ic=x.col;x.__ib=x.loc==='board'}for(const x of inst){dealDamage(null,x,1);log(`${x.name} (Instável) recebe 1 de dano.`)}checkDeaths();for(const x of inst)if(alive(x)&&x.dmg>=dfn(x)&&(G.regenAsk||[]).includes(x.uid))x.__instPending=true;else if(alive(x))instGain(x);else if(x.__ib&&(leaderOf(p)&&leaderOf(p).name==='Ozzrak, o Reator Vivo')){const adj=[...units(0),...units(1)].filter(y=>y!==x&&alive(y)&&y.loc==='board'&&Math.abs(y.r-x.__ir)+Math.abs(y.col-x.__ic)===1);log(`Ozzrak: ${x.name} explode! 1 de dano em cada unidade adjacente${adj.length?' ('+adj.map(y=>y.name).join(', ')+')':''}.`);for(const y of adj)dealDamage(null,y,1);if(adj.length)checkDeaths()}
 for(const u of units(p))if(u.kw.ecto){const w=!(u.moved||u.attacked||u.fresh);if(w&&!u.warm)log(`${u.name} fica Aquecida.`);u.warm=w}for(const u of inPlay(p))if(isUnit(u)&&hasK(u,'voar')&&!hasK(u,'pairar')){u.landed=!(u.flew||u.moved||u.attacked||u.fresh);if(u.landed)log(`${u.name} pousa: até o próximo turno de ${G.p[p].name}, pode ser atacada por qualquer unidade.`)}
 if(hasCons(p,'Templo do Sol Poente')&&!units(p).some(x=>x.c.nat==='Répteis'&&x.attacked)){draw(G.p[p]);log('Templo do Sol Poente: compra 1 carta.')}
 {const L=leaderOf(p);if(L&&L.name==="Nyx'theral, Voz da Octarquia"&&G.p[1-p].hand.length<=3){log("Nyx'theral sussurra na mente do adversário.");addMadness(1-p,1)}}
 for(const x of units(1-p))if(x.name==='Polvo do Vazio'&&G.p[p].hand.length<=1){log(`Polvo do Vazio: ${G.p[p].name} tem a mente vazia.`);hurtPlayer(p,2,x)}
 {const L=leaderOf(p);if(L&&L.name==='Sykharn, o Usurpador'&&!(G.traps||[]).some(t=>t.owner===p)){log('Trono instável: Sykharn não controla nenhuma Armadilha.');hurtPlayer(p,1,null)}}G.p[0].aguaTurn=false;G.p[1].aguaTurn=false;
 if(hasDoc(p,'Biblioteca Viva')&&!G.p[p].playedUnit)draw(G.p[p]);
 for(const u of units(p))if(u.eggs>0){u.eggs--;if(u.eggs===0){log(`Os ovos eclodem: ${u.name} é destruída.`);const by=u.eggsBy;destroy(u,null);if(by!==undefined&&by!==u.owner&&hasDoc(by,'Parasitoides')){const cs=[];for(const r of ownRows(by))for(let c=0;c<COLS;c++)if(!G.board[r][c])cs.push({r,c});if(cs.length){const x=token('Larva (Waspus)',by,1,1,{nat:'Insetos',cl:'Waspus',cat:'Ficha',h:'Grupo. Não vai para o cemitério.'});x.fresh=true;placeOnBoard(x,cs[0].r,cs[0].c);log(`Parasitoides: uma vespa emerge do hospedeiro (Larva).`)}}}}
 for(const u of[...inPlay(0),...inPlay(1)]){if(typeof u.ctrlUntil==='number'&&G.turnNo>=u.ctrlUntil)returnControl(u);if(u.cSave&&G.turnNo>=u.copyUntil){u.c=u.cSave;u.kw=u.kwCopySave;u.cSave=null;log(`${u.name} volta à forma original.`)}}
 for(const u of[...inPlay(0),...inPlay(1)]){if(u.kwSave){u.kw=u.kwSave;u.kwSave=null}const lostD=Math.max(0,u.tD||0)+(u.buffs||[]).filter(b=>!(b.exp>G.turnNo)&&(b.d||0)>0).reduce((s,b)=>s+b.d,0);u.tA=0;u.tD=0;u.tKw={};u.buffs=u.buffs.filter(b=>b.exp>G.turnNo);if(lostD>0&&u.dmg>0){const h=Math.min(u.dmg,lostD);u.dmg-=h;log(`${u.name} perde o bônus de Defesa; o dano absorvido por ele (${h}) some junto.`)}if(u.prevent)u.prevent=0}
 G.p[p].pool=0;G.p[p].bigPool=0;for(const x of units(p))x.postMove=false;checkDeaths();
 for(const u of[...boardCards(),...G.p[0].base,...G.p[1].base])if(!u.trap&&u.doomed&&u.dmg>=dfn(u))destroy(u,null);else u.doomed=false;
 G.endingTurn=false}
const INSTK={voar:'voar',atropelar:'atropelar','aquático':'aquatico',aquatico:'aquatico',iniciativa:'inic',mobilidade:'rasante','antecipação':'antecip'};
function instGain(x){const e=(x.kw.instavel||'').toLowerCase();const m=e.match(/^\+(\d)\/\+(\d)/);if(m){x.pA=(x.pA||0)+(+m[1]);x.pD=(x.pD||0)+(+m[2]);log(`${x.name} sobrevive à instabilidade e ganha +${m[1]}/+${m[2]}.`);return}
 const k=INSTK[e];if(!k){log(`${x.name}: ganho Instável "${e}" (manual).`);return}if(x.instKw&&x.instKw[k])return;x.instKw=Object.assign({},x.instKw,{[k]:true});log(`${x.name} sobrevive à instabilidade e ganha ${x.kw.instavel}.`)}
function nadaOk(p){const P=G.p[p];return hasDoc(p,'Nada É Perdido')&&P.nadaT!==G.turnNo&&P.grave.length>0}
function nadaUse(p,i){const P=G.p[p];if(!nadaOk(p)||i<0||i>=P.grave.length)return false;const n=P.grave.splice(i,1)[0];P.nadaT=G.turnNo;P.pool++;log(`Nada É Perdido: ${P.name} remove ${n} do jogo e gera 1 energia.`);return true}
function handExcess(p){return Math.max(0,G.p[p].hand.length-8)}

// ===== cartas jogadas à mão (efeito manual), Armadilhas e Preparar =====
const isPreparar=c=>/^preparar\b/i.test(c.h||'');
const isTrapCard=c=>c.t==='Armadilha'||(c.t==='Reação'&&isPreparar(c));
function canPayCost(p,u,k){const P=G.p[p];k=k||u.cost;return k.R<=energyAvail(p)&&k.D<=P.hand.length-1}
function canPlayManual(p,u){const P=G.p[p];if(G.over||P.actions<1||!canPayCost(p,u,effCost(p,u)))return false;if(u.c.t==='Reação')return true;return G.turn===p&&!['Recurso','Recurso Básico','Armadilha'].includes(u.c.t)}
function playManual(p,u,disc){const P=G.p[p];if(!canPlayManual(p,u))return false;const k=effCost(p,u);if(k.D>(disc||[]).length)return false;
 markCost(p,u);if(k.zero){P.zeroT=G.turnNo;log('Unidade Zero: a primeira unidade Droide/Ciborgue do turno custa 1R a menos.')}if(k.bigUse){P.bigPool-=k.bigUse;log(`Ostrys: ${k.bigUse} energia de pérola usada em ${u.name}.`)}P.actions--;payR(p,k.R);discardCards(p,(disc||[]).slice(0,k.D),true);P.hand.splice(P.hand.indexOf(u),1);
 if(u.c.t==='Doutrina'){u.loc='doc';P.docs.push(u)}else{P.grave.push(u.name);u.loc='grave'}
 log(`${P.name} joga ${u.name}. Efeito manual: ${u.c.h||'(sem texto)'}`);return true}
// Armadilhas ficam embaixo da casa: não ocupam a casa, unidades entram normalmente. Uma armadilha por casa.
function trapCells(p){const T=G.traps||[];const o=[];for(const r of ownRows(p))for(let c=0;c<COLS;c++)if(!T.some(t=>!t.base&&t.r===r&&t.col===c))o.push({r,c});return o}
function canSetTrap(p,u){const P=G.p[p];return !G.over&&G.turn===p&&isTrapCard(u.c)&&P.actions>=1&&canPayCost(p,u)}
function setTrap(p,u,target,disc){const P=G.p[p];if(!canSetTrap(p,u))return false;const k=u.cost;if(k.D>(disc||[]).length)return false;
 P.actions--;payR(p,k.R);discardCards(p,(disc||[]).slice(0,k.D),true);P.hand.splice(P.hand.indexOf(u),1);
 {const L=leaderOf(p);if(L&&L.name==='Sykharn, o Usurpador'&&P.sykT!==G.turnNo){P.sykT=G.turnNo;P.actions++;log('Sykharn: a primeira Armadilha do turno não gasta ação.')}}
 u.trap=true;u.hidden=true;u.fresh=false;u.loc='trap';G.traps=G.traps||[];if(target&&target.base){u.base=true}else{u.base=false;u.r=target.r;u.col=target.c}G.traps.push(u);
 log(`${P.name} prepara uma carta virada para baixo${u.base?' na base':''}.`);return true}
function fireTrap(u){if(!u.trap||u.loc!=='trap')return false;removeFrom(u);u.loc='grave';u.hidden=false;G.p[u.owner].grave.push(u.name);
 {const L=leaderOf(u.owner);if(L&&L.name==='Sykharn, o Usurpador'){log('Sykharn: a Armadilha fere o adversário.');hurtPlayer(1-u.owner,1,L)}}
 {const m=(u.c.h||'').match(/Efeito:\s*(.*)$/i);log(`${G.p[u.owner].name} dispara ${u.name}! ${m?'Efeito: '+m[1]:(u.c.h||'')}`)}return true}
