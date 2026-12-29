// Original pixel scenery, table and sprites. Draw at game resolution for crisp edges.
function rng(seed) {
  return () => (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
}
function painter(c,w,h) {
  c.width=w;c.height=h
  const ctx=c.getContext('2d')
  return (x,y,width,height,col)=>{
    ctx.fillStyle=col
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(width),Math.round(height))
  }
}
function desert() {
  const c=document.querySelector('#sky'), rand=rng(411)
  const h=320, w=Math.round(h*innerWidth/innerHeight), rect=painter(c,w,h)
  const ctx=c.getContext('2d'), grad=ctx.createLinearGradient(0,0,0,h)
  ;['#100f2a','#20183e','#3c2360','#704080','#bf5a87','#fa856d','#ffbc77','#461f54','#1e1736','#100f20','#100f20'].forEach((color,i)=>grad.addColorStop(i/10,color))
  rect(0,0,w,h,grad)
  for(let j=0;j<w*.46;j++){
    const x=rand()*w,y=rand()*130
    const color=['#fff6cf','#ffdbac','#ca9dc4','#965795','#8d629d'][j%5]
    rect(x,y,1,1,color)
    if(j%15===0){rect(x-1,y,3,1,color);rect(x,y-1,1,3,color)}
  }
  const mx=Math.round(w*.842), my=58
  for(let y=-12;y<=12;y++) for(let x=-12;x<=12;x++){
    const d=x*x+y*y
    if(d<144 && (x-5)**2+(y+4)**2>113)rect(mx+x,my+y,1,1,d<112?'#ffe9ad':'#ffbc82')
  }
  for(let j=0;j<w*.15;j++){
    const x=rand()*w,y=96+rand()*87
    for(let k=0;k<5;k++) rect(x+rand()*32,y+rand()*4,4+rand()*25,1+rand()*2,j%3?'#ffb27823':'#65315e2e')
  }
  function ridge(b,col,amp){
    let s=0
    for(let x=0;x<w;x++){
      s=s*.94+rand()*2-1
      const y=b+amp*(Math.cos(x*.061)+.36*Math.sin(x*.18)+.57*Math.sin(x*.026))+s
      rect(x,y,1,h,col)
    }
  }
  ridge(183,'#bd5275',7)
  function mesa(at,top,width,base,color,light) {
    for(let y=top;y<base;y++){
      const t=(y-top)/(base-top)
      const dx=Math.round(width*(.52+t*.25+Math.max(0,t-.55)*2+(y===top?-.16:0)+rand()*.06))
      rect(at-dx,y,dx*2,1,color)
      rect(at+(at>w/2?-dx:dx-2),y,2+rand()*2,1,light)
      if(t<.8){rect(at-dx*.47,y,1,1,light);rect(at+dx*.48,y,2,1,light)}
    }
  }
  mesa(w*.087,138,17,207,'#88406d','#b14d73')
  mesa(w*.087+17,150,5,206,'#88406d','#b14d73')
  mesa(w*.912,145,22,214,'#793965','#af4b71')
  mesa(w*.912-20,161,6,214,'#793965','#af4b71')
  ridge(197,'#652f60',6)
  ridge(210,'#43204d',9)
  function cactus(x,y,s,col,light){
    const r=(a,b,ww,hh,c=col)=>rect(x+a*s,y+b*s,ww*s,hh*s,c)
    r(-2,-47,5,48);r(-1,-48,3,2);r(-1,-46,1,44,light)
    r(-9,-34,4,14);r(-8,-35,2,2);r(-8,-22,7,4);r(-7,-19,5,2);r(-6,-33,1,11,light)
    r(7,-39,4,14);r(8,-40,2,3);r(3,-27,7,4);r(3,-24,5,2);r(10,-38,1,11,light)
  }
  cactus(w*.115,224,.57,'#341c40','#4e2252')
  cactus(w*.95,226,.65,'#341c40','#4e2252')
  ridge(230,'#211731',6)
  cactus(w*.051,252,1.6,'#191329','#321b3e')
  cactus(w*.924,257,1.28,'#191329','#321b3e')
  for(let j=0;j<w*.6;j++) {
    const x=rand()*w, y=241+rand()*35
    for(let k=0;k<7;k++) rect(x+rand()*12,y-rand()*7,2+rand()*3,13,'#151125')
  }
  ridge(248,'#100f20',5)
}
function rail(){
  const c=document.querySelector('#rail')
  const w=400,h=2*Math.round(200*c.clientHeight/c.clientWidth)
  const r=painter(c,w,h),rand=rng(811)
  function oval(d,off,col){
    const a=w/2-d,b=h/2-d
    for(let i=0;i<b;i++) {
      const dx=Math.round(a*Math.sqrt(1-((b-i-.5)/b)**2))
      r(w/2-dx,d+i+off,2*dx,1,col)
      r(w/2-dx,h-d-i-1+off,2*dx,1,col)
    }
  }
  oval(0,0,'#100d1b')
  oval(2,0,'#391a25')
  oval(2,-2,'#693024')
  oval(3,-3,'#351323')
  oval(4,-3,'#ac5431')
  oval(5,-3,'#e69146')
  oval(6,-3,'#ad512c')
  oval(8,-3,'#903a28')
  oval(10,-3,'#52202a')
  oval(11,-3,'#ffc060')
  oval(12,-3,'#522723')
  oval(13,-3,'#112426')
  oval(14,-2,'#0a3935')
  const a=w/2-16,b=h/2-16
  for(let y=-b;y<b;y++) for(let x=-a;x<a;x++){
    const d=Math.hypot(x/a,y/b)
    if(d>1)continue
    const t=(1-d*d)*.86+rand()*.15
    const col='rgb('+Math.floor(9+t*18)+','+Math.floor(73+t*48)+','+Math.floor(65+t*34)+')'
    const angle=Math.atan2(y/b,x/a)
    const band=Math.hypot(x/(a-7),y/(b-7))
    r(w/2+x,h/2+y-1,1,1,Math.abs(band-1)*b<.45 && Math.cos(angle*96)>-.12?'#669269':col)
  }
}
function portrait(id) {
  const canvas=document.createElement('canvas'),r=painter(canvas,28,28)
  const ink='#1d1125', skin=['','#e49963','#ffd6a4','#bb6647'][id],shade=['','#a9533a','#e38c65','#7b3a31'][id]
  const hair=['','#582233','#9a3727','#242038'][id],shirt=['','#b3353d','#207b80','#6f488d'][id]
  const hat=['','#793323','#bb672b','#34304a'][id],rim=['','#e5783a','#ffba54','#746184'][id]
  r(0,0,28,28,['','#db7954','#409495','#8866aa'][id])
  r(0,17,28,11,'#38183755');r(0,21,28,7,'#31143255')
  r(4,10,20,14,ink);r(5,12,18,12,hair);r(7,11,14,11,shade);r(9,12,11,9,skin)
  r(6,15,2,3,shade);r(20,15,2,3,skin)
  r(3,25,22,3,ink);r(5,23,18,4,ink);r(6,24,16,4,shirt)
  r(10,23,8,3,ink);r(12,25,4,3,ink);r(12,22,4,2,shade)
  r(9,13,4,1,ink);r(15,13,4,1,ink)
  r(11,14,2,2,ink);r(16,14,2,2,ink)
  r(13,16,2,2,shade);r(13,19,3,1,ink)
  if(id===1) {
    r(7,17,3,4,hair);r(18,17,3,4,hair)
    r(8,18,12,4,ink);r(10,21,8,2,ink)
    r(8,18,12,2,'#f04436');r(10,19,8,3,'#b72536');r(12,22,4,2,'#b72536')
    r(10,18,5,1,'#ff8e4e')
  } else if(id===2){
    r(5,12,4,12,hair);r(20,12,3,12,hair);r(6,13,2,8,'#e26534');r(19,13,2,6,'#ef7835')
    r(10,14,2,1,ink);r(17,14,2,1,ink);r(13,19,3,1,'#a6353b')
    r(6,18,1,2,'#ffcf5c');r(21,18,1,2,'#ffcf5c')
  } else {
    r(7,17,3,5,hair);r(18,17,3,5,hair);r(9,20,10,4,hair);r(11,23,6,2,hair)
    r(11,18,7,1,ink);r(9,19,4,2,ink);r(16,19,4,2,ink);r(12,21,5,2,'#483352')
  }
  r(7,4,14,7,ink);r(8,2,12,4,ink);r(9,3,10,6,hat);r(8,5,12,5,hat)
  r(10,3,4,1,rim);r(9,4,2,3,rim);r(8,7,12,2,id===2?'#823029':'#25162b')
  r(14,7,3,2,'#ffc151')
  r(1,8,26,3,ink);r(3,10,22,2,ink);r(2,7,4,3,ink);r(22,7,4,3,ink)
  r(2,8,3,2,rim);r(23,8,3,2,rim);r(4,9,20,2,hat);r(5,9,18,1,rim)
  return '<img class="avatar" alt="" src="'+canvas.toDataURL()+'">'
}
const portraits=['',portrait(1),portrait(2),portrait(3)]
const symbols=[
 ['000010000','000111000','001111100','011111110','111111111','111111111','011101110','000010000','000111000'],
 ['000010000','000111000','001111100','011111110','111111111','011111110','001111100','000111000','000010000'],
 ['000111000','001111100','001111100','000111000','011111110','111111111','111111111','011010110','000111000'],
 ['011000110','111101111','111111111','111111111','011111110','001111100','000111000','000010000','000000000']
]
function sprite(rows,cls=''){
  let d=''
  rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')d+='M'+x+' '+y+'h1v1h-1Z'}))
  return '<svg aria-hidden="true" class="'+cls+'" viewBox="0 0 '+rows[0].length+' '+rows.length+'"><path fill="currentColor" d="'+d+'"/></svg>'
}
const suits=symbols.map(s=>sprite(s))
const coin='<svg viewBox="0 0 12 12" aria-hidden="true" class="coin"><path fill="#d87726" d="M3 0h6v1h2v2h1v6h-1v2H9v1H3v-1H1V9H0V3h1V1h2Z"/><path fill="#ffdc5e" d="M3 0h6v1h1v1h1v6h-1v1H9v1H3V9H2V8H1V2h1V1h1Z"/><path fill="#ed952a" d="M4 2h4v1h1v4H8v1H4V7H3V3h1Z"/><path fill="#ffe87d" d="M5 3h2v4H5Z"/><path fill="#fff3ac" d="M2 2h2v2H2Z"/></svg>'
function chips(){
  let s='<svg class="chips" aria-hidden="true" viewBox="0 0 42 23">'
  for(const [x,n,main,side,hi] of [[12,5,'#f6ae35','#ae5120','#ffe588'],[23,3,'#e84947','#972043','#ff9780'],[2,2,'#61a4f7','#3f438f','#93ecff']]){
    for(let i=0;i<n;i++) {
      s+='<g transform="translate('+x+' '+(13-i*3+(x===12?0:2))+')"><path fill="#152232" d="M2 0h13v1h2v5h-2v1H2V6H0V1h2Z"/><path fill="'+side+'" d="M1 2h15v3H1z"/><path fill="'+main+'" d="M3 0h11v1h2v2h-2v1H3V3H1V1h2Z"/><path fill="'+hi+'" d="M3 0h10v1H3zM5 2h7v1H5z"/><path fill="#fff0c3" d="M2 2h2v2H2zM7 3h3v2H7zM13 2h2v2h-2z"/></g>'
    }
  }
  return s+'</svg>'
}
