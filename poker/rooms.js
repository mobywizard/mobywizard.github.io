// The host owns the deck and validates moves. Guests receive seat-specific snapshots.
const invite=new URLSearchParams(location.hash.slice(1)).get('room')
const roomId=/^dw-[a-f0-9-]{36}$/.test(invite)?invite:null
const hostKey=new URLSearchParams(location.hash.slice(1)).get('key')
const roomUrl=id=>location.href.split('#')[0]+'#room='+id+'&key='+room.identity.pub
function loadPeer(){
  if(window.Peer) return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.onload=()=>window.Peer?resolve():reject()
    s.onerror=reject
    s.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'
    document.head.append(s)
  })
}
function finishRoom(message) {
  const r=room
  room=null
  clearTimeout(r?.timeout)
  clearTimeout(r?.fallback)
  r?.stopRelay?.()
  r?.peer?.destroy()
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  modal.close()
  if(r?.playing) solo()
  else if(r) tick()
  if(message)panel('Room closed','<p>'+message+'</p><button class="action" id="back">Back to table</button>')
  if($('back'))$('back').onclick=()=>modal.close()
}
function confirmLeave(){
  panel(room.host?'End room?':'Leave room?',room.host?'<p>This closes the table for everyone.</p>':'<p>A bot takes your seat for the rest of the game.</p>')
  $('body').insertAdjacentHTML('beforeend','<button class="action fold" id="quit">Confirm</button>')
  $('quit').onclick=()=>finishRoom()
}
function setupRoom(id){
  if(room) return confirmLeave()
  panel(id?'Join table':'Play with friends',
    '<label class="line">Your name<input type="text" id="nickname" autocomplete="off" maxlength="8" placeholder="'+(id?'Guest':'Host')+'"></label>'+
    (id?'':blindSelect()+'<label><input type="checkbox" id="fill"> Fill open seats with bots</label>')+
    '<p>2–4 players · Play chips only. Share the link with friends you trust. The host deals and must keep the tab open. If direct play fails, the game tries an encrypted relay.</p><button class="action" id="connect">'+(id?'Join table':'Create room')+'</button>')
  $('connect').onclick=()=>connectRoom(id,safeName($('nickname').value)||(id?'Guest':'Host'),$('fill')?.checked,Number($('stakes')?.value))
}
function waiting(message) {
  panel('Private table','<p id="notice">'+message+'</p><button class="minor" id="cancel">Cancel</button>',true)
  $('cancel').onclick=()=>finishRoom()
}
async function connectRoom(id,name,fill,stake) {
  clearTimeout(turnTimer)
  const r=room={host:!id,seats:[null],names:[name],playing:false}
  waiting(id?'Connecting to the host...':'Creating your invite...')
  const fail=()=>{if(room===r&&!r.playing)finishRoom('Could not connect. Check your network and make sure the host is still in the lobby.')}
  r.timeout=setTimeout(fail,30000)
  try {
    r.identity=await identity()
    await loadPeer()
    if(room!==r)return
    const peer=r.peer=new Peer('dw-'+crypto.randomUUID(),{secure:true})
    peer.on('error',err=>{
      if(room!==r)return
      if(!r.ready||(!r.host&&!hostKey&&!r.playing))fail()
      else if(err.type==='network'||err.type==='socket-error') {
        if(!r.playing)finishRoom('The connection service is offline. Create a new table to try again.')
      }
    })
    peer.on('open',ownId=>{
      if(room!==r||r.ready)return
      r.ready=true
      if(id) {
        joinHost(r,id,name)
        if(hostKey)r.fallback=setTimeout(()=>{
          if(room!==r||r.admitted)return
          const direct=r.link
          r.link=null
          direct?.close()
          waiting('Trying the backup connection...')
          relay(r,id,name,hostKey).catch(fail)
        },5500)
        return
      }
      relay(r,ownId,name,r.identity.pub).catch(()=>{if(room===r&&$('backup'))$('backup').textContent='Direct connections only'})
      clearTimeout(r.timeout)
      panel('Private table','<p>Share your invite link before dealing.</p><input aria-label="Invite link" type="text" readonly id="url"><div class="options"><button class="minor" id="copy">Copy link</button><button class="minor" id="cancel">Cancel</button></div><p id="players"></p><p id="backup">Preparing backup connection...</p><p>Blinds '+stake+' / '+stake*2+(fill?' · Bots fill open seats':' · Friends only')+'</p><button id="start" class="action" disabled>Waiting for friends</button>',true)
      $('url').value=roomUrl(ownId)
      $('copy').onclick=async()=>{
        $('url').select()
        try{await navigator.clipboard.writeText($('url').value);$('copy').textContent='Copied!'}
        catch{if($('copy'))$('copy').textContent='Select & copy'}
      }
      $('cancel').onclick=()=>finishRoom()
      $('start').onclick=()=>{
        if(r.names.length<2)return
        r.playing=true
        small=stake
        if(fill)while(r.names.length<4)r.names.push(uniqueName(bots[r.names.length],r.names))
        modal.close()
        dealNext(true)
      }
      lobby(r)
    })
    peer.on('connection',c=>{
      if(!r.host||room!==r){c.close();return}
      acceptGuest(r,c)
    })
  }catch{fail()}
}
function uniqueName(base,used){
  let name=base
  for(let i=2;used.some(s=>s.toLowerCase()===name.toLowerCase());i++)name=base.slice(0,7)+i
  return name
}
function lobby(r){
  const list=r.names.join(', ')
  $('players').textContent='Players ('+r.names.length+'/4) · '+list
  $('start').disabled=r.names.length<2
  $('start').textContent=r.names.length<2?'Waiting for friends':'Deal cards'
  for(const c of r.seats)if(c?.open)c.send({lobby:list})
}
function acceptGuest(r,c){
  c.on('open',()=>{
    if(room!==r||!c.open)return
    if(r.playing||r.names.length>=4){
      c.send({full:true})
      setTimeout(()=>c.close(),800)
      return
    }
    r.names.push(uniqueName(safeName(c.metadata?.name||'')||'Guest',r.names))
    r.seats.push(c)
    lobby(r)
  })
  c.on('data',m=>{
    if(room!==r||!r.playing||!m||m.hand!==game.hand||m.step!==game.log.length)return
    const i=r.seats.indexOf(c)
    if(i>0&&Poker.act(game,i,m.type,m.arg))tick()
  })
  const departed=()=>{
    if(room!==r)return
    const i=r.seats.indexOf(c)
    if(i<1)return
    if(!r.playing){
      r.names.splice(i,1)
      r.seats.splice(i,1)
      lobby(r)
    }else{
      r.seats[i]=null
      const name=uniqueName(bots[i],r.names)
      game.log.push(r.names[i]+' left · '+name+' took over')
      r.names[i]=game.players[i].name=name
      tick()
    }
  }
  c.on('close',departed)
  c.on('error',departed)
}
function snapshot(g,i){
  const {deck,...view}=g
  view.players=g.players.map((p,n)=>({...p,cards:n===i||(g.show&&!p.fold)?p.cards:[]}))
  return {game:view,seat:i}
}
function broadcast(){
  for(const [i,c] of room.seats.entries())if(c?.open)c.send(snapshot(game,i))
}
function validView(g,i){
  const num=n=>Number.isSafeInteger(n)&&n>=0
  return g&&num(i)&&i>0&&Array.isArray(g.players)&&g.players.length<=4&&g.players[i]?.cards?.length===2&&
    ['preflop','flop','turn','river','end'].includes(g.phase)&&
    Array.isArray(g.board)&&[0,3,4,5].includes(g.board.length)&&g.board.every(c=>num(c)&&c<52)&&
    (g.phase==='end' ? (!g.show||g.board.length===5) : g.board.length==={preflop:0,flop:3,turn:4,river:5}[g.phase])&&[g.small,g.big,g.hand,g.price,g.minRaise].every(num)&&
    (g.turn===-1||num(g.turn)&&g.turn<g.players.length)&&
    g.players.every((p,n)=>Array.isArray(p.cards)&&p.cards.length===(n===i||(g.show&&!p.fold)?2:0)&&typeof p.name==='string'&&safeName(p.name)===p.name&&typeof p.action==='string'&&
      /^[A-Za-z0-9 ]*$/.test(p.action)&&[p.stack,p.total,p.bet].every(num)&&p.cards.every(c=>num(c)&&c<52))&&
    Array.isArray(g.log)&&g.log.every(line=>typeof line==='string'&&!/[<>]/.test(line))&&
    Array.isArray(g.winners)&&g.winners.every(w=>num(w.i)&&w.i<g.players.length&&num(w.amount))
}
function joinHost(r,id,name){
  attachHost(r,r.peer.connect(id,{reliable:true,metadata:{name}}))
}
function attachHost(r,link){
  r.link=link
  const lost=()=>{if(room===r&&r.link===link)finishRoom('The host disconnected or ended the game.')}
  link.on('close',lost)
  link.on('error',lost)
  link.on('data',m=>{
    if(room!==r||r.link!==link||!m)return
    r.admitted=true
    clearTimeout(r.fallback)
    if(m.full)return finishRoom('This table is full or already playing.')
    if(m.lobby&&!r.playing){
      clearTimeout(r.timeout)
      $('notice').textContent='Waiting for the host to deal. Players · '+m.lobby
      return
    }
    if(!validView(m.game,m.seat))return
    if(!r.playing){
      clearTimeout(r.timeout)
      archive=[]
      r.playing=true
      modal.close()
    }else if(game.hand!==m.game.hand)archive=[game,...archive].slice(0,9)
    me=m.seat
    game=m.game
    render()
    clickSound(game.turn===me||game.phase==='end')
  })
}
$('friends').onclick=()=>setupRoom(new URLSearchParams(location.hash.slice(1)).get('room')===roomId?roomId:null)
if(roomId)setupRoom(roomId)
