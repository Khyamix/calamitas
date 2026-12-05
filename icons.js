/* Símbolos de energia e nação (desenhos do Calamitas, vetorizados em simbolos/). */
window.CalIcons=(function(){
const SL={'Anfíbios':'anfibios','Aracnídeos':'aracnideos','Aves':'aves','Crustáceos':'crustaceos','Humanos':'humanos','Insetos':'insetos','Mamíferos':'mamiferos','Moluscos':'moluscos','Mutantes':'mutantes','Peixes':'peixes','Répteis':'repteis','Rebelde':'rebeldes','Rebeldes':'rebeldes','Neutro':'rebeldes'};
const sl=n=>SL[n]||'rebeldes';
const img=(f,c,t)=>`<img class="ic ${c||''}" src="simbolos/${f}.svg" alt="${t||''}" draggable="false">`;
return{slug:sl,
 energy:n=>img('energia-'+sl(n)+'-g','ie','energia'),
 energyFull:n=>img('energia-'+sl(n),'ief','energia'),
 emblem:n=>img('nacao-'+sl(n),'im',n),
 emblemGlyph:n=>img('nacao-'+sl(n)+'-g','img',n),
 discard:()=>img('descarte-g','idc','descarte')}})();
