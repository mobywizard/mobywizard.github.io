'use strict'
// Room secrets stay in the URL fragment. Relays see only a hashed topic
// and encrypted envelopes. Each tab can receive the same update on several paths.
const encoder=new TextEncoder(),decoder=new TextDecoder()
const pack=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replaceAll('=','')
const unpack=s=>Uint8Array.from(atob(s.replaceAll('_','/').replaceAll('-','+')),c=>c.charCodeAt(0))
const randomKey=()=>pack(crypto.getRandomValues(new Uint8Array(32)))
const validId=n=>Number.isInteger(n)&&n>=0&&n<names.length
const libs={}
function library(name,url){
 if(window[name])return Promise.resolve()
 return libs[name]??=new Promise((ok,no)=>{
  const s=document.createElement('script')
  s.src=url;s.crossOrigin='anonymous'
  s.onload=()=>window[name]?ok():no()
  s.onerror=no
  document.head.append(s)
 }).catch(e=>{delete libs[name];throw e})
}
async function transport(r){
 const raw=unpack(r.secret)
 const topic='pz2-'+pack(await crypto.subtle.digest('SHA-256',raw))
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
 if(room!==r)return
 const paths=new Map()
 let sendQueue=Promise.resolve(),receiveQueue=Promise.resolve()
 r.send=payload=>{
  sendQueue=sendQueue.then(async()=>{
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const message=encoder.encode(JSON.stringify({from:r.tab,host:r.host,...payload}))
   const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,message)
   const frame=pack(iv)+'.'+pack(body)
   for(const send of paths.values())try{send(frame)}catch{}
  }).catch(()=>{})
 }
 function receive(frame){
  if(room!==r||typeof frame!=='string'||frame.length>12000)return
  receiveQueue=receiveQueue.then(async()=>{
   const [iv,data]=frame.split('.')
   const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(iv)},key,unpack(data))
   const msg=JSON.parse(decoder.decode(bytes))
   if(room===r&&msg.host===!r.host&&typeof msg.from==='string')receiveRoom(r,msg)
  }).catch(()=>{})
 }
 function update(id,send){
  if(room!==r)return
  if(send)paths.set(id,send)
  else paths.delete(id)
  r.online=[...paths.keys()].some(k=>k!=='tab')||r.signaling
  if(send)sync(r)
  networkText()
 }
 if(window.BroadcastChannel){
  const bc=new BroadcastChannel(topic)
  bc.onmessage=e=>receive(e.data)
  r.cleanup.push(()=>bc.close())
  update('tab',frame=>bc.postMessage(frame))
 }
 library('mqtt','https://cdnjs.cloudflare.com/ajax/libs/mqtt/5.10.4/mqtt.min.js').then(()=>{
  if(room!==r)return
  for(const [url,opts] of [['wss://public.cloud.shiftr.io',{username:'public',password:'public'}],['wss://broker.emqx.io:8084/mqtt',{}]]){
   const client=mqtt.connect(url,{...opts,clean:true,reconnectPeriod:5000,connectTimeout:9000})
   const inbox=topic+(r.host?'/host':'/guest'),outbox=topic+(r.host?'/guest':'/host')
   client.on('connect',()=>client.subscribe(inbox,{qos:1},(err,g)=>{
    if(!err&&g?.[0]?.qos!==128)update(url,frame=>{if(client.connected)client.publish(outbox,frame,{qos:1})})
   }))
   client.on('message',(dest,data)=>{if(dest===inbox&&data.length<12000)receive(decoder.decode(data))})
   client.on('error',()=>update(url,null))
   client.on('close',()=>update(url,null))
   r.cleanup.push(()=>client.end(true))
  }
 }).catch(()=>{})
 library('Peer','https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js').then(()=>{
  if(room!==r)return
  const peer=new Peer(r.host?topic:'pz-'+crypto.randomUUID(),{secure:true})
  r.cleanup.push(()=>peer.destroy())
  function attach(c){
   c.on('open',()=>update(c,frame=>c.send(frame)))
   c.on('data',receive)
   c.on('close',()=>update(c,null))
   c.on('error',()=>update(c,null))
  }
  peer.on('connection',c=>r.host?attach(c):c.close())
  peer.on('open',()=>{
   if(room!==r)return
   if(r.host){r.signaling=true;update('signal',null)}
   else attach(peer.connect(topic,{reliable:true}))
  })
  peer.on('error',()=>{})
  peer.on('disconnected',()=>{r.signaling=false;update('signal',null)})
 }).catch(()=>{})
}
function onlineSetup(){
 const joining=!!onlineDraft.secret
 popup(joining?'Join private match':'Play a friend',
 '<button id="chooseMe" class="pick">'+face(draft[0])+'<span><small>Your character</small>'+names[draft[0]]+'</span></button>'+
 (joining?'<p>Opponent · '+names[onlineDraft.hostId]+'</p>':'<p>Invite one friend to a private table. Keep this tab open for the entire match.</p>')+
 '<button class="primary" id="connect">'+(joining?'Join match':'Create private room')+'</button><button class="pick" id="cancel">'+(joining?'Play solo':'Cancel')+'</button>',false)
 $('chooseMe').onclick=()=>select(0)
 $('connect').onclick=openRoom
 $('cancel').onclick=()=>{onlineDraft=null;modal.close();clearHash();if(finished||!players)start()}
}
function clearHash(){if(location.hash)history.replaceState(null,'',location.pathname+location.search)}
function inviteScreen(secret,hostId){
 onlineDraft={secret,hostId}
 draft=[ids[0]===hostId?ids[1]:ids[0],ids[1]]
 onlineSetup()
}
$('online').onclick=()=>room?roomInfo():inviteScreen()
function openRoom(){
 const {secret,hostId}=onlineDraft
 onlineDraft=null
 clearTimeout(timer)
 const r=room={host:!secret,hostId:secret?hostId:draft[0],id:draft[0],secret:secret||randomKey(),
  tab:crypto.randomUUID(),cleanup:[],playing:false,rev:0,last:Date.now(),opened:Date.now(),ready:[false,false]}
 r.link=location.href.split('#')[0]+'#duel='+r.secret+'.'+r.hostId
 waiting(r)
 transport(r).catch(()=>{if(room===r)leave('Could not set up the room. Use a current browser with HTTPS.')})
 r.tick=setInterval(()=>{
  if(room!==r)return
  sync(r)
  networkText()
  if(r.playing&&Date.now()-r.last>90000)leave('Connection lost. Create a new room to play again.')
 },2500)
}
function waiting(r){
 popup(r.host?'Private room':'Joining '+names[r.hostId],
 (r.host?'<p>Send this link to one friend. The match starts when they join. Keep this tab open.</p><input readonly id="url" aria-label="Invite link"><button id="copy" class="gold">Copy invite link</button>':'<p>Playing as '+names[r.id]+'. Keep the host’s table open.</p>')+
 '<p id="network" role="status">Connecting…</p><button id="quit">Cancel</button>',false)
 if(r.host){
  $('url').value=r.link
  $('copy').onclick=async()=>{
   $('url').select()
   try{await navigator.clipboard.writeText(r.link);if($('copy'))$('copy').textContent='Copied!'}
   catch{if($('copy'))$('copy').textContent='Select and copy the link'}
  }
 }
 $('quit').onclick=()=>leave()
}
function networkText(){
 const r=room
 if(!r)return
 const away=r.playing&&Date.now()-r.last>13000
 document.body.classList.toggle('away',away)
 if(!$('network'))return
 $('network').textContent=r.playing?(away?'Reconnecting… Keep both tabs open.':'Connected · '+names[players[1].id]):
 Date.now()-r.opened>20000&&(!r.online||!r.host)?(r.host?'Still connecting. Online play may be blocked on this network.':'No reply yet. Check the invite and ask your host to keep the room open.'):
 r.host&&r.online?'Room ready · Waiting for your friend…':r.online?'Waiting for the host…':'Connecting…'
}
function roomInfo(){
 popup('Online match','<p id="network"></p><p>Leaving closes this match for both players.</p><button class="gold" id="quit">Leave match</button>')
 networkText()
 $('quit').onclick=()=>leave()
}
function leave(reason){
 const r=room
 if(!r)return
 clearInterval(r.tick);clearTimeout(timer)
 if(!reason&&(r.host||r.playing))r.send?.({kind:'bye',to:r.remote})
 room=null
 setTimeout(()=>r.cleanup.forEach(fn=>fn()),500)
 document.body.classList.remove('connected','away')
 $('online').textContent='Play a friend'
 modal.close();clearHash()
 if(!reason)return start()
 finished=true
 popup('Room closed','<p id="why"></p><button class="primary" id="solo">Play solo</button>',false)
 $('why').textContent=reason
 $('solo').onclick=start
}
function connected(r){
 r.playing=true
 document.body.classList.add('connected')
 $('online').textContent='Online match'
 modal.close()
}
function sync(r){
 if(!r.send)return
 if(!r.playing){
  if(!r.host)r.send({kind:'join',id:r.id})
 }else if(r.host)broadcastState(false)
 else r.send(r.pending||{kind:'ping',to:r.remote})
}
function broadcastState(advance=true){
 const r=room
 if(advance)r.rev++
 const [host,guest]=players
 r.send({kind:'state',to:r.remote,rev:r.rev,round,active:active<0?-1:1-active,used,
  players:[guest,{id:host.id,wins:host.wins,stood:host.stood,board:host.board}],
  outcome:finished?r.outcome:null,ready:r.ready})
}
function requestMove(action){
 const r=room
 if(r.pending)return
 r.pending={kind:'move',to:r.remote,rev:r.rev,action}
 r.send(r.pending)
 $('hint').textContent='Sending move…'
 $('stand').disabled=$('end').disabled=true
 for(const b of $('hand').querySelectorAll('button'))b.disabled=true
}
function receiveRoom(r,m){
 if(m.to&&m.to!==r.tab)return
 if(r.host&&m.kind==='join'){
  if(r.remote&&r.remote!==m.from)return r.send({kind:'full',to:m.from})
  if(r.playing)return broadcastState(false)
  if(!validId(m.id)||m.id===r.id)return
  r.remote=m.from;r.last=Date.now()
  connected(r);ids=[r.id,m.id];start()
  return
 }
 if(r.remote&&m.from!==r.remote)return
 if(!r.host&&m.kind==='full'&&!r.playing)return leave('This table already has two players.')
 if(m.kind==='bye'&&(r.playing||!r.host))return leave('Your opponent left the room.')
 r.last=Date.now()
 if(r.host){
  if(r.playing&&m.kind==='move'&&m.rev===r.rev&&m.action){
   if(m.action.kind==='ready'&&finished)readyUp(1)
   else applyMove(1,m.action)
  }
  return
 }
 if(m.kind!=='state'||!Number.isSafeInteger(m.rev)||m.rev<=r.rev)return
 if(!Array.isArray(m.players)||m.players.length!==2||m.players[0].id!==r.id||m.players[1].id!==r.hostId)return
 if(!m.players.every(p=>Number.isInteger(p.wins)&&Array.isArray(p.board)&&p.board.length<=9&&p.board.every(c=>Number.isInteger(c.v)&&['','plus','minus'].includes(c.type))))return
 const h=m.players[0].hand
 if(!Array.isArray(h)||h.length!==4||!h.every(v=>v===null||Number.isInteger(v)||v==='2'||v==='4'))return
 if(!r.playing){r.remote=m.from;connected(r)}
 const retryReady=r.pending?.action?.kind==='ready'&&m.outcome&&m.round===round&&!m.ready[1]
 r.rev=m.rev;r.pending=null;r.ready=m.ready
 if(retryReady)requestMove({kind:'ready'})
 players=m.players;active=m.active;used=m.used;round=Number(m.round)
 finished=!!m.outcome
 if(finished){
  r.outcome={winner:m.outcome.winner===-1?-1:1-m.outcome.winner,reason:String(m.outcome.reason)}
  result=r.outcome.winner===-1?'Set tied':(r.outcome.winner?'You lost':'You won')+(players.some(p=>p.wins===3)?' the match':' the set')
  scorePanel()
 }else if($('continue'))modal.close()
 tone(active===0?520:360);render()
}
function scorePanel(){
 const r=room,me=r.host?0:1
 const over=players.some(p=>p.wins===3)
 popup(result,'<p id="reason"></p>'+players.map(p=>'<div class="pick">'+face(p.id)+'<div><small>'+p.wins+' sets won</small>'+names[p.id]+' · '+total(p)+'</div></div>').join('')+
 '<button class="primary" id="continue">'+(r.ready[me]?'Waiting for opponent…':over?'Rematch':'Next set')+'</button><button class="pick" id="quit">Leave match</button>',false)
 $('reason').textContent=r.outcome.reason
 $('continue').disabled=r.ready[me]
 $('continue').onclick=()=>{
  $('continue').disabled=true
  if(r.host)readyUp(0)
  else requestMove({kind:'ready'})
 }
 $('quit').onclick=()=>leave()
}
function readyUp(seat){
 room.ready[seat]=true
 if(room.ready.every(Boolean)){
  room.ready=[false,false]
  if(players.some(p=>p.wins===3))start()
  else nextSet()
 }else{broadcastState();scorePanel()}
}
const invite=/^#duel=([\w-]{43})\.(\d{1,2})$/.exec(location.hash)
if(invite&&validId(+invite[2]))inviteScreen(invite[1],+invite[2])
else start()
