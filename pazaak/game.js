'use strict'
const names="Alark|Anairith|Astre Rivahl|Atonur Koror|Bobby Schwaps|Caihron|Calian Tarr|Carson Aventus|Catyn Kalneth|Cura Tithray|Dauphine|Deena Kharib|Ennsu Doxos|Kaius Xul|Kresal Malis|Leyrah Sendahl|Linnavi|Mara Virnasi|Mareau Kohgin|Markus Andril|Mercenia|Naencie|Neithe|Noxanne|Qute Blokk|Rer'ren|Rhôzan|Rirr Rozakk|Scarlett Nash|Skoni'ulatla|Surulta Vers'hushu|Tahn Karida|Tiln'anar|Venesya|Vinri Zhal|Vraehe|Vyshtal|Véhemen|Y'vass|Zaca Vintaka|Zazriel|Bryar Scorne|Cassian Vhal|Neekai'ate|Svilena|Kalariax".split('|')
const ranks='Operative|Lord Seneschal|Incipient|Sith|Operative|Incipient|Senior Sith|Operative|Special Operative|Incipient|Lord|Sith|Senior Sith|Lord|Sith|Lord Arcanus|Sith|Senior Sith|Incipient|Sith|Sith|Senior Sith|Incipient|Operative|Sith Prime|Senior Sith|Lord Artificer|Operative|Operative|Sith|Operative|Incipient|Lord Venator|Sith|Incipient|Incipient|Lord Blademaster|Dark Lord|Shadow Hand|Sith|Lord Exemplar|Favoured Sith|Incipient|Sith|Special Operative|Lead Operative'.split('|')
const $=id=>document.getElementById(id), modal=$('modal')
const face=id=>id===45?'<span class="face kalariax"></span>':id>=41||id===21 ? '<span class="face">'+names[id].split(' ').map(n=>n[0]).join('')+'</span>' :
 '<span class="face portrait" style="background-position:'+id%7*100/6+'% '+Math.floor(id/7)*20+'%"></span>'
const shuffled=a=>{
 for(let i=a.length-1;i>0;i--){
  let j=Math.floor(Math.random()*(i+1))
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
let sound=false,ctx
function tone(freq=540){
 if(!sound)return
 ctx??=new AudioContext()
 const osc=ctx.createOscillator(),gain=ctx.createGain()
 osc.frequency.value=freq
 osc.connect(gain).connect(ctx.destination)
 gain.gain.setValueAtTime(.055,ctx.currentTime)
 gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.15)
 osc.start();osc.stop(ctx.currentTime+.16)
}
function audioIcon(){
 $('audio').innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" fill="none"><path d="M3 9H7L13 4V20L7 15H3Z M16 9'+(sound?'Q19 12 16 15 M19 6Q25 12 19 18':'L22 15 M22 9L16 15')+'"/></svg>'
 $('audio').setAttribute('aria-pressed',sound)
}
$('audio').onclick=()=>{sound=!sound;audioIcon();tone()}
audioIcon()
let room=null,onlineDraft=null
let ids=[12,37],draft,players,round,active,pile,used,finished,timer,result,level=1,difficulty
const total=p=>p.board.reduce((s,c)=>s+c.v,0)
function start(){
 clearTimeout(timer)
 modal.close()
 players=ids.map(id=>({id,wins:0,hand:shuffled([1,2,3,5,-2,-3,-4,-6,'2','4']).slice(0,4)}))
 round=0
 nextSet()
}
function nextSet(){
 modal.close()
 finished=false
 round++
 pile=shuffled(Array.from({length:40},(_,i)=>i%10+1))
 for(const p of players){p.board=[];p.stood=false}
 deal(round%2)
}
function later(fn,ms=750){
 clearTimeout(timer)
 timer=setTimeout(()=>modal.open?later(fn,150):fn(),ms)
}
function deal(who){
 active=who;used=false
 const p=players[who]
 p.board.push({v:pile.pop(),type:''})
 tone(who?360:520)
 render(true)
 if(p.board.length===9||total(p)===20){
  active=-1;render()
  later(()=>complete(who,true),550)
 }else if(who===1&&!room)later(cpu)
 else if(total(p)>20&&!options(p).length){
  active=-1;render();later(()=>complete(who,true))
 }
}
function options(p){
 return p.hand.flatMap((v,i)=>v===null?[]:(typeof v==='string'?[+v,-v]:[v]).map(value=>({i,value,sum:total(p)+value}))).filter(x=>x.sum<=20)
}
function play(who,i,value){
 const p=players[who]
 p.hand[i]=null
 p.board.push({v:value,type:value>0?'plus':'minus'})
 used=true;tone(720);render(true)
}
function cpu(){
 const [me,p]=players,t=total(p),target=total(me)
 let choices=options(p).sort((a,b)=>b.sum-a.sum)
 let best=choices[0]
 if(me.stood&&t<=target){
  best=choices.filter(x=>x.sum>target).at(-1)||best
 }
 const win=me.stood&&t>target&&t<=20
 const use=t>20||(!win&&best&&(p.board.length===8||best.sum===20||
  (me.stood?best.sum>target||best.sum===target&&t>=15:best.sum>=19&&t<=17)))
 if(best&&use&&(level!==0||t>20||Math.random()>.45)){
  play(1,best.i,best.value)
  later(()=>cpuStand(),500)
 }else cpuStand()
}
function cpuStand(){
 const [me,p]=players,t=total(p)
 complete(1,me.stood?t>=total(me):t>=[15,17,18][level])
}
function complete(who,stand){
 const p=players[who],other=players[1-who]
 const t=total(p)
 if(t>20)return settle(1-who,names[p.id]+' went over 20.')
 if(p.board.length===9)return settle(who,'Nine cards without going over 20.')
 p.stood=stand||t===20
 if(other.stood&&p.stood){
  const diff=total(players[0])-total(players[1])
  return settle(diff===0?-1:diff>0?0:1,'Both players stood.')
 }
 deal(other.stood?who:1-who)
}
function settle(winner,reason){
 active=-1;finished=true
 if(winner!==-1)players[winner].wins++
 const over=players.some(p=>p.wins===3)
 result=winner===-1?'Set tied':(winner?'You lost':'You won')+(over?' the match':' the set')
 if(room){
  room.outcome={winner,reason}
  room.ready=[false,false]
 }
 render();tone(winner===0?980:250)
 if(room)return scorePanel()
 popup(result,'<p>'+reason+'</p>'+players.map(p=>'<div class="pick">'+face(p.id)+'<div><small>'+p.wins+' sets won</small>'+names[p.id]+' · '+total(p)+'</div></div>').join('')+
 '<button class="primary" id="continue">'+(over?'Rematch':'Next set')+'</button><button class="pick" id="choose">Change matchup</button>',false)
 $('continue').onclick=over?start:nextSet
 $('choose').onclick=setup
}
function card(v,type='',i){
 const button=i!==undefined,tag=button?'button':'div'
 const value=(type==='flip'?'±':type==='plus'?'+':v<0?'−':'')+Math.abs(v)
 return '<'+tag+' class="card '+type+'" '+(button?'data-i="'+i+'" '+(active!==0||used?'disabled':''):'')+'><em></em><b>'+value+'</b><svg viewBox="0 0 64 64"><use href="#crest"/></svg></'+tag+'>'
}
function render(dealt=false){
 if(room?.host&&room.playing)broadcastState()
 $('set').textContent='SET '+String(round).padStart(2,'0')
 players.forEach((p,i)=>{
  const el=$(i?'rival':'you')
  el.innerHTML='<button title="Select character" class="identity"><span class="facewrap">'+face(p.id)+'</span><strong>'+names[p.id]+'</strong><small>'+(i?(room?.playing?'Rival':'CPU'):'You')+' · '+(p.stood?'Standing':ranks[p.id])+'</small><span class="wins" aria-label="'+p.wins+' sets won">'+[1,2,3].map(n=>'<i class="'+(n<=p.wins?'lit':'')+'"></i>').join('')+'</span></button><div class="deck">'+p.board.map(c=>card(c.v,c.type)).join('')+'<div class="slot"></div>'.repeat(9-p.board.length)+'</div><div class="total"><span>Total</span><b>'+total(p)+'</b></div>'
  const identity=el.querySelector('button')
  if(room?.playing){identity.title='Online match';identity.onclick=roomInfo}
  else identity.onclick=()=>{setup();select(i)}
  if(dealt&&active===i)el.querySelectorAll('.card')[p.board.length-1].classList.add('dealt')
 })
 const p=players[0],mine=active===0,high=total(p)>20
 $('turn').textContent=finished?result:mine?'Your turn':active===1?'Opponent’s turn':'Resolving set'
 $('turn').style.color=active===1?'#ff9188':''
 $('count').textContent=p.hand.filter(Boolean).length+' / 4'
 $('hand').innerHTML=p.hand.map((v,i)=>v===null?'<div class="slot"></div>':card(v,typeof v==='string'?'flip':v>0?'plus':'minus',i)).join('')
 $('stand').disabled=$('end').disabled=!mine||high
 $('hint').textContent=finished?'Set complete':!mine?'Waiting for the table…':high?'Play a negative card to stay in.':used?'Side card played. Stand or end your turn.':p.hand.some(Boolean)?'Play a side card, stand, or end your turn.':'Stand or end your turn.'
}
$('stand').onclick=()=>move('stand')
$('end').onclick=()=>move('end')
$('hand').onclick=e=>{
 const btn=e.target.closest('button')
 if(!btn||used||active!==0)return
 const p=players[0],i=+btn.dataset.i
 const choices=options(p).filter(o=>o.i===i)
 if(!choices.length){$('hint').textContent='That card would put you over 20.';return}
 popup('Play side card?','<p>This card is spent for the rest of the match.</p><div class="actions">'+choices.map(o=>'<button class="gold">'+(o.value>0?'+':'')+o.value+' → '+o.sum+'</button>').join('')+'</div>')
 modal.querySelectorAll('.gold').forEach((b,j)=>b.onclick=()=>{
  modal.close();move('card',i,choices[j].value)
 })
}
function popup(title,html,close=true){
 modal.innerHTML='<h2 id="title">'+title+'</h2>'+html+(close?'<button class="close" aria-label="Close">×</button>':'')
 if(close)modal.querySelector('.close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.oncancel=e=>{if((finished||room||onlineDraft)&&!modal.querySelector('.close'))e.preventDefault()}
function setup(){
 if(room)return roomInfo()
 draft=[...ids];difficulty=level;matchup()
}
function matchup(){
 if(onlineDraft)return onlineSetup()
 popup('New match',draft.map((id,i)=>'<button class="pick" id="who'+i+'">'+face(id)+'<span><small>'+(i?'Opponent':'Your character')+'</small>'+names[id]+'</span></button>').join('')+
 '<p>Opponent skill &nbsp; <select id="level"><option>Rookie</option><option>Regular</option><option>Veteran</option></select></p><button class="primary" id="begin">Start new match</button>',!finished)
 $('level').selectedIndex=difficulty
 $('level').onchange=e=>difficulty=e.target.selectedIndex
 $('who0').onclick=()=>select(0);$('who1').onclick=()=>select(1)
 $('begin').onclick=()=>{ids=draft;level=difficulty;start()}
}
function select(i){
 popup(i?'Choose opponent':'Choose your character','<input id="find" placeholder="Search characters by name or rank" aria-label="Search characters"><div id="list"></div><button id="back">Back</button>',!finished&&!onlineDraft)
 $('back').onclick=matchup
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 function filter(){
  $('list').innerHTML=names.map((_,j)=>j).sort((a,b)=>names[a].localeCompare(names[b])).filter(j=>j!==onlineDraft?.hostId).filter(j=>norm(names[j]+' '+ranks[j]).includes(norm($('find').value.trim()))).map(j=>'<button class="pick" data-id="'+j+'">'+face(j)+'<span><small>'+ranks[j]+'</small>'+names[j]+'</span></button>').join('')||'<p>No characters found.</p>'
  $('list').scrollTop=0
 }
 $('list').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const id=+b.dataset.id
  if(onlineDraft&&id===onlineDraft.hostId)return
  if(id===draft[1-i])draft[1-i]=draft[i]
  draft[i]=id;matchup()
 }
 $('find').oninput=filter;filter()
 if(innerWidth>620)$('find').focus()
}
$('setup').onclick=setup
$('rules').onclick=()=>popup('How to play','<p>Get closer to <b>20</b> than your opponent without going over. Win three sets to take the match.</p><ol><li>A green card from 1 to 10 is dealt automatically each turn. The starting player alternates each set.</li><li>Play up to one side card per turn. Blue adds, red subtracts, and gold lets you choose the sign. Your four cards must last the entire match.</li><li><b>End turn</b> to draw again on your next turn. <b>Stand</b> to lock your total for this set. At 20 you stand automatically.</li><li>Over 20? Use a side card immediately if you can. Otherwise you lose the set.</li><li>Filling all nine slots at 20 or less wins immediately. Equal totals after both stand score no point.</li></ol><p>Click either portrait to choose characters for a new match.</p>')

function move(kind,i,value){
 if(room&&!room.host)return requestMove({kind,i,value})
 applyMove(0,{kind,i,value})
}
function applyMove(seat,{kind,i,value}){
 if(finished||active!==seat)return
 const p=players[seat]
 if(kind==='card'){
  if(used||!options(p).some(o=>o.i===i&&o.value===value))return
  play(seat,i,value)
  if(total(p)===20||p.board.length===9)complete(seat,true)
 }else if((kind==='stand'||kind==='end')&&total(p)<=20)complete(seat,kind==='stand')
}
