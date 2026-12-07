/* Calamitas — regras de montagem e utilidades puras (sem DOM). Funciona no navegador e no node. */
(function(G){
const NATS=['Humanos','Mutantes','Mamíferos','Répteis','Insetos','Aves','Aracnídeos','Anfíbios','Peixes','Moluscos','Crustáceos'];
const NATCOL={'Peixes':'#6090D8','Crustáceos':'#E070A0','Mamíferos':'#A3D070','Insetos':'#B8A477','Répteis':'#93A35A','Aves':'#B3EEFF','Humanos':'#FF8C8C','Mutantes':'#E08550','Aracnídeos':'#B4B4B4','Anfíbios':'#77EEE8','Moluscos':'#F5F2C8','Rebelde':'#999999','Neutro':'#999999'};
const ENCOL={'Peixes':'#2277FF','Crustáceos':'#FF4499','Mamíferos':'#74CC3A','Insetos':'#E8B000','Répteis':'#B5A642','Aves':'#45CCFF','Humanos':'#FF3D3D','Mutantes':'#FF7700','Aracnídeos':'#B09CFF','Anfíbios':'#00E5F0','Moluscos':'#E3D9A0','Rebelde':'#A0A0A0','Neutro':'#A0A0A0'};
const TYPES=['Unidade','Construção','Modificação','Doutrina','Tática','Reação','Armadilha','Recurso'];
const TYPECOL={'Unidade':'#b4533c','Construção':'#7a6a55','Modificação':'#6a5aa8','Doutrina':'#2f7f8a','Tática':'#c0742a','Reação':'#3a7d44','Armadilha':'#8a3b6b','Recurso':'#a08a1e','Líder':'#333'};
const RULES={min:40,max:60,copies:3,basicMin:8,basicMax:10,basicDefault:10};
const EXTRA=[
 {k:'Herói',d:'Segue o limite normal de cópias no deck, mas só pode haver 1 em jogo por nome.'},
 {k:'Líder',d:'Começa em jogo na base; sua Defesa substitui os 30 pontos de vida. Máximo de 1 por deck.'},
 {k:'Ficha',d:'Unidade criada por efeito. Não vai para o cemitério: sai de jogo.'},
 {k:'Água',d:'Cartas com a categoria Água ligam a habilidade Aquático das suas unidades.'},
 {k:'Gatilho',d:'Armadilha: fica virada para baixo e dispara sozinha quando a condição acontece.'}
];

function parseCost(s){
 s=String(s||'-').trim(); if(s==='-'||s==='None'||!s) return {d:0,r:0,tot:0,txt:'-'};
 let d=0,r=0; for(const p of s.split(/[;,+\s]+/)){const m=p.match(/^(\d*)([DR])$/i); if(!m) continue; const n=m[1]===''?1:+m[1]; if(m[2].toUpperCase()==='D') d+=n; else r+=n;}
 return {d,r,tot:d+r,txt:s};
}
function kwBase(k){return k.replace(/\s*\[.*?\]/,'').replace(/\s+X$/,'').replace(/:$/,'').trim();}

function prepare(raw){
 const D={cards:raw.cards,leaders:raw.leaders,terr:raw.terr,tokens:raw.tokens,basic:raw.basic,renames:raw.renames||{}};
 D.byName={}; for(const c of D.cards){c.cost=parseCost(c.c); c.enxame=/\bEnxame\b/i.test(c.h); c.heroi=/Herói/i.test(c.cat||''); D.byName[c.n]=c;}
 D.leaderBy={}; for(const l of D.leaders){D.leaderBy[l.n]=l;}
 D.terrBy={}; for(const t of D.terr){D.terrBy[t.n]=t;}
 // glossário
 const g=[]; for(const k of raw.kw) g.push({k:k.k,base:kwBase(k.k),d:k.d});
 for(const e of EXTRA) g.push({k:e.k,base:e.k,d:e.d});
 for(const t of raw.tokens) g.push({k:t.n,base:t.n,d:`Ficha ${t.a}/${t.d}${t.h?' — '+t.h:''}`});
 D.gloss={}; for(const e of g) D.gloss[e.base.toLowerCase()]=e;
 const alt=g.map(e=>e.base).sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 D.kwRe=new RegExp('(?<![\\p{L}])('+alt.join('|')+')(?![\\p{L}])','giu');
 for(const c of D.cards){c.kws=kwsIn(D,(c.h||'')+' '+(c.cat||''));}
 D.kwList=raw.kw.map(k=>kwBase(k.k)).sort((a,b)=>a.localeCompare(b,'pt'));
 return D;
}
function kwsIn(D,text){const s=new Set(); for(const m of String(text).matchAll(D.kwRe)) s.add(m[1].toLowerCase()); return [...s].map(k=>D.gloss[k]).filter(Boolean);}

function migrate(D,deck){ // nomes antigos -> novos (revisão de texto)
 let ch=false; const out={};
 for(const [k,v] of Object.entries(deck.cards)){const n=D.byName[k]?k:(D.renames[k]||D.renames[k.trim()]||k); if(n!==k) ch=true; out[n]=(out[n]||0)+v;}
 if(ch) deck.cards=out;
 if(deck.leader&&D.renames[deck.leader]){deck.leader=D.renames[deck.leader];ch=true}
 return ch;
}
function newDeck(nat){return {name:'Deck de '+nat,nat,leader:'',terr:'',basic:RULES.basicDefault,cards:{},updated:Date.now()};}
function total(deck){let n=0; for(const v of Object.values(deck.cards)) n+=v; return n;}

function validate(D,deck){
 const p=[]; const n=total(deck);
 if(n<RULES.min) p.push(`Faltam ${RULES.min-n} cartas (mínimo ${RULES.min}).`);
 if(n>RULES.max) p.push(`Sobram ${n-RULES.max} cartas (máximo ${RULES.max}).`);
 for(const [name,q] of Object.entries(deck.cards)){
  const c=D.byName[name];
  if(!c){p.push(`“${name}” não existe na versão atual.`); continue;}
  if(c.nat!==deck.nat && c.nat!=='Rebelde') p.push(`“${name}” é de ${c.nat}, não de ${deck.nat}.`);
  if(q>RULES.copies && !c.enxame) p.push(`“${name}”: ${q} cópias (máximo ${RULES.copies}).`);
 }
 if(deck.leader){const l=D.leaderBy[deck.leader]; if(!l) p.push('Líder não encontrado.'); else if(l.nat!==deck.nat) p.push(`Líder ${l.n} é de ${l.nat}.`);}
 if(deck.terr){const t=D.terrBy[deck.terr]; if(!t) p.push('Território não encontrado.'); else if(t.nat!=='Neutro'&&t.nat!==deck.nat) p.push(`Território ${t.n} é de ${t.nat}.`);}
 if(deck.basic<RULES.basicMin||deck.basic>RULES.basicMax) p.push(`Recursos Básicos: ${RULES.basicMin} a ${RULES.basicMax}.`);
 return p;
}
function cardOk(D,deck,name){const c=D.byName[name]; if(!c) return false; if(c.nat!==deck.nat&&c.nat!=='Rebelde') return false; return true;}
function maxCopies(c){return c.enxame?99:RULES.copies;}

function stats(D,deck){
 const byType={}, curve=[0,0,0,0,0,0,0]; let d=0,r=0,units=0,atk=0,def=0;
 for(const [name,q] of Object.entries(deck.cards)){const c=D.byName[name]; if(!c) continue;
  byType[c.t]=(byType[c.t]||0)+q; curve[Math.min(6,c.cost.tot)]+=q; d+=c.cost.d*q; r+=c.cost.r*q;
  if(c.t==='Unidade'){units+=q; atk+=(c.a||0)*q; def+=(c.d||0)*q;}}
 return {byType,curve,d,r,units,avgAtk:units?atk/units:0,avgDef:units?def/units:0};
}

function b64e(s){return typeof btoa!=='undefined'?btoa(unescape(encodeURIComponent(s))):Buffer.from(s,'utf8').toString('base64');}
function b64d(s){return typeof atob!=='undefined'?decodeURIComponent(escape(atob(s))):Buffer.from(s,'base64').toString('utf8');}
function encode(deck){return 'CAL1:'+b64e(JSON.stringify({n:deck.name,x:deck.nat,l:deck.leader||'',t:deck.terr||'',b:deck.basic,c:Object.entries(deck.cards)}));}
function decode(code){
 code=String(code).trim().replace(/\s+/g,''); if(!code.startsWith('CAL1:')) throw new Error('Código inválido: deve começar com CAL1:');
 const o=JSON.parse(b64d(code.slice(5)));
 if(!NATS.includes(o.x)) throw new Error('Nação desconhecida no código.');
 const cards={}; for(const [k,v] of (o.c||[])){if(typeof k==='string'&&Number.isInteger(v)&&v>0&&v<100) cards[k.slice(0,120)]=v;}
 return {name:String(o.n||'Deck importado').slice(0,60),nat:o.x,leader:String(o.l||''),terr:String(o.t||''),basic:Number.isInteger(o.b)?o.b:RULES.basicDefault,cards,updated:Date.now()};
}

const API={migrate,NATS,NATCOL,ENCOL,TYPES,TYPECOL,RULES,parseCost,prepare,kwsIn,newDeck,total,validate,cardOk,maxCopies,stats,encode,decode};
if(typeof module!=='undefined') module.exports=API; else G.CalRules=API;
})(typeof window!=='undefined'?window:globalThis);
