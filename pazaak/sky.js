// Procedural view from orbit
function stars(){
 const c=document.querySelector('#sky'),g=c.getContext('2d')
 const w=c.width=1600,h=c.height=Math.round(1600*innerHeight/innerWidth)
 let seed=426
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const field=Array.from({length:65536},rand)
 const at=(x,y)=>field[(x&255)+256*(y&255)]
 const mix=(a,b,t)=>a+(b-a)*t
 function noise(x,y){
  let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  u*=u*(3-2*u);v*=v*(3-2*v)
  return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v)
 }
 const data=g.createImageData(w,h)
 const r=650,cx=-310,cy=h*.51+320
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
  let dx=x-cx,dy=y-cy,d=Math.sqrt(dx*dx+dy*dy)-r
  let n=0
  for(let s=185;s>1;s*=.47)n+=Math.sqrt(s/185)*noise(x/s,(y+x*.32)/s)
  const cloud=Math.pow(Math.max(0,n-.82),3)*Math.exp(-Math.abs(y+x*.3-h*.53)/260)
  let a=4+cloud*9,b=8+cloud*19,e=17+cloud*32
  const light=Math.max(0,(dx*.28-dy*.96)/r)
  if(d<0){
   let f=light**4*(.16+Math.exp(d/120))*(.35+n*n*.36)+Math.exp(d/7)*1.35*light
   a=4+f*66;b=8+f*143;e=17+f*214
  }else{
   let f=(Math.exp(-d/35)*.75+Math.exp(-d/4))*light**3
   a+=f*95;b+=f*150;e+=f*236
  }
  const grain=rand()*4
  data.data[k++]=a+grain;data.data[k++]=b+grain;data.data[k++]=e+grain;data.data[k++]=255
 }
 g.putImageData(data,0,0)
 for(let i=0;i<h*2.2;i++){
  const x=rand()*w,y=rand()*h
  if(Math.hypot(x-cx,y-cy)<r)continue
  g.fillStyle='rgba(210,233,255,'+rand()*.8+')'
  g.beginPath();g.arc(x,y,.25+rand()**6*1.15,0,7);g.fill()
 }
 const x=1380,y=h*.19
 let moon=g.createRadialGradient(x+9,y+6,7,x+8,y+6,49)
 ;['#070c15','#111c2b','#536778','#c1d3da'].forEach((v,i)=>moon.addColorStop([0,.7,.93,1][i],v))
 g.fillStyle=moon;g.beginPath();g.arc(x,y,42,0,7);g.fill()
}
stars()
let resizeTimer
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(stars,250)})
