const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('en-US')
const safeName=str=>String(str).replace(/[^A-Za-z0-9]/g,'').slice(0,8)
const bots=['You','Tex','Ruby','Duke']
const stageName={preflop:'PREFLOP',flop:'FLOP',turn:'TURN',river:'RIVER',end:'SHOWDOWN'}
const suitsText=['spades','diamonds','clubs','hearts']
const voice=['000000000100','000010001010','000110100010','001110010001','111110010001','111110010001','111110010001','001110010001','000110100010','000010001010','000000000100','000000000000']
const silent=voice.map((s,i)=>s.slice(0,6)+(['000000','000000','000000','100010','010100','001000','010100','100010'][i]||'000000'))
$('mark').innerHTML=suits[0]
$('friends').innerHTML=sprite(['001110001100','001110001100','001110001100','000000000000','011111011110','111111101111','111111101111','111111101111','000000000000','000000000000','000000000000','000000000000'].slice(0,8))+'<span>Friends</span>'
$('history').innerHTML=sprite(['000011111000','000100000100','101000000010','110001000001','111101000001','000001000001','000001110001','000000000001','010000000010','001000000100','000111111000','000000000000'])
$('settings').innerHTML=sprite(['00001110000','01001110010','11111111111','01110001110','11100000111','11100000111','11100000111','01110001110','11111111111','01001110010','00001110000'])
let enabled=true,ctx
function soundButton(){
  $('sound').innerHTML=sprite(enabled?voice:silent)
  $('sound').setAttribute('aria-pressed',enabled)
  $('sound').title=enabled?'Mute sounds':'Enable sounds'
}
function clickSound(high=false) {
  if(!enabled || !ctx || ctx.state!=='running') return
  const oscillator=ctx.createOscillator(),gain=ctx.createGain()
  oscillator.type='triangle'
  oscillator.frequency.value=high?830:325
  gain.gain.setValueAtTime(.12,ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.095)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start();oscillator.stop(ctx.currentTime+.1)
}
document.addEventListener('pointerdown',()=>{
  if(!window.AudioContext) return
  ctx??=new AudioContext()
  if(ctx.state==='suspended')ctx.resume()
})
$('sound').onclick=()=>{enabled=!enabled;soundButton();clickSound(true)}
soundButton()

let game,me=0,room=null,delay=580,small=5,turnTimer,oldCards='',archive=[]
const modal=$('modal')
function panel(title,content,locked=false) {
  $('heading').textContent=title
  $('body').innerHTML=content
  $('close').hidden=locked
  modal.oncancel=e=>{if(locked)e.preventDefault()}
  if(!modal.open) modal.showModal()
}
$('close').onclick=()=>modal.close()
$('history').onclick=()=>{
  panel('Hand history','<div id="log">'+[game,...archive].map(g=>'<h3>Hand #'+g.hand+'</h3><ul>'+g.log.map(s=>'<li>'+s+'</li>').join('')+'</ul>').join('')+'</div>')
}
function blindSelect(){
  return '<label class="line">Blinds<select id="stakes">'+[1,5,10,25,50].map(a=>'<option value="'+a+'" '+(a===small?'selected':'')+'>'+a+' / '+2*a+'</option>').join('')+'</select></label>'
}
$('settings').onclick=()=>{
  panel('Table settings',(room?'':blindSelect())+
    (!room||room.host?'<label class="line">Bot speed<select id="speed"><option value="300">Fast</option><option value="580">Normal</option><option value="1100">Relaxed</option></select></label>':'')+
    '<p>Play chips only. Each seat starts with 1,000. Empty stacks refill on the next deal.</p>'+
    '<details><summary>How to play</summary><p>The dealer (D) moves clockwise. The next two players post the small blind (SB) and big blind (BB). Heads-up, the dealer posts the small blind. Action starts left of the big blind.</p><p>You get two private cards. Bet before the flop, then again after the flop (three shared cards), the turn (one more) and the river (the fifth). After the flop, action starts to the left of the dealer.</p><p>No limit. A raise must match the last full raise or go all in. Make the best five-card hand from the board and either, both or neither of your private cards. Ties split it. All-ins can create side pots.</p></details>'+
    '<details><summary>Hand rankings</summary><ol>'+[...Poker.labels].reverse().map(s=>'<li>'+s+'</li>').join('')+'</ol></details>'+
    (room?'<button id="leave" class="action fold">'+(room.host?'End room':'Leave room')+'</button>':'<button class="action" id="fresh">New game</button>'))
  if($('speed')) {
    $('speed').value=delay
    $('speed').onchange=()=>delay=+$('speed').value
  }
  if(room) $('leave').onclick=confirmLeave
  else $('fresh').onclick=()=>{small=+$('stakes').value;modal.close();solo()}
}
function card(c,i,kind='hole') {
  const s=Poker.suit(c),v=Poker.value(c),face=({11:'J',12:'Q',13:'K',14:'A'})[v]||v
  const pip='<div class="pip '+(v===10?'ten':'')+'">'+face+suits[s]+'</div>'
  const color=s%2?' red':''
  const label=' role="img" aria-label="'+face+' of '+suitsText[s]+'"'
  if(kind==='mini') return '<div class="smallcard'+color+'"'+label+'>'+face+suits[s]+'</div>'
  return '<div'+label+' class="card '+kind+color+'" style="--i:'+(i*2-1)+'">'+pip+suits[s]+pip+'</div>'
}
const fan='<div class="back" style="--i:-1"></div><div class="back" style="--i:1"></div>'
function boardHTML(g,oldCount) {
  return Array.from({length:5},(_,i)=>{
    if(i>=g.board.length)return '<div class="slot" aria-hidden="true">'+suits[0]+'</div>'
    return card(g.board[i],i,'shared'+(i>=oldCount?' flipped':''))
  }).join('')
}
function badge(i){
  const b=i===game.sb?'SB':i===game.bb?'BB':i===game.button?'D':''
  return b?'<div class="badge '+b.toLowerCase()+'" title="'+(b==='SB'?'Small blind'+(game.button===i?' and dealer':''):b==='BB'?'Big blind':'Dealer')+'">'+b+'</div>':''
}
const bank=p=>'<span class="bank">'+coin+fmt(p.stack)+'</span>'
const who=i=>i===me?'You':game.players[i].name
function handName(p) {
  if(game.board.length)return Poker.labels[Poker.best(p.cards.concat(game.board))[0]]
  const [a,b]=p.cards.map(Poker.value)
  const high=['','','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'][Math.max(a,b)]
  return a===b?'Pocket pair':high+' high'
}
function seat(i,pos){
  const p=game.players[i], revealed=game.show&&!p.fold, active=game.turn===i
  let status=revealed?handName(p):p.action
  if(active) status='Thinking...'
  if(!p.stack&&!p.fold&&game.phase!=='end'&&!active)status='All in'
  return '<div class="seat s'+pos+(active?' active':'')+(p.fold?' folded':'')+'"><div class="player">'+portraits[pos]+'<div><div class="name">'+p.name+'</div>'+bank(p)+'</div>'+badge(i)+'</div><div class="backs'+(revealed?' showing':'')+'">'+(revealed?p.cards.map(c=>card(c,0,'mini')).join(''):fan)+'</div>'+(status?'<div class="state">'+status+'</div>':'')+'</div>'
}
function render(){
  const g=game, p=g.players[me], turn=g.turn===me,end=g.phase==='end'
  $('mode').textContent=room?.playing?(room.host?'Hosting':'Private'):'Solo'
  $('mode').style.color=room?.playing?'var(--mint)':'#ddc6e6'
  $('handNo').innerHTML='Hand <strong>#'+String(g.hand).padStart(2,'0')+'</strong>'
  $('blinds').innerHTML='Blinds <strong>'+g.small+' / '+g.big+'</strong>'
  const count=g.players.length
  $('seats').innerHTML=g.players.map((_,i)=>{
    const rel=(i-me+count)%count
    return rel?seat(i,count===2?2:count===3?rel*2-1:rel):''
  }).join('')
  const result=g.winners.map(w=>who(w.i)+' +'+fmt(w.amount)).join(' · ')
  const summary=end?'<div class="result">'+result+'</div>':
    '<div class="pot">POT <span>'+fmt(Poker.pot(g))+'</span></div><div class="stage">'+stageName[g.phase]+'</div>'
  $('center').innerHTML=chips()+summary
  const key=g.hand+'-'+p.cards.join(',')
  const fresh=oldCards!==key
  const oldCount=fresh?0:$('board').querySelectorAll('.shared').length
  if(fresh||oldCount!==g.board.length) $('board').innerHTML=boardHTML(g,oldCount)
  if(fresh) {
    $('cards').classList.toggle('fresh',true)
    $('cards').innerHTML=p.cards.map((c,i)=>card(c,i)).join('')
  }
  oldCards=key
  $('hero').innerHTML=badge(me)+'You'+bank(p)+'<span class="rank">'+(p.fold?'Folded':handName(p))+'</span>'
  $('cards').style.opacity=p.fold?'.53':'1'
  let buttons=''
  if(end) {
    buttons=me===0?'<button class="action" id="next">Next hand</button>':'<div class="wait">Waiting for host...</div>'
  } else if(!turn) {
    buttons='<div class="wait">'+who(g.turn)+' is up...</div>'
  } else {
    const {call,canRaise}=Poker.limits(g)
    buttons='<button class="action fold" id="fold">Fold</button><button class="action" id="match">'+(call?'Call '+fmt(call):'Check')+'</button>'+
      (canRaise?'<button class="action raise" id="raise">'+(g.price?'Raise':'Bet')+sprite(['0001000','0011100','0111110','1111111','0000000','0000000','0000000'])+'</button>':'')
  }
  $('controls').innerHTML='<div class="actions">'+buttons+'</div>'
  if($('match')) $('match').onclick=()=>move('match')
  if($('fold')) $('fold').onclick=()=>move('fold')
  if($('raise')) $('raise').onclick=raisePanel
  if($('next')) $('next').onclick=()=>dealNext()
}
function raisePanel(){
  const {min,max}=Poker.limits(game)
  const label=game.price?'Raise to':'Bet'
  panel(label,'<label class="line">Total chips<input id="amount" type="number" step="1" min="'+min+'" max="'+max+'" value="'+min+'"></label><input aria-label="Amount" id="slider" type="range" min="'+min+'" max="'+max+'" value="'+min+'"><div class="options"><button id="min" class="minor">Min</button><button id="pot" class="minor">Pot</button><button id="max" class="minor">All in</button></div><button class="action raise" id="confirm"></button>')
  const a=$('amount'),s=$('slider'),b=$('confirm')
  function sync(num) {
    if(num!=null) a.value=Math.min(max,Math.max(min,num))
    s.value=a.value
    b.disabled=!a.value||!a.validity.valid
    b.textContent=b.disabled?min+' - '+max:+a.value===max?'All in '+fmt(max):label+' '+fmt(+a.value)
  }
  a.oninput=()=>sync()
  s.oninput=()=>sync(+s.value)
  $('min').onclick=()=>sync(min)
  $('max').onclick=()=>sync(max)
  $('pot').onclick=()=>sync(game.price+Poker.pot(game)+Poker.limits(game).call)
  b.onclick=()=>{modal.close();move('raise',+a.value)}
  a.onkeydown=e=>{if(e.key==='Enter') b.click()}
  sync(min)
}
function move(type,arg) {
  if(me!==game.turn) return
  if(room&&!room.host) {
    if(room.link.open) {
      room.link.send({type,arg,hand:game.hand,step:game.log.length})
      $('controls').innerHTML='<div class="wait">Waiting for host...</div>'
    }
  } else if(Poker.act(game,me,type,arg)) tick()
}
function tick(){
  clearTimeout(turnTimer)
  render()
  clickSound(game.turn===me || game.phase==='end')
  if(room) broadcast()
  if(game.turn>0 && (!room||!room.seats[game.turn])) {
    turnTimer=setTimeout(()=>{Poker.bot(game);tick()},delay)
  }
}
function dealNext(reset=false){
  if(reset) archive=[]
  else archive=[game,...archive].slice(0,9)
  const names=room?room.names:bots
  const stacks=names.map((_,i)=>reset?1000:game.players[i].stack||1000)
  game=Poker.deal(names,stacks,small,reset?null:game)
  tick()
}
function solo(){
  me=0
  room=null
  dealNext(true)
}
function layout(){desert();rail()}
window.addEventListener('resize',layout)
layout()
solo()
