// Run with Node 22+ using node poker/_tests/rooms.cjs.
// Mock the network and dialog, but use the production room, relay and deal code.
const path=require('node:path')
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn){
  for(let i=0;i<150;i++){if(fn())return;await wait(10)}
  throw Error('Timeout waiting for '+fn)
}
const peers=new Map(),routes=new Map()
function client(url='https://example.test/',method='blocked',cut=0){
 const hash=new URL(url).hash
 class Peer extends EventEmitter{
  constructor(id){
    super()
    this.id=id; this.channels=[]
    peers.set(id,this)
    if(method!=='stall')setTimeout(()=>this.emit(method==='blocked'?'error':'open',{type:'network'}),5)
  }
  destroy(){this.closed=true;peers.delete(this.id);for(const c of this.channels)c.close()}
  connect(id,{metadata}){
    const a=new EventEmitter(),b=new EventEmitter(),h=peers.get(id)
    const close=()=>{if(!a.open)return;a.open=b.open=false;a.emit('close');b.emit('close')}
    a.close=b.close=close
    a.send=m=>queueMicrotask(()=>a.open&&b.emit('data',structuredClone(m)))
    b.send=m=>queueMicrotask(()=>b.open&&a.emit('data',structuredClone(m)))
    b.metadata=metadata
    if(!h)return a
    this.channels.push(a);h.channels.push(b)
    setTimeout(()=>{
      if(this.closed||h.closed)return
      if(method==='drop')return a.emit('error',new Error('dropped'))
      h.emit('connection',b);a.open=b.open=true;b.emit('open')
    },method==='race'?28:5)
    return a
  }
 }
 const mqtt={connect(){
   const c=new EventEmitter()
   c.subscribe=(topic,opts,cb)=>{c.topic=topic;routes.set(topic,c);cb(null,[{qos:1}])}
   c.publish=(topic,text)=>{const dest=routes.get(topic);if(dest)setTimeout(()=>dest.emit('message',topic,Buffer.from(text)),2)}
   c.end=()=>{if(c.topic)routes.delete(c.topic);c.connected=false}
   setTimeout(()=>{c.connected=true;c.emit('connect')},5)
   return c
 }}
 const dom={}
 const dummy=()=>({style:{},close(){this.open=false},showModal(){this.open=true},insertAdjacentHTML(){}})
 const el=id=>dom[id]??=dummy()
 const location={hash,href:url,pathname:'/',search:''}
 const env=vm.createContext({window:{Peer,mqtt},Peer,mqtt,crypto,URLSearchParams,TextEncoder,TextDecoder,atob,btoa,
   $:el,modal:el('modal'),location,history:{replaceState(){location.hash=''}},console,
   setTimeout:(cb,t)=>setTimeout(cb,t===30000?(cut||3000):t===1500?15:t),clearTimeout,setInterval,clearInterval,
   room:null,turnTimer:null,me:0,game:null,small:5,archive:[],bots:['You','Tex','Ruby','Duke'],safeName:v=>String(v).replace(/[^A-Za-z0-9]/g,'').slice(0,8),
   panel:(title,content,locked)=>{el('modal').open=true;el('heading').textContent=title;el('body').innerHTML=content;el('close').hidden=locked},
   tick(){},solo(){},clickSound(){},render(){},blindSelect(){return ''}})
 for(const f of ['engine','relay','rooms'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8'),env)
 vm.runInContext('function dealNext(){game=Poker.deal(room.names,room.names.map(()=>1000),small);broadcast()}',env)
 return cmd=>vm.runInContext(cmd,env)
}
const host=async mode=>{
 const h=client(undefined,mode)
 await h("connectRoom(null,'Main',false,5)")
 await until(()=>h('room.ready'))
 return h
}
const invite=h=>h("$('url').value")
const guest=async(h,method,cut)=>{
 const v=client(invite(h),method,cut)
 await v("connectRoom(roomId,'P2')")
 return v
}
async function run(){
 for(const method of ['blocked','stall','drop','race','normal']){
  const h=await host(method)
  const v=await guest(h,method)
  await until(()=>v('room.admitted'))
  await wait(100)
  assert.equal(h('room.seats.length'),2)
  assert.equal(v("$('notice').textContent"),'Joined · Main, P2. Waiting for the host to deal.')
  if(['blocked','stall','drop'].includes(method))assert(v('room.link.relay'))
  if(method==='normal')assert(!v('room.link.relay'))
  h("$('start').onclick()")
  await until(()=>v("room.playing"))
  assert.equal(v('game.players[0].cards.length'),0)
  assert.equal(v('game.players[1].cards.length'),2)
  h('finishRoom()')
  await until(()=>!v('room'))
  assert.equal(v("$('heading').textContent"),'Disconnected')
  assert(v("$('close').hidden"))
  assert(v("$('body').innerHTML.includes('Play solo')"))
  console.log(method+' route passed')
 }
 const h=await host('blocked')
 const topic=[...routes.keys()].filter(k=>k.endsWith('/host')).at(-1)
 const broker=routes.get(topic)
 routes.delete(topic)
 const v=await guest(h,'blocked',250)
 await until(()=>!v('room'))
 assert.equal(v("$('heading').textContent"),'Connection failed')
 assert.equal(v("location.hash"),new URL(invite(h)).hash)
 assert(v("$('reason').textContent.includes('host did not respond')"))
 routes.set(topic,broker)
 await v("$('retry').onclick()")
 await until(()=>v("room.admitted"))
 assert.equal(h("room.names.join(',')"),'Main,P2')
 assert.equal(v('room.id'),h('room.id'))
 console.log('Timeout retained the link and retried the same host and nickname.')
 v('finishRoom()')
 await until(()=>h('room.names.length===1'))
 h('finishRoom()')
}
run().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
