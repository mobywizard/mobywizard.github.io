'use strict'
// 0 is the core, 1–12 the inner ring, 13–24 the outer ring.
const pieces=[
 {name:'Bastion',life:6,damage:2,steps:1,range:1,trait:'Heavy armor',shape:'M-23 -18L-12 -11 -6 -21 0 -16 6 -21 12 -11 23 -18 18 1 13 6 9 18 0 22 -9 18 -13 6 -18 1Z M-14 -5L-4 0 -6 5 -14 2Z M14 -5L4 0 6 5 14 2Z M-6 11H6L0 16Z'},
 {name:'Razor',life:3,damage:3,steps:1,range:1,trait:'Heavy strike',shape:'M-24 -19L-8 -10 0 -17 8 -10 24 -19 17 -3 22 5 12 4 9 18 4 9 0 20 -4 9 -9 18 -12 4 -22 5 -17 -3Z M-15 -6L-2 0 -5 4 -11 2Z M15 -6L2 0 5 4 11 2Z'},
 {name:'Glider',life:4,damage:2,steps:2,range:1,trait:'Leap 2',shape:'M0 -17L6 -6 25 -18 21 -4 15 -3 19 4 9 7 5 15 0 21 -5 15 -9 7 -19 4 -15 -3 -21 -4 -25 -18 -6 -6Z M-16 -6L-3 1 -7 4Z M16 -6L3 1 7 4Z M0 3L3 8 0 14 -3 8Z'},
 {name:'Spitter',life:3,damage:1,steps:1,range:2,trait:'Range 2',shape:'M0 -23Q28 -10 18 7L12 4 15 16 6 10 0 23 -6 10 -15 16 -12 4 -18 7Q-28 -10 0 -23Z M-12 -3Q0 -17 12 -3Q0 12 -12 -3Z M-3 -3L0 -8 3 -3 0 2Z'}
]
const cells=Array.from({length:25},(_,i)=>i)
const ring=n=>Math.ceil(n/12)
const wrap=(i,r)=>1+12*(r-1)+(i+12)%12
const near=cells.map(n=>n===0?cells.slice(1,13):[wrap(n-2,ring(n)),wrap(n,ring(n)),n<=12?n+12:n-12,...(n<=12?[0]:[])])
const dist=cells.map(n=>{
 const d=cells.map(()=>Infinity),queue=[n];d[n]=0
 for(const v of queue)for(const j of near[v])if(d[j]===Infinity){queue.push(j);d[j]=d[v]+1}
 return d
})
let game,selected=-1,seat=0,inspected=-1
const at=(g,n)=>g.units.findIndex(u=>u.hp>0&&u.pos===n)
function initial(first=0){
 return {turn:first,left:2,points:[0,0],winner:null,log:'Select one of your holographic chess pieces.',units:[18,19,17,20,24,13,23,14].map((pos,i)=>({pos,hp:pieces[i%4].life,team:i>>2,spent:false}))}
}
function actions(g,i){
 const u=g.units[i],b=pieces[i%4]
 if(!u||!u.hp||u.team!==g.turn||u.spent||g.winner!==null)return []
 return cells.filter(n=>{
  const target=at(g,n)
  return target<0?dist[u.pos][n]<=b.steps:g.units[target].team!==u.team&&dist[u.pos][n]<=b.range
 })
}
function next(g){
 g.turn=1-g.turn;g.left=2
 g.units.forEach(u=>u.spent=false)
 const core=g.units[at(g,0)]
 if(core?.team===g.turn){
  g.points[g.turn]++
  g.log+=' Core held (+1).'
  if(g.points[g.turn]>=3)g.winner=g.turn
 }
}
function advance(g,{i,n}){
 if(g.winner!==null)return false
 if(i===-1&&g.left===1){next(g);return true}
 if(!Number.isInteger(i)||!actions(g,i).includes(n))return false
 const b=pieces[i%4],u=g.units[i],j=at(g,n)
 if(j<0){
  u.pos=n;g.log=b.name+(n===0?' entered the core.':' moved.')
 }else{
  const t=g.units[j]
  t.hp=Math.max(0,t.hp-b.damage)
  g.log=b.name+(t.hp?' hit ':' defeated ')+pieces[j%4].name+(t.hp?' (−'+b.damage+').':'.')
  if(!t.hp&&dist[u.pos][n]===1)u.pos=n
 }
 u.spent=true;g.left--
 if(!g.units.some(t=>t.team!==g.turn&&t.hp))g.winner=g.turn
 else if(!g.left||!g.units.some((u,k)=>actions(g,k).length))next(g)
 return true
}
function ai(g){
 const options=[]
 g.units.forEach((u,i)=>actions(g,i).forEach(n=>{
  const victim=g.units[at(g,n)],kill=victim&&victim.hp<=pieces[i%4].damage
  let score=(victim?6+pieces[i%4].damage+(kill?8:0):3*(ring(u.pos)-ring(n)))+Math.random()
  if(n===0)score+=victim?20:11
  if(!victim&&u.pos===0)score-=50
  if(!victim)score-=Math.min(...g.units.filter(t=>t.team!==u.team&&t.hp).map(t=>dist[n][t.pos]))*.5
  options.push({i,n,score})
 }))
 return options.sort((a,b)=>b.score-a.score)[0]
}
function start(){
 clearTimeout(timer);modal.close()
 seat=room&&!room.host?1:0
 players=ids.map(id=>({id}))
 game=initial(room?.first||0)
 selected=inspected=-1
 finished=false
 paint()
}
function submit(i,n){
 if(game.turn!==seat||finished||room?.pending)return
 selected=inspected=-1
 if(room&&!room.host)return requestMove({i,n})
 if(advance(game,{i,n}))paint()
}
function paint(){
 finished=game.winner!==null
 if(room?.host)broadcastState()
 render()
 if(finished)return victory()
 if(!room&&game.turn===1){
  const think=()=>{
   if(modal.open){timer=setTimeout(think,200);return}
   advance(game,ai(game));selected=inspected=-1;paint()
  }
  timer=setTimeout(think,720)
 }
}
function victory(){
 popup(game.winner===seat?'Victory':'Defeat','<p id="summary"></p><button id="again" class="primary">Rematch</button><button class="pick" id="change">'+(room?'Leave match':'Change matchup')+'</button>',false)
 $('summary').textContent=names[players[game.winner].id]+(game.points[game.winner]>=3?' held the core three times.':' captured all four opposing pieces.')
 $('change').onclick=room?()=>leave():setup
 $('again').onclick=()=>{
  if(!room)return start()
  $('again').disabled=true;$('again').textContent='Waiting for opponent…'
  if(room.host)readyUp(0)
  else requestMove({ready:true})
 }
}
function choose(n){
 const i=at(game,n)
 if(selected>=0&&actions(game,selected).includes(n))return submit(selected,n)
 inspected=i
 selected=game.turn===seat&&i!==selected&&actions(game,i).length?i:-1
 render()
}
const polar=(r,a)=>[r*Math.sin(a*Math.PI/180),-r*Math.cos(a*Math.PI/180)]
function sector(n){
 const a=(n-1)*30,r=n<=12?85:190,R=n<=12?190:294
 return 'M'+polar(r,a)+' L'+polar(R,a)+' A'+R+' '+R+' 0 0 1 '+polar(R,a+30)+' L'+polar(r,a+30)+' A'+r+' '+r+' 0 0 0 '+polar(r,a)+'Z'
}
const icon=i=>'<path fill="currentColor" fill-rule="evenodd" d="'+pieces[i%4].shape+'"/>'
function board(){
 const legal=actions(game,selected)
 let s='<circle r="314" fill="#0a1624" stroke="#687d8d" stroke-width="5"/><circle r="304" fill="none" stroke="#b3a07d" stroke-width="5" stroke-dasharray="2 6"/><circle r="297" fill="#0a1723" stroke="#8cdcff"/>'
 for(const n of cells){
  const i=at(game,n),target=legal.includes(n),u=game.units[i]
  const cls='space '+(n===0?'core':n<=12?'inner':'')+(target?i<0?' move':' attack':i>=0&&i===selected?' selected':'')
  const label=(n===0?'Core':(ring(n)===1?'Inner ':'Outer ')+((n-1)%12+1))+(u?' '+(u.team===seat?'your ':'enemy ')+pieces[i%4].name+' '+u.hp+' HP':'')+(target?i<0?' Move here':' Attack':'')
  s+='<path tabindex="0" role="button" transform="rotate('+(seat?180:0)+')" aria-label="'+label+'" data-n="'+n+'" class="'+cls+'" d="'+(n?sector(n):'M-84 0A84 84 0 1 1 84 0A84 84 0 1 1 -84 0')+'"/>'
  const [x,y]=n?polar(n<=12?137:242,(n-1)*30+15+(seat?180:0)):[0,0]
  const point='translate('+x+' '+y+')'
  if(i<0){
   if(target)s+='<g pointer-events="none" transform="'+point+'"><circle r="10" fill="#96f3ff"/><circle r="16" stroke="#73e4fc" fill="none"/></g>'
   else if(!n)s+='<use href="#crest" x="-27" y="-36" width="54" height="54" color="#eec385"/><text y="39" text-anchor="middle" fill="#eec385" font-size="14" letter-spacing="4">CORE</text>'
   continue
  }
  const color=u.team===seat?'#66ebff':'#ff896f'
  s+='<g class="piece" transform="'+point+' scale('+(n&&n<=12?.94:1.24)+')" color="'+color+'" opacity="'+(u.team===game.turn&&u.spent?.45:1)+'"><circle r="29" fill="#041523" stroke="currentColor" stroke-width="2"/>'+icon(i)
  for(let k=0;k<pieces[i%4].life;k++)s+='<rect x="'+(k*9-pieces[i%4].life*4.5)+'" y="31" width="7" height="5" fill="'+(k<u.hp?'currentColor':'#53606c')+'"/>'
  s+='</g>'
 }
 $('arena').innerHTML=s
}
function render(){
 board()
 for(let j=0;j<2;j++){
  const side=j?1-seat:seat,id=players[side].id
  const profile=face(id)+'<small>'+(j?room?'Opponent':'CPU':'You')+'</small><span class="name">'+names[id]+'</span>'
  const header=j?profile:'<button id="switchPlayer" aria-label="Change character, currently '+names[id]+'">'+profile+'<span class="switchLabel">Change character ⇄</span></button>'
  $(j?'right':'left').innerHTML='<div class="player">'+header+'<div class="score">Core · '+game.points[side]+' / 3</div></div>'+pieces.map((b,k)=>{
   const i=side*4+k,u=game.units[i]
   return '<button class="unit '+(!u.hp?'dead':selected===i||inspected===i?'focus':'')+'" data-unit="'+i+'" '+(!u.hp?'disabled':'')+'><svg viewBox="-26 -26 52 52">'+icon(i)+'</svg><div><strong>'+b.name+'</strong><span>'+u.hp+' HP · '+b.damage+' ATK</span><span>'+b.trait+'</span></div></button>'
  }).join('')
 }
 $('switchPlayer').onclick=()=>select(0,true)
 $('status').textContent=finished?'Match over':(game.turn===seat?'Your turn':'Opponent’s turn')+' · '+game.left+' action'+(game.left>1?'s':'')
 $('pass').disabled=game.turn!==seat||game.left!==1||finished||!!room?.pending
 $('hint').textContent=room?.pending?'Sending…':selected>=0?pieces[selected%4].name+' · Move to blue or strike red.':inspected>=0?pieces[inspected%4].name+' · '+game.units[inspected].hp+' HP · '+pieces[inspected%4].trait:game.log
}
$('arena').onclick=e=>{if(e.target.hasAttribute('data-n'))choose(+e.target.dataset.n)}
$('arena').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choose(+e.target.dataset.n)}}
for(const id of ['left','right'])$(id).onclick=e=>{const b=e.target.closest('button');if(b?.dataset.unit!==undefined)choose(game.units[b.dataset.unit].pos)}
$('pass').onclick=()=>submit(-1)
$('rules').onclick=()=>popup('How to play','<p>Capture all four opposing pieces or earn <b>3 core points</b>. Start your turn with a piece in the golden center to earn one point.</p><ol><li>Your holographic chess pieces are cyan. Select a piece, then a blue dot to move or a red target to attack.</li><li>Each turn, you can use two different pieces or end your turn after one action. Dimmed pieces have already acted.</li><li>Spaces sharing an edge are adjacent. Glider can leap two spaces and Spitter can attack up to two spaces away, even across another piece.</li><li>Attacks deal the listed damage. The bars below each piece show its remaining health. When you capture an adjacent piece, you take its space.</li></ol><p>Select your portrait to change characters without restarting the match.</p>')
