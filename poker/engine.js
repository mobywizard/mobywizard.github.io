// Five-card draw. Seats run clockwise, starting at the bottom of the table.
const Poker = (() => {
  const labels = ['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush','Royal flush']
  const value = c => 2 + c % 13
  const suit = c => Math.floor(c / 13)
  const compare = (a,b) => {
    for (let i=0; i<a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
    return 0
  }
  function rank(cards) {
    const counts = {}
    for (const c of cards) counts[value(c)] = (counts[value(c)] || 0) + 1
    const r = Object.keys(counts).map(Number).sort((a,b)=>counts[b]-counts[a] || b-a)
    const flush = cards.every(c=>suit(c)===suit(cards[0]))
    const high = r.length!==5 ? 0 : r[0]-r[4]===4 ? r[0] : r.join()==='14,5,4,3,2' ? 5 : 0
    if (flush && high) return [high===14 ? 9 : 8,high]
    if (counts[r[0]]===4) return [7,...r]
    if (counts[r[0]]===3 && counts[r[1]]===2) return [6,...r]
    if (flush) return [5,...r]
    if (high) return [4,high]
    if (counts[r[0]]===3) return [3,...r]
    if (counts[r[1]]===2) return [2,...r]
    return [counts[r[0]]===2 ? 1 : 0,...r]
  }
  function shuffle() {
    const cards = Array.from({length:52},(_,i)=>i)
    const random = crypto.getRandomValues(new Uint32Array(52))
    for (let i=51;i>0;i--) {
      const j = Math.floor(random[i]/4294967296*(i+1))
      ;[cards[i],cards[j]] = [cards[j],cards[i]]
    }
    return cards
  }
  const live = p => !p.fold
  const canBet = p => live(p) && p.stack>0
  const pot = g => g.players.reduce((s,p)=>s+p.total,0)
  function next(g,from,test) {
    for (let k=1;k<=g.players.length;k++) {
      const n = (from+k)%g.players.length
      if (test(g.players[n])) return n
    }
    return -1
  }
  function pay(p,amount) {
    p.stack-=amount
    p.bet+=amount
    p.total+=amount
  }
  function deal(names,stacks,small=5,previous=null) {
    const g = {small,big:small*2,hand:(previous?.hand||0)+1, deck:shuffle(),phase:'open',
      players:names.map((name,i)=>({name,stack:stacks[i],cards:[],bet:0,total:0,fold:!stacks[i],last:null,drawn:null,action:''})),
      log:[],winners:[]}
    const count = g.players.filter(live).length
    if (count<2) throw Error('Two players required')
    g.button = next(g,previous?.button??0,live)
    g.sb = count===2 ? g.button : next(g,g.button,live)
    g.bb = next(g,g.sb,live)
    for(let i=0;i<5;i++) for(const p of g.players) if(live(p)) p.cards.push(g.deck.pop())
    for(const i of [g.sb,g.bb]) {
      const p=g.players[i]
      pay(p,Math.min(p.stack,i===g.sb?g.small:g.big))
      g.log.push(p.name+' posted '+(i===g.sb?'small':'big')+' blind '+p.bet)
    }
    g.price=g.minRaise=g.big
    advance(g,g.bb)
    return g
  }
  function limits(g) {
    const p=g.players[g.turn]
    const max=p.stack+p.bet
    const owe=Math.max(0,g.price-p.bet)
    const canRaise=max>g.price && (p.last===null || g.price-p.last>=g.minRaise)
      && g.players.some(o=>o!==p && canBet(o))
    return {call:Math.min(owe,p.stack),max,min:Math.min(g.price+g.minRaise,max),canRaise}
  }
  function advance(g,from) {
    if(g.players.filter(live).length===1) return settle(g)
    if(g.phase==='draw') {
      g.turn=next(g,from,p=>live(p)&&p.drawn===null)
      if(g.turn!==-1) return
      g.phase='final'
      g.log.push('Final betting')
      from=g.button
    }
    const bettors=g.players.filter(canBet)
    g.turn=next(g,from,p=>canBet(p)&&(p.bet<g.price || (bettors.length>1 && p.last===null)))
    if(g.turn!==-1) return
    if(g.phase==='final') return settle(g)
    g.phase='draw'
    g.price=0
    g.minRaise=g.big
    for(const p of g.players) { p.bet=0; p.last=null; if(live(p)) p.action='' }
    g.log.push('Draw')
    advance(g,g.button)
  }
  function act(g,i,type,arg) {
    if(i!==g.turn || g.phase==='end') return false
    const p=g.players[i]
    if(g.phase==='draw') {
      if(type!=='draw' || !Array.isArray(arg) || new Set(arg).size!==arg.length ||
        !arg.every(n=>Number.isInteger(n)&&n>=0&&n<5)) return false
      for(const n of arg) p.cards[n]=g.deck.pop()
      p.drawn=arg.length
      p.action=arg.length?'Drew '+arg.length:'Stood pat'
    } else {
      const {call,min,max,canRaise}=limits(g)
      if(type==='fold') { p.fold=true; p.action='Folded' }
      else if(type==='match') {
        pay(p,call)
        p.action=call?'Called '+call:'Checked'
      } else if(type==='raise' && canRaise && Number.isInteger(arg) && arg>=min && arg<=max) {
        p.action=(g.price?'Raised to ':'Bet ')+arg
        pay(p,arg-p.bet)
        g.minRaise=Math.max(g.minRaise,arg-g.price)
        g.price=arg
      } else return false
      p.last=g.price
      if(!p.stack) p.action='All in '+p.bet
    }
    g.log.push(p.name+' '+p.action.toLowerCase())
    advance(g,i)
    return true
  }
  function settle(g) {
    g.phase='end'
    g.turn=-1
    const ps=g.players
    g.show=ps.filter(live).length>1
    const scores=ps.map(p=>live(p)?rank(p.cards):null)
    const awards=ps.map(()=>0)
    let prev=0
    // Award each contribution layer separately. Odd chips go left of the button.
    for(const level of [...new Set(ps.map(p=>p.total))].sort((a,b)=>a-b)) {
      const involved=ps.filter(p=>p.total>=level)
      const amount=(level-prev)*involved.length
      prev=level
      if(!amount) continue
      if(involved.length===1) {
        involved[0].stack+=amount
        involved[0].total-=amount
        g.log.push(involved[0].name+' received '+amount+' back')
        continue
      }
      let best=[]
      for(let j=1;j<=ps.length;j++) {
        const i=(g.button+j)%ps.length
        if(ps[i].total<level || !scores[i]) continue
        const diff=best.length?compare(scores[i],scores[best[0]]):1
        if(diff>0) best=[i]
        if(diff===0) best.push(i)
      }
      best.forEach((i,k)=>awards[i]+=Math.floor(amount/best.length)+(k<amount%best.length?1:0))
    }
    ps.forEach((p,i)=>{
      p.stack+=awards[i]
      if(awards[i]) {
        g.winners.push({i,amount:awards[i]})
        g.log.push(p.name+' won '+awards[i]+(g.show?' · '+labels[scores[i][0]]:''))
      }
    })
  }
  function discards(cards) {
    const [kind]=rank(cards)
    const indices=cards.map((_,i)=>i)
    if(kind>=4) return []
    if(kind) return indices.filter(i=>cards.filter(c=>value(c)===value(cards[i])).length===1)
    for(let s=0;s<4;s++) {
      const off=indices.filter(i=>suit(cards[i])!==s)
      if(off.length===1) return off
    }
    for(let h=14;h>=5;h--) {
      const off=indices.filter(i=>{ const r=value(cards[i]);return (r>h || r<h-4)&&!(h===5&&r===14) })
      if(off.length===1) return off
    }
    return indices.sort((a,b)=>value(cards[a])-value(cards[b])).slice(0,3)
  }
  function bot(g) {
    const i=g.turn,p=g.players[i]
    if(g.phase==='draw') return act(g,i,'draw',discards(p.cards))
    const [k,h]=rank(p.cards)
    const {call,min,max,canRaise}=limits(g)
    const strength=k===0?(h-9)*.035:k===1?.31+h*.018:k===2?.7:k===3?.84:.98
    const pressure=call/Math.max(pot(g)-call,g.big)
    const final=g.phase==='final'
    const chance=Math.random()
    if(canRaise && (p.last===null || k>=4) &&
      chance<(.04+Math.pow(strength,3)*(final?.83:.57))) {
      const amount=g.price+Math.max(g.big,Math.round(pot(g)*(k>=3?.65:.4)/g.small)*g.small)
      return act(g,i,'raise',Math.min(max,Math.max(min,amount)))
    }
    const tolerance=strength+(final?0:.23)+Math.random()*.34
    if(call && k<4 && tolerance<Math.min(1,pressure)*(final?1.3:.98)) return act(g,i,'fold')
    return act(g,i,'match')
  }
  return {rank,compare,value,suit,labels,deal,limits,act,bot,pot}
})()
if(typeof module!=='undefined') module.exports=Poker
