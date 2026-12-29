// Backup for browsers that cannot negotiate a WebRTC data channel. Use
// a fresh web crypto key pair per tab. The URL fragment pins the host key.
// Only encrypted, non-retained envelopes go through the community relay.
const enc=new TextEncoder(),dec=new TextDecoder()
const to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const from64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const curve={name:'ECDH',namedCurve:'P-256'}
async function identity(){
  const pair=await crypto.subtle.generateKey(curve,false,['deriveKey'])
  return {privateKey:pair.privateKey,pub:to64(await crypto.subtle.exportKey('raw',pair.publicKey))}
}
async function sessionKey(identity,remote){
  const pub=await crypto.subtle.importKey('raw',from64(remote),curve,false,[])
  return crypto.subtle.deriveKey({name:'ECDH',public:pub},identity.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function mqttLib(){
  if(window.mqtt)return
  await new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.onload=resolve;s.onerror=reject
    s.src='https://cdnjs.cloudflare.com/ajax/libs/mqtt/5.10.4/mqtt.min.js'
    document.head.append(s)
  })
}
function channel(send){
  const callbacks={}
  return {open:true,on:(event,fn)=>callbacks[event]=fn,emit:(event,v)=>callbacks[event]?.(v),
    send:data=>send({data}),close(){if(this.open){this.open=false;send({bye:true});this.emit('close')}}}
}
async function relay(r,id,name,hostKey){
  await mqttLib()
  if(room!==r||(!r.host&&r.admitted))return
  const topic='deadwood/v1/'+to64(await crypto.subtle.digest('SHA-256',enc.encode(id)))
  const local=r.identity.pub
  const links=new Map()
  const endpoint=remote=>topic+'/'+(remote===hostKey?'host':remote.slice(0,40))
  async function make(remote){
    const key=await sessionKey(r.identity,remote)
    let out=0,seq=0,chain=Promise.resolve()
    function send(data){
      chain=chain.then(async()=>{
        if(!client.connected&&data.ping)return
        const iv=crypto.getRandomValues(new Uint8Array(12))
        const msg=enc.encode(JSON.stringify({id,to:remote,n:++out,...data}))
        const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,msg)
        client.publish(endpoint(remote),JSON.stringify([r.host?'host':local,to64(iv),to64(cipher)]),{qos:1})
      }).catch(()=>{})
    }
    const conn=channel(send)
    const link={conn,send,seen:Date.now(),async receive(iv,cipher){
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(iv)},key,from64(cipher))
      const m=JSON.parse(dec.decode(plain))
      if(m.id!==id||m.to!==local||m.n<=seq)return
      seq=m.n
      link.seen=Date.now()
      if(m.bye){conn.open=false;conn.emit('close');return}
      if(!conn.open)return
      if(!links.has(remote)){
        if(!r.host||!m.hello||links.size>12)return
        links.set(remote,link)
        conn.metadata={name:m.hello}
        acceptGuest(r,conn)
        conn.emit('open')
      }else if(m.hello&&r.host&&!r.playing)lobby(r)
      if(m.data)conn.emit('data',m.data)
    }}
    return link
  }
  if(!r.host){
    const link=await make(hostKey)
    links.set(hostKey,link)
    attachHost(r,link.conn)
  }
  let queue=Promise.resolve()
  if(room!==r)return
  const client=mqtt.connect('wss://public.cloud.shiftr.io',{username:'public',password:'public',clean:true,reconnectPeriod:3500,connectTimeout:8000})
  client.on('message',(dest,bytes)=>{
    if(room!==r||bytes.length>100000||dest!==endpoint(local))return
    queue=queue.then(async()=>{
      const [sender,iv,body]=JSON.parse(dec.decode(bytes))
      if(r.host?!/^[\w-]{87}$/.test(sender):sender!=='host')return
      const remote=r.host?sender:hostKey
      const link=links.get(remote)||await make(remote)
      await link.receive(iv,body)
    }).catch(()=>{})
  })
  function status(text){
    if(room!==r||r.playing)return
    if(r.host&&$('backup'))$('backup').textContent=text
    if(!r.host&&!r.admitted&&$('notice'))$('notice').textContent=text
  }
  client.on('error',()=>status('Relay unavailable. Retrying...'))
  client.on('offline',()=>status('Relay disconnected. Retrying...'))
  const hello=()=>{if(client.connected&&!r.host&&!r.admitted)links.get(hostKey).send({hello:name})}
  client.on('connect',()=>{
    status('Connecting to relay...')
    client.subscribe(endpoint(local),{qos:1},err=>{
      if(err)return status('Relay subscription failed.')
      status(r.host?'Backup connection ready':'Connected. Waiting for the host...')
      hello()
    })
  })
  const retry=setInterval(hello,2500)
  const heartbeat=setInterval(()=>{
    for(const link of links.values())if(link.conn.open){
      if(Date.now()-link.seen>80000)link.conn.close()
      else link.send({ping:true})
    }
  },18000)
  r.stopRelay=()=>{
    clearInterval(heartbeat);clearInterval(retry)
    for(const link of links.values())link.conn.close()
    setTimeout(()=>client.end(true),400)
  }
}
