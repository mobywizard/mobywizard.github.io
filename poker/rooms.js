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
function dispose(r){
  if(!r||r!==room)return
  room=null
  clearTimeout(r.timeout)
  clearTimeout(r.fallback)
  clearTimeout(turnTimer)
  r.stopRelay?.()
  r.peer?.destroy()
}
function returnSolo(reset){
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  modal.close()
  if(reset)solo()
  else tick()
}
function finishRoom(message){
  const r=room
  if(!r)return
  dispose(r)
  if(!message)return returnSolo(r.playing)
  // The private table is gone. Do not expose a playable solo game as a
  // successful connection, or discard the invite before an explicit exit.
  const retry=!r.playing&&!r.full
  panel(r.playing?'Disconnected':r.full?'Table unavailable':'Connection failed',
    '<p id="reason"></p>'+(retry?'<button id="retry" class="action">Retry</button>':'')+
    '<div class="options"><button class="minor" id="back">Play solo</button></div>',true)
  $('reason').textContent=message
  if(retry)$('retry').onclick=()=>connectRoom(r.target,r.name,r.fill,r.stake)
  $('back').onclick=()=>returnSolo(r.playing)
}
function confirmLeave(){
  panel(room.host?'End room?':'Leave room?',room.host?'<p>This closes the table for everyone.</p>':'<p>A bot takes your seat for the rest of the game.</p>')
  $('body').insertAdjacentHTML('beforeend','<button class="action fold" id="quit">Confirm</button>')
  $('quit').onclick=()=>finishRoom()
}
function setupRoom(id){
  if(room)return confirmLeave()
  panel(id?'Join table':'Play with friends',
    '<label class="line">Your name<input type="text" id="nickname" autocomplete="off" maxlength="8" placeholder="'+(id?'Guest':'Host')+'"></label>'+
    (id?'':blindSelect()+'<label><input type="checkbox" id="fill"> Fill open seats with bots</label>')+
    '<p>2–4 players · Play chips only. Share the link with friends you trust. The host must keep this tab open for the whole game.</p><button class="action" id="connect">'+(id?'Join table':'Create room')+'</button>')
  $('connect').onclick=()=>connectRoom(id,safeName($('nickname').value)||(id?'Guest':'Host'),$('fill')?.checked,Number($('stakes')?.value))
}
function waiting(message){
  panel('Private table','<p id="notice">'+message+'</p><button class="minor" id="cancel">Cancel</button>',true)
  $('cancel').onclick=()=>finishRoom()
}
function hostLobby(r){
  clearTimeout(r.timeout)
  panel('Private table','<p>Keep this tab open. Copy the invite and wait for everyone’s name before dealing.</p><input aria-label="Invite link" type="text" readonly id="url"><div class="options"><button class="minor" id="copy">Copy link</button><button class="minor" id="cancel">Cancel</button></div><p id="players"></p><p id="backup"></p><p>Blinds '+r.stake+' / '+r.stake*2+(r.fill?' · Bots fill open seats':' · Friends only')+'</p><button id="start" class="action" disabled>Waiting for friends</button>',true)
  $('url').value=roomUrl(r.id)
  $('copy').onclick=async()=>{
    $('url').select()
    try{await navigator.clipboard.writeText($('url').value);$('copy').textContent='Copied!'}
    catch{if($('copy'))$('copy').textContent='Select & copy'}
  }
  $('cancel').onclick=()=>finishRoom()
  $('start').onclick=()=>{
    if(room!==r||r.names.length<2)return
    r.playing=true
    small=r.stake
    if(r.fill)while(r.names.length<4)r.names.push(uniqueName(bots[r.names.length],r.names))
    modal.close()
    dealNext(true)
  }
  lobby(r)
}
function routeStatus(r,route,status){
  if(room!==r||r.playing||r.admitted)return
  r.routes[route]=status
  const {direct,backup}=r.routes
  const live=direct==='ready'||backup==='ready'
  if(!live&&direct==='failed'&&backup==='failed'){
    finishRoom('Neither connection method is available. Check your network and retry.')
    return
  }
  if(r.host){
    if(live&&!r.ready){
      r.ready=true
      hostLobby(r)
    }
    if(r.ready)$('backup').textContent=direct==='ready'&&backup==='ready'?'Direct and relay connections ready':
      backup==='ready'?'Encrypted relay ready':direct==='ready'?'Direct connection ready':'Reconnecting...'
  }else if(!r.link){
    $('notice').textContent=backup==='ready'?'Relay connected. Waiting for the host to respond...':
      direct==='failed'?'Trying the encrypted relay...':'Connecting to the host...'
  }
}
async function connectRoom(id,name,fill,stake){
  if(room)return
  clearTimeout(turnTimer)
  const r=room={host:!id,target:id,name,fill,stake,seats:[null],names:[name],playing:false,
    routes:{direct:'pending',backup:'pending'}}
  waiting(id?'Connecting to the host...':'Creating your invite...')
  r.timeout=setTimeout(()=>{
    if(room!==r||r.admitted||r.playing||r.ready)return
    const msg=r.host?'Could not open a room. Check your connection and retry.':
      r.routes.backup==='ready'?'The host did not respond. Make sure their original lobby is still open. If they restarted it, ask for the new link.':
      'Could not reach the host. Check your connection and ask the host to keep the original lobby open.'
    finishRoom(msg)
  },30000)
  try {
    r.id=id||'dw-'+crypto.randomUUID()
    r.identity=await identity()
  }catch{
    if(room===r)finishRoom('This browser could not set up a private connection. Open the link in a current browser over HTTPS.')
    return
  }
  if(room!==r)return
  // The room ID is local. Neither transport depends on the other opening.
  r.startBackup=()=>{
    if(room!==r||r.admitted||r.backupStarted)return
    r.backupStarted=true
    if(!r.host&&!hostKey)return routeStatus(r,'backup','failed')
    relay(r,r.id,name,r.host?r.identity.pub:hostKey).catch(()=>routeStatus(r,'backup','failed'))
  }
  if(r.host)r.startBackup()
  else r.fallback=setTimeout(r.startBackup,1500)
  const directFailed=()=>{
    if(room!==r||r.admitted||r.playing)return
    routeStatus(r,'direct','failed')
    r.startBackup()
  }
  try{
    await loadPeer()
    if(room!==r||r.admitted)return
    const peer=r.peer=new Peer(r.host?r.id:'dw-'+crypto.randomUUID(),{secure:true})
    peer.on('error',err=>{
      if(!r.host||!r.ready||['network','socket-error','socket-closed','server-error','unavailable-id'].includes(err.type))directFailed()
    })
    peer.on('open',()=>{
      if(room!==r||r.admitted)return
      routeStatus(r,'direct','ready')
      if(!r.host){
        try{attachHost(r,peer.connect(id,{reliable:true,metadata:{name,confirm:true}}))}
        catch{directFailed()}
      }
    })
    peer.on('connection',c=>{
      if(!r.host||room!==r){c.close();return}
      acceptGuest(r,c)
    })
  }catch{directFailed()}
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
  // A racing connection must not occupy a second seat or enable Deal.
  const seat=()=>{
    if(room!==r||!c.open||r.seats.includes(c))return
    if(r.playing||r.names.length>=4){
      c.send({full:true,started:r.playing})
      setTimeout(()=>c.close(),800)
      return
    }
    r.names.push(uniqueName(safeName(c.metadata?.name||'')||'Guest',r.names))
    r.seats.push(c)
    lobby(r)
  }
  c.on('open',()=>{
    if(room!==r||!c.open)return
    if(c.metadata?.confirm)c.send({offer:true})
    else seat()
  })
  c.on('data',m=>{
    if(room!==r||!m)return
    const i=r.seats.indexOf(c)
    if(i<1){if(m.join)seat();return}
    if(!r.playing){if(m.join||m.sync)lobby(r);return}
    if(m.sync||m.hand!==game.hand||m.step!==game.log.length){c.send(snapshot(game,i));return}
    if(Poker.act(game,i,m.type,m.arg))tick()
    else c.send(snapshot(game,i))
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
// Only a host reply can select a transport. Seeing the signaling service
// or the relay come online is not proof that the other player is there.
function attachHost(r,link){
  if(room!==r||r.admitted){link.close();return}
  const transport=link.relay?'backup':'direct'
  r[transport]=link
  const lost=()=>{
    if(room!==r||r[transport]!==link)return
    r[transport]=null
    if(r.link===link){
      if(r.admitted)return finishRoom('Lost contact with the host. The room needs the original host tab to stay open.')
      r.link=null
    }
    if(r.admitted)return
    routeStatus(r,transport,'failed')
    if(!link.relay)r.startBackup()
    const other=link.relay?r.direct:r.backup
    if(other?.open&&other.offered&&!r.link){r.link=other;other.send({join:true})}
  }
  link.on('close',lost)
  link.on('error',lost)
  link.on('data',m=>{
    if(room!==r||r[transport]!==link||!m)return
    if(m.offer){
      link.offered=true
      if(!r.link)r.link=link
      if(r.link===link&&!r.admitted)link.send({join:true})
      return
    }
    if(r.link&&r.link!==link)return
    if(m.full){
      r.full=true
      return finishRoom(m.started?'The host has already dealt. Ask for a new room link.':'This table already has four players.')
    }
    if(!m.lobby&&!validView(m.game,m.seat))return
    if(!r.admitted){
      r.link=link
      r.admitted=true
      clearTimeout(r.fallback)
      clearTimeout(r.timeout)
      if(link.relay)r.peer?.destroy()
      else r.stopRelay?.()
    }
    if(m.lobby){
      if(!r.playing)$('notice').textContent='Joined · '+m.lobby+'. Waiting for the host to deal.'
      return
    }
    if(!r.playing){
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
