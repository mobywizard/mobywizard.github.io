'use strict'
const names="Alark|Anairith|Astre Rivahl|Atonur Koror|Bobby Schwaps|Caihron|Calian Tarr|Carson Aventus|Catyn Kalneth|Cura Tithray|Dauphine|Deena Kharib|Ennsu Doxos|Kaius Xul|Kresal Malis|Leyrah Sendahl|Linnavi|Mara Virnasi|Mareau Kohgin|Markus Andril|Mercenia|Naencie|Neithe|Noxanne|Qute Blokk|Rer'ren|Rhôzan|Rirr Rozakk|Scarlett Nash|Skoni'ulatla|Surulta Vers'hushu|Tahn Karida|Tiln'anar|Venesya|Vinri Zhal|Vraehe|Vyshtal|Véhemen|Y'vass|Zaca Vintaka|Zazriel|Bryar Scorne|Cassian Vhal|Neekai'ate|Svilena|Kalariax".split('|')
const ranks='Operative|Lord Seneschal|Incipient|Sith|Operative|Incipient|Senior Sith|Operative|Special Operative|Incipient|Lord|Sith|Senior Sith|Lord|Sith|Lord Arcanus|Sith|Senior Sith|Incipient|Sith|Sith|Senior Sith|Incipient|Operative|Sith Prime|Senior Sith|Lord Artificer|Operative|Operative|Sith|Operative|Incipient|Lord Venator|Sith|Incipient|Incipient|Lord Blademaster|Dark Lord|Shadow Hand|Sith|Lord Exemplar|Favoured Sith|Incipient|Sith|Special Operative|Lead Operative'.split('|')
const $=id=>document.getElementById(id), modal=$('modal')
const face=id=>id===45?'<span class="face kalariax"></span>':id>=41||id===21 ? '<span class="face">'+names[id].split(' ').map(n=>n[0]).join('')+'</span>' :
 '<span class="face portrait" style="background-position:'+id%7*100/6+'% '+Math.floor(id/7)*20+'%"></span>'
let room=null,onlineDraft=null
let ids=[12,37],draft,players,finished,timer
function popup(title,html,close=true){
 modal.innerHTML='<h2 id="title">'+title+'</h2>'+html+(close?'<button class="close" aria-label="Close">×</button>':'')
 if(close)modal.querySelector('.close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.oncancel=e=>{if((finished||room||onlineDraft)&&!modal.querySelector('.close'))e.preventDefault()}
function setup(){
 if(room)return roomInfo()
 draft=[...ids];matchup()
}
function matchup(){
 if(onlineDraft)return onlineSetup()
 popup('New match',draft.map((id,i)=>'<button class="pick" id="who'+i+'">'+face(id)+'<span><small>'+(i?'Opponent':'Your character')+'</small>'+names[id]+'</span></button>').join('')+
 '<button class="primary" id="begin">Start new match</button>',!finished)
 $('who0').onclick=()=>select(0);$('who1').onclick=()=>select(1)
 $('begin').onclick=()=>{ids=draft;start()}
}
function select(i,live=false){
 popup(i?'Choose opponent':'Choose your character','<input id="find" placeholder="Search characters by name or rank" aria-label="Search characters"><div id="list"></div><button id="back">Back</button>',!finished&&!onlineDraft)
 $('back').onclick=live?()=>modal.close():matchup
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 function filter(){
  $('list').innerHTML=names.map((_,j)=>j).sort((a,b)=>names[a].localeCompare(names[b])).filter(j=>j!==(live?players[1-seat].id:onlineDraft?.hostId)).filter(j=>norm(names[j]+' '+ranks[j]).includes(norm($('find').value.trim()))).map(j=>'<button class="pick" data-id="'+j+'">'+face(j)+'<span><small>'+ranks[j]+'</small>'+names[j]+'</span></button>').join('')||'<p>No characters found.</p>'
  $('list').scrollTop=0
 }
 $('list').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const id=+b.dataset.id
  if(live){
   if(id===players[1-seat].id)return filter()
   modal.close()
   return changeCharacter(id)
  }
  if(onlineDraft&&id===onlineDraft.hostId)return
  if(id===draft[1-i])draft[1-i]=draft[i]
  draft[i]=id;matchup()
 }
 $('find').oninput=filter;filter()
 if(innerWidth>620)$('find').focus()
}
$('setup').onclick=setup

function changeCharacter(id){
 if(finished||!validId(id)||id===players[1-seat].id||id===players[seat].id)return
 if(room&&!room.host){
  room.profileRequest={kind:'character',to:room.remote,id,seq:++room.profileSeq}
  room.send(room.profileRequest)
  return
 }
 players[0].id=ids[0]=id
 if(room){room.profileVersion++;broadcastState(false)}
 render()
}
