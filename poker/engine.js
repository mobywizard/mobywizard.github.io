// No-limit Texas Hold'em. Seats run clockwise, starting at the bottom of the table.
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
  // Score every five-card subset, including the board by itself.
  function best(cards) {
    let top=null
    const n=cards.length
    for(let a=0;a<n-4;a++)
      for(let b=a+1;b<n-3;b++)
        for(let c=b+1;c<n-2;c++)
          for(let d=c+1;d<n-1;d++)
            for(let e=d+1;e<n;e++) {
              const score=rank([cards[a],cards[b],cards[c],cards[d],cards[e]])
              if(!top || compare(score,top)>0) top=score
            }
    return top
  }
  const streets=['preflop','flop','turn','river']
  const describe=c=>['2','3','4','5','6','7','8','9','10','J','Q','K','A'][c%13]+'♠♦♣♥'[suit(c)]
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
    const g = {small,big:small*2,hand:(previous?.hand||0)+1, deck:shuffle(),board:[],phase:'preflop',
      players:names.map((name,i)=>({name,stack:stacks[i],cards:[],bet:0,total:0,fold:!stacks[i],last:null,action:''})),
      log:[],winners:[]}
    const count = g.players.filter(live).length
    if (count<2) throw Error('Two players required')
    g.button = next(g,previous?.button??0,live)
    g.sb = count===2 ? g.button : next(g,g.button,live)
    g.bb = next(g,g.sb,live)
    for(let round=0;round<2;round++){
      for(let j=1;j<=g.players.length;j++){
        const p=g.players[(g.button+j)%g.players.length]
        if(live(p)) p.cards.push(g.deck.pop())
      }
    }
    for(const i of [g.sb,g.bb]) {
      const p=g.players[i]
      pay(p,Math.min(p.stack,i===g.sb?g.small:g.big))
      g.log.push(p.name+' posted '+(i===g.sb?'small':'big')+' blind '+p.bet)
    }
    g.log.push('Preflop')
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
    const bettors=g.players.filter(canBet)
    // When only one stack remains, it can only call a real outstanding wager.
    if(bettors.length===1) g.price=Math.max(...g.players.filter(live).map(p=>p.bet))
    g.turn=next(g,from,p=>canBet(p)&&(p.bet<g.price || (bettors.length>1 && p.last===null)))
    if(g.turn!==-1) return
    if(g.phase==='river') return settle(g)
    g.phase=streets[streets.indexOf(g.phase)+1]
    g.deck.pop() // Burn one before each street.
    const dealt=g.deck.splice(-1*(g.phase==='flop'?3:1)).reverse()
    g.board.push(...dealt)
    g.log.push(g.phase[0].toUpperCase()+g.phase.slice(1)+' · '+dealt.map(describe).join(' '))
    g.price=0
    g.minRaise=g.big
    for(const p of g.players) { p.bet=0; p.last=null; if(live(p)) p.action='' }
    advance(g,g.button)
  }
  function act(g,i,type,arg) {
    if(i!==g.turn || g.phase==='end') return false
    const p=g.players[i]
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
    g.log.push(p.name+' '+p.action.toLowerCase())
    advance(g,i)
    return true
  }
  function settle(g) {
    g.phase='end'
    g.turn=-1
    const ps=g.players
    g.show=ps.filter(live).length>1
    const scores=ps.map(p=>live(p)&&g.show?best([...p.cards,...g.board]):null)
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
        if(ps[i].total<level || ps[i].fold) continue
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
  // Only the bot's two cards and public information enter this estimate.
  function strength(cards,board) {
    const [high,low]=cards.map(value).sort((a,b)=>b-a)
    if(!board.length) {
      if(high===low) return .53+high*.031
      const suited=suit(cards[0])===suit(cards[1])
      return (high+low)/36+(suited ? .08:0)+(high-low<=2 ? .06:0)
    }
    const all=cards.concat(board)
    const [kind,top]=best(all)
    const boardHigh=Math.max(...board.map(value))
    const ownPair=cards.some(c=>value(c)===top)
    const made=[high*.012,ownPair ? .27+top*.02+(top>=boardHigh ? .09:0):high*.014,
      .68,.81,.87,.91,.97,.99,1,1][kind]
    if(board.length===5 && compare(best(board),best(all))===0)return .17
    if(board.length===5||kind>=2)return made
    const flushDraw=cards.some(c=>all.filter(x=>suit(x)===suit(c)).length===4)
    const values=new Set(all.map(value))
    if(values.has(14))values.add(1)
    let straightDraw=false
    for(let i=1;i<=10;i++) {
      if([0,1,2,3,4].filter(j=>values.has(i+j)).length===4)straightDraw=true
    }
    return Math.min(.86,made+(flushDraw ? .24:0)+(straightDraw ? .15:0))
  }
  function bot(g) {
    const i=g.turn,p=g.players[i],power=strength(p.cards,g.board)
    const {call,min,max,canRaise}=limits(g)
    const pre=g.phase==='preflop'
    const odds=call/(pot(g)+call)
    const risk=odds*1.6+(call>g.big*5 ? .12:0)+(g.phase==='river' ? .08:0)
    const chance=Math.random()
    if(canRaise && (p.last===null || power>.9) &&
       chance<.035+power**3*(pre ? .57:.72)) {
      const size=Math.max(g.big,Math.round(pot(g)*(power>.8 ? .65:.4)/g.small)*g.small)
      return act(g,i,'raise',Math.min(max,Math.max(min,g.price+size)))
    }
    if(call && power<.88 && power+Math.random()*.24<risk) return act(g,i,'fold')
    return act(g,i,'match')
  }
  return {rank,best,compare,value,suit,labels,deal,limits,act,bot,pot}
})()
if(typeof module!=='undefined') module.exports=Poker
