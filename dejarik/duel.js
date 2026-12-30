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
 const topic='dj1-'+pack(await crypto.subtle.digest('SHA-256',raw))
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
 const me=players?.[seat]?.id??ids[0]
 draft=[me===hostId?(me===12?37:12):me,ids[1]]
 onlineSetup()
}
$('online').onclick=()=>room?roomInfo():inviteScreen()
function openRoom(){
 const {secret,hostId}=onlineDraft
 onlineDraft=null
 clearTimeout(timer)
 const r=room={host:!secret,hostId:secret?hostId:draft[0],id:draft[0],secret:secret||randomKey(),
  tab:crypto.randomUUID(),cleanup:[],playing:false,profileSeq:0,profileVersion:0,ack:0,rev:0,last:Date.now(),opened:Date.now(),ready:[false,false]}
 r.link=location.href.split('#')[0]+'#arena='+r.secret+'.'+r.hostId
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
 $('network').textContent=r.playing?(away?'Reconnecting… Keep both tabs open.':'Connected · '+names[players[1-seat].id]):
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
 else {
  if(r.profileRequest)r.send(r.profileRequest)
  r.send(r.pending||{kind:'ping',to:r.remote})
 }
}

function broadcastState(advance=true){
 const r=room
 if(advance)r.rev++
 r.send({kind:'state',to:r.remote,rev:r.rev,game,profiles:players.map(p=>p.id),version:r.profileVersion,ack:r.ack})
}
function requestMove(action){
 const r=room
 if(r.pending)return
 r.pending={kind:'move',to:r.remote,rev:r.rev,action}
 r.send(r.pending)
 if(!finished)render()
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
  // Character updates never consume a move or invalidate an in-flight turn.
  if(r.playing&&m.kind==='character'&&validId(m.id)&&Number.isSafeInteger(m.seq)&&m.seq>r.ack){
   r.ack=m.seq
   if(!finished&&m.id!==players[0].id){
    players[1].id=ids[1]=m.id
    render()
   }
   r.profileVersion++
   broadcastState(false)
   return
  }
  if(r.playing&&m.kind==='move'&&m.rev===r.rev&&m.action){

   if(m.action.ready&&finished)readyUp(1)
   else if(game.turn===1&&advance(game,m.action))paint()
  }
  return
 }
 if(m.kind!=='state'||!Number.isSafeInteger(m.rev)||m.rev<r.rev)return
 const g=m.game
 if(!g||!Array.isArray(g.units)||g.units.length!==8||!g.units.every((u,i)=>u.team===(i>>2)&&cells.includes(u.pos)&&Number.isInteger(u.hp)&&u.hp>=0&&u.hp<=pieces[i%4].life))return
 if(![0,1].includes(g.turn)||![null,0,1].includes(g.winner)||!Array.isArray(g.points)||g.points.length!==2||!g.points.every(Number.isInteger))return
 if(!r.playing){
  r.remote=m.from;connected(r)
  players=[{id:r.hostId},{id:r.id}]
  seat=1
 }
 if(Number.isSafeInteger(m.version)&&m.version>=r.profileVersion&&Array.isArray(m.profiles)&&m.profiles.length===2&&m.profiles.every(validId)){
  const changed=m.version>r.profileVersion
  r.profileVersion=m.version
  players.forEach((p,i)=>p.id=m.profiles[i])
  if(r.profileRequest&&m.ack>=r.profileRequest.seq)r.profileRequest=null
  if(changed&&m.rev===r.rev)render()
 }
 if(m.rev===r.rev)return
 r.rev=m.rev;r.pending=null
 if(finished&&g.winner===null)modal.close()
 game=g;selected=inspected=-1;paint()
}
function readyUp(seat){
 room.ready[seat]=true
 if(room.ready.every(Boolean)){
  room.ready=[false,false]
  room.first=room.first?0:1
  start()
 }
}
const invite=/^#arena=([\w-]{43})\.(\d{1,2})$/.exec(location.hash)
if(invite&&validId(+invite[2]))inviteScreen(invite[1],+invite[2])
else start()
