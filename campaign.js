'use strict';
class CampaignController {
  constructor(){
    this.storageKey='agentXCampaignV1';
    // v1750: ?selftest runs on a throwaway save that starts empty (selftest.js). The real
    // campaign is never read or written in that mode.
    if(/[?&]selftest(&|=|$)/.test(location.search)){this.storageKey='agentXCampaignV1_selftest';try{localStorage.removeItem(this.storageKey)}catch(_){}}
    // v2900: the promo videos launch test jobs as they play, so they also run on a throwaway
    // save and never read or write the player's campaign.
    if(/[?&]promo(&|=|$)/.test(location.search)){this.storageKey='agentXCampaignV1_promo';try{localStorage.removeItem(this.storageKey)}catch(_){}}
    this.currentMission=null;
    this.open=false;
    this.returnPauseState=false;
    globalThis.AgentXCampaignContent.apply(this);
    this.state=this.load();
    this.state.inventory={...this.emptyInventory(),...(this.state.inventory||{})};
    this.state.ownedFrames=Array.isArray(this.state.ownedFrames)?this.state.ownedFrames.filter(id=>this.frames[id]):['AX-1'];
    if(!this.state.ownedFrames.includes('AX-1'))this.state.ownedFrames.unshift('AX-1');
    if(!this.frames[this.state.drone])this.state.drone='AX-1';
    if(!this.state.ownedFrames.includes(this.state.drone))this.state.ownedFrames.push(this.state.drone);
    this.state.loadout=Array.isArray(this.state.loadout)?this.state.loadout.slice(0,4):[null,null,null,null];
    while(this.state.loadout.length<4)this.state.loadout.push(null);
    this.state.internalLoadout=Array.isArray(this.state.internalLoadout)?this.state.internalLoadout.slice(0,4):[null,null,null,null];
    while(this.state.internalLoadout.length<4)this.state.internalLoadout.push(null);
    this.state.frameLoadouts=(this.state.frameLoadouts&&typeof this.state.frameLoadouts==='object')?this.state.frameLoadouts:{};
    this.state.mail=Array.isArray(this.state.mail)?this.state.mail:[];
    this.state.mail=this.state.mail.map(m=>({...m,priority:this.mailPriority(m)}));
    this.state.mailFlags=(this.state.mailFlags&&typeof this.state.mailFlags==='object')?this.state.mailFlags:{};
    this.state.discounts=(this.state.discounts&&typeof this.state.discounts==='object')?this.state.discounts:{};
    this.state.mailSeq=Math.max(0,Number(this.state.mailSeq)||0);
    this.selectedMailId=null;
    this.mailFilter='all';
    this.pendingMailVoicePriority=null;
    this.deferHubVoiceNotifications=false;
    this.pendingSkillPointVoice=false;
    this.pendingMission=null;
    this.activeLoadout=[null,null,null,null];
    this.activeCharges=[0,0,0,0];
    this.activeInternalLoadout=[null,null,null,null];
    this.activeWeapon='laser1';
    this.resetCombatEffects();
    for(const f of Object.values(this.factions))f.rep=this.state.reputation[f.id]??0;
    this.currentStageIndex=0;
    this.migrateProgressionV300();
    this.pruneContactOffers();
    if(this.state.deployedKit){this.recoverOrphanedKit();this.restoreFrameLoadout(this.state.drone,false);this.save()}
    this.normalizeLoadout();
    this.topUpLoadout(false);
    if(!this.state.frameLoadouts[this.state.drone])this.rememberCurrentFrameLoadout();
    this.ensureContractBoard();
    this.checkStandingRewards();   // v2820: any standing 100 reward missed before now
    this.ensureWelcomeMail();
    this.evaluateMailTriggers();
  }
  emptyInventory(){return Object.fromEntries(Object.keys(this.items||{}).map(id=>[id,0]))}
  defaultState(){
    return {money:12000,xp:0,drone:'AX-1',ownedFrames:['AX-1'],reputation:{trade:0,security:0,jackals:0,helix:0,quickbite:0},completed:0,failed:0,skills:[],inventory:this.emptyInventory(),weaponLoadout:null,loadoutCharges:[0,0,0,0],autoRestock:true,loadout:[null,null,null,null],internalLoadout:[null,null,null,null],frameLoadouts:{},boardGeneration:0,contractBoard:null,mail:[],mailSeq:0,mailFlags:{introShown:false},discounts:{},trainingInsuranceBenefit:false};
  }
  // v2240: quality grades have names. Colour only marks them (outlines, icons, slots), it is
  // never the name: Surplus white, Licensed green, Military blue, Experimental purple,
  // Partition orange. key is the internal colour used by the style classes.
  tierInfo(tier){return ({1:{name:'Surplus',key:'White',roman:'I'},2:{name:'Licensed',key:'Green',roman:'II'},3:{name:'Military',key:'Blue',roman:'III'},4:{name:'Experimental',key:'Purple',roman:'IV'},5:{name:'Partition',key:'Orange',roman:'V'}})[clamp(Number(tier)||1,1,5)]}
  tierClass(tier){return `tier${this.tierInfo(tier).key}`}
  xpThresholds(){return [0,600,1500,2800,4500,6500,9000,12000,15500,19500,24000,29000,34500,40500,47000,54000,61500,69500,78000,87000]}
  xpForLevel(level){const a=this.xpThresholds(),n=clamp(Math.round(Number(level)||1),1,a.length);return a[n-1]}
  normalMarketTier(level=this.levelForXP()){
    if(level>=14)return 5;if(level>=9)return 4;if(level>=5)return 3;if(level>=2)return 2;return 1
  }
  bestReputation(){return Math.max(...Object.values(this.factions).filter(f=>f.id!=='quickbite').map(f=>Number(f.rep)||0))}
  favourTierBoost(){
    const rep=this.bestReputation();let boost=rep>=60?2:(rep>=25?1:0);
    if(this.hasSkill('connections'))boost++;
    // Connections always adds a grade, even on top of top standing.
    return Math.min(3,boost)
  }
  marketAccessTier(){return clamp(this.normalMarketTier()+this.favourTierBoost(),1,5)}
  productAccess(product){
    if(!product)return {ok:false,reason:'Unavailable'};
    if(product.unique)return {ok:false,reason:`${this.factions[product.faction]?.name||'Faction'} reward · not sold`};
    if(product.faction){
      const rep=this.factions[product.faction]?.rep||0,need=product.repReq||25,lvl=Number(product.minLevel)||1;
      if(rep<need)return {ok:false,reason:`${product.factionName||this.factions[product.faction]?.name||'Faction'} rep ${need} required`};
      // Faction frames still respect operator level, so standing alone cannot open a Partition frame at level 3.
      return this.levelForXP()>=lvl?{ok:true,reason:`Faction access · rep ${rep}`}:{ok:false,reason:`Operator level ${lvl} required`}
    }
    // v2290: an open order is reported first, even if the piece is now on the shelf or
    // standing has since dropped, so it can always be seen and cancelled.
    if(this.isShelfHardware(product)&&this.state.marketOrder?.id===product.id){const n=this.orderWait();return {ok:false,order:true,onOrder:true,reason:`On order · arrives after ${n} more completed contract${n===1?'':'s'}`}}
    if(this.frames[product.id]&&this.state.ownedFrames.includes(product.id)&&this.isShelfHardware(product))return {ok:false,owned:true,reason:'Owned · select it in the Drone bay'};
    const access=this.marketAccessTier();
    if(product.tier>access)return {ok:false,reason:`Normally opens around level ${product.tier===2?2:(product.tier===3?5:(product.tier===4?9:14))} · favour can open it earlier`};
    if(this.isShelfHardware(product)){
      if(this.marketShelf().includes(product.id))return {ok:true,shelf:true,reason:'On the shelf this rotation'};
      return {ok:false,order:true,reason:'Not on the shelf · order it and it arrives after two completed contracts'};
    }
    return {ok:true,reason:product.tier>this.normalMarketTier()?'Early access through favour':'In stock'}
  }
  // v2250 (Dave: better gear should not simply be in stock, but it must not be an endless
  // grind either). Military grade and up (frames, weapons, internals) is not all in stock:
  // the market keeps a shelf of a few pieces that changes after every two completed
  // contracts. Anything else open to you can be ordered and arrives after two completed
  // contracts. Contacts also offer pieces after missions, cheaper and with no wait.
  // Surplus, Licensed and every consumable stay in stock.
  isShelfHardware(p){if(!p||p.unique||p.faction||p.free)return false;if(this.frames[p.id])return (p.tier||1)>=3;return (p.slot==='weapon'||p.slot==='internal')&&(p.tier||1)>=3}
  shelfPool(top){return this.marketProducts().filter(p=>this.isShelfHardware(p)&&p.tier<=top&&p.id!==this.state.marketOrder?.id&&!(this.frames[p.id]&&this.state.ownedFrames.includes(p.id)))}
  marketShelf(){
    const access=this.marketAccessTier(),done=this.state.completed||0;let s=this.state.marketShelf;
    if(access<3)return [];
    if(!s||!Array.isArray(s.ids)||done>=s.nextAt||access>(Number(s.access)||0)){
      // Five pieces, always at least one of the best grade open to you.
      const pool=this.shelfPool(access),pick=[],take=list=>{if(!list.length)return;const p=list[(Math.random()*list.length)|0];if(!pick.includes(p.id))pick.push(p.id)};
      take(pool.filter(p=>p.tier===access));
      for(let k=0;k<60&&pick.length<Math.min(5,pool.length);k++)take(pool);
      s=this.state.marketShelf={ids:pick,nextAt:done+2,access};this.save();
    }
    return s.ids
  }
  shelfChangesIn(){this.marketShelf();const s=this.state.marketShelf;return s?Math.max(1,s.nextAt-(this.state.completed||0)):0}
  orderWait(){const o=this.state.marketOrder;return o?Math.max(0,o.due-(this.state.completed||0)):0}
  placeOrder(id){
    const isFrame=!!this.frames[id],p=this.frames[id]||this.items[id],a=this.productAccess(p);
    if(!p||!a.order||a.onOrder||this.state.marketOrder||this.equipmentLocked())return false;
    if(isFrame&&this.state.ownedFrames.includes(id))return false;
    const price=isFrame?p.price:this.marketPrice(p);if(this.state.money<price)return false;
    const usedDiscount=!isFrame&&price<(Number(p.price)||0)?{...this.state.discounts[id]}:null;
    this.state.money-=price;if(!isFrame)this.consumeMarketDiscount(id);
    this.state.marketOrder={id,price,due:(this.state.completed||0)+2,discount:usedDiscount};
    this.save();this.renderHeader();this.renderShop();this.renderProgressionSandbox();return true
  }
  cancelOrder(){
    const o=this.state.marketOrder;if(!o)return false;
    this.state.money+=o.price;this.state.marketOrder=null;
    if(o.discount&&o.discount.percent>0){const d=this.state.discounts[o.id]||{percent:0,uses:0};this.state.discounts[o.id]={percent:Math.max(Number(d.percent)||0,Number(o.discount.percent)||0),uses:(Number(d.uses)||0)+1}}this.save();this.renderHeader();this.renderShop();this.renderProgressionSandbox();return true
  }
  grantHardware(id){
    if(this.frames[id]){if(!this.state.ownedFrames.includes(id))this.state.ownedFrames.push(id);if(!this.state.frameLoadouts[id])this.state.frameLoadouts[id]=this.blankFrameProfile()}
    else if(this.items[id])this.addStock(id,1)
  }
  // Called after every completed contract: an order that is due arrives with a note.
  tickMarket(){
    const o=this.state.marketOrder;if(!o||(this.state.completed||0)<o.due)return false;
    const isFrame=!!this.frames[o.id],p=this.frames[o.id]||this.items[o.id];this.state.marketOrder=null;if(!p)return false;
    if(isFrame&&this.state.ownedFrames.includes(o.id)){
      this.state.money+=o.price;
      this.enqueueMail({id:`order_refund_${o.id}_${this.state.completed}`,from:'VOX Market Desk',subject:`Order refunded: ${p.name}`,category:'system',priority:'normal',
        body:[`You already own the ${p.name}, so your order has been cancelled.`,`CR ${Number(o.price).toLocaleString()} has been returned to your account.`]});
      return true
    }
    this.grantHardware(o.id);
    this.enqueueMail({id:`order_${o.id}_${this.state.completed}`,from:'VOX Market Desk',subject:`Your order has arrived: ${p.name}`,category:'system',priority:'normal',
      body:[isFrame?`The ${p.name} frame is in your hangar. Select it in the Drone bay.`:`One ${p.name} is in your workshop stores. Fit it in the Drone bay.`,'Thank you for ordering through VOX.']});
    return true
  }
  openOfferFor(id){const done=this.state.completed||0;return this.state.mail.find(x=>x.reward?.type==='offer'&&x.reward.itemId===id&&!x.claimed&&done<x.reward.expiresAt)||null}
  maybeQueueGearOffer(m){
    const f=this.factions[m?.faction];if(!f||m.private||f.id==='quickbite')return false;
    const flags=this.state.mailFlags,done=this.state.completed||0,rep=Number(f.rep)||0;
    if(Number.isFinite(flags.offerNextAt)&&done<flags.offerNextAt)return false;
    const open=this.state.mail.filter(x=>x.reward?.type==='offer'&&!x.claimed&&done<x.reward.expiresAt).length;if(open>=2)return false;
    // Trusted standing (60) lets a contact bring in one grade above what the market opens to you.
    const access=this.marketAccessTier(),top=Math.min(5,access+(rep>=60?1:0));if(top<3)return false;
    if(!m.forceOffer&&Math.random()>=Math.min(.6,.25+rep/250))return false;
    const shelf=this.marketShelf(),o=this.state.marketOrder;
    const pool=this.shelfPool(top).filter(p=>p.tier>=Math.max(3,top-1)&&!shelf.includes(p.id)&&o?.id!==p.id&&!this.openOfferFor(p.id));
    if(!pool.length)return false;
    const p=pool[(Math.random()*pool.length)|0],isFrame=!!this.frames[p.id],pct=Math.min(.25,.10+rep/600),price=Math.round(p.price*(1-pct)/10)*10;
    const contact=this.contactForMission(m),grade=this.tierInfo(p.tier).name,id=`offer_${done}_${p.id}`,v=this.hashText(id)%3,an=/^[AEIOU]/i.test(p.name)?'an':'a';
    flags.offerNextAt=done+2;
    const from=contact?`${contact.name} · ${contact.role}, ${f.name}`:`${f.name} · Supply Desk`;
    const body=[
      [`I can get you ${an} ${p.name}. ${grade} grade, straight off a ${f.name} manifest.`,`${an==='an'?'An':'A'} ${p.name} has come free on our side. ${grade} grade, and nobody is asking where it went.`,`We have ${an} ${p.name} that nobody has claimed. ${grade} grade. I thought of you.`][v],
      `CR ${price.toLocaleString()} to you, ${Math.round(pct*100)}% under the market price. It goes straight to your ${isFrame?'hangar':'workshop stores'}.`];
    if(p.tier>access)body.push('That grade is not open to you on the market yet. Call it a favour for good work.');
    body.push('The offer stands for your next three completed contracts.');
    this.enqueueMail({id,from,subject:[`Offer: ${p.name}`,`Something for your drone: ${p.name}`,`Off the manifest: ${p.name}`][v],category:'gift',priority:'normal',reward:{type:'offer',itemId:p.id,price,expiresAt:done+3},body});
    return true
  }
  activeFrame(){return this.frames[this.state.drone]||this.frames['AX-1']}
  fittedInternalItems(){return (this.fittedInternalIds()||[]).map(id=>this.items[id]).filter(Boolean)}
  internalSum(prop){return this.fittedInternalItems().reduce((n,it)=>n+(Number(it[prop])||0),0)}
  internalProduct(prop){return this.fittedInternalItems().reduce((n,it)=>n*(Number(it[prop])||1),1)}

  // ---- v300 skills: cards with ranks; each rank id is stored in state.skills ----
  skillCard(id){return this.skillCards.find(c=>c.id===id||c.ranks.some(r=>r.id===id))||null}
  skillRankDef(id){for(const c of this.skillCards)for(const r of c.ranks)if(r.id===id)return r;return null}
  hasSkill(id){return this.state.skills.includes(id)}
  skillRank(cardId){const c=this.skillCard(cardId);return c?c.ranks.filter(r=>this.hasSkill(r.id)).length:0}
  nextSkillRank(cardId){const c=this.skillCard(cardId);return c?c.ranks.find(r=>!this.hasSkill(r.id))||null:null}
  skillPointsTotal(){return Math.max(1,this.levelForXP())}
  skillPointsSpent(){return this.state.skills.reduce((n,id)=>n+(this.skillRankDef(id)?.cost||0),0)}
  skillPointsAvailable(){return Math.max(0,this.skillPointsTotal()-this.skillPointsSpent())}
  skillCanBuy(cardId){const r=this.nextSkillRank(cardId);return !!r&&this.skillPointsAvailable()>=r.cost}
  purchaseSkill(cardId){
    const r=this.nextSkillRank(cardId);if(!r||!this.skillCanBuy(cardId))return false;
    this.state.skills.push(r.id);this.normalizeLoadout();
    if(r.id==='connections'||r.id.startsWith('insurance')||r.id.startsWith('negotiator'))this.generateContractBoard();
    this.save();this.renderHeader();this.renderPerks();this.renderWorkshop();return true
  }
  respecCost(){return 250*this.levelForXP()}
  respecSkills(free=false){
    if(this.equipmentLocked()||!this.state.skills.length)return false;
    const cost=free?0:this.respecCost();if(this.state.money<cost)return false;
    this.state.money-=cost;this.state.skills=[];this.normalizeLoadout();this.generateContractBoard();
    this.save();this.renderHeader();this.renderPerks();this.renderWorkshop();return true
  }
  // ---- v300 equipment ----
  weaponItem(){const id=this.currentMission?this.activeWeapon:this.state.weaponLoadout;return this.items[id]||this.items.laser1}
  laserDamagePerPulse(){return Number(this.weaponItem().damage)||1}
  laserDamageAgainst(target){
    let d=this.laserDamagePerPulse();
    if(this.fx.overchargeT>0)d*=2;
    if(this.hasSkill('killingStreak'))d*=1+.10*Math.min(5,this.fx.streak);
    if(this.hasSkill('executioner')&&target&&target.maxHp>0&&target.hp/target.maxHp<.30)d*=1.5;
    d*=globalThis.AgentXTenders?.laserMultiplier?.(target)??1; // v1100 shield tenders
    return d
  }
  packSize(item){if(!item||item.slot!=='consumable')return 0;return (Number(item.pack)||1)+(this.hasSkill('quartermaster')?1:0)+(Number(this.activeFrame().packBonus)||0)}
  lockTimeMultiplier(){return (this.hasSkill('fastLock')?.5:1)*(Number(this.activeFrame().lockMult)||1)*this.internalProduct('lockMult')}
  lockHoldMultiplier(){return this.hasSkill('fastLock')?2:1}
  boltToleranceMultiplier(){return (this.hasSkill('pointDefence')?1.5:1)*(Number(this.activeFrame().boltTolMult)||1)*this.internalProduct('aimMult')*(Number(this.weaponItem().boltTolMult)||1)}
  // v430 market: a weapon's own numbers beside the fitted weapon's, so the families'
  // trade-offs are visible without reading prose. Frame and skill bonuses are excluded.
  weaponStats(w){
    w=w||this.items.laser1;
    return {damage:Number(w.damage)||1,burst:w.burstFixed?w.burstFixed:4+(Number(w.burstBonus)||0),cycle:Number(w.intervalMult)||1,
      aim:Number(w.aimMult)||1,shootDown:Number(w.boltTolMult)||1,structure:Math.max(1,Number(w.structureDamage)||1)}
  }
  weaponCompareHtml(p){
    const fittedId=this.state.weaponLoadout||'laser1',fitted=this.items[fittedId]||this.items.laser1,a=this.weaponStats(p),b=this.weaponStats(fitted);
    const pct=v=>`${Math.round(v*100)}%`,rate=v=>v===1?'normal':(v>1?`${v.toFixed(1)}× slower`:`${(1/v).toFixed(1)}× faster`);
    const rows=[['Damage per shot',a.damage,b.damage,v=>String(v),1],['Shots per burst',a.burst,b.burst,v=>String(v),1],['Firing rate',a.cycle,b.cycle,rate,-1],
      ['Hit size vs fighters',a.aim,b.aim,pct,1],['Shooting down fire',a.shootDown,b.shootDown,pct,1],['Damage to armour and structures',a.structure,b.structure,v=>`${v}×`,1]];
    const cls=(x,y,dir)=>x===y?'':((x-y)*dir>0?'better':'worse');
    return `<div class="weaponCompare"><div class="weaponCompareHead"><span></span><span>This</span><span>Fitted: ${this.escapeHtml(fitted.name)}</span></div>${rows.map(([n,x,y,f,dir])=>`<div class="weaponCompareRow"><span>${n}</span><b class="${cls(x,y,dir)}">${f(x)}</b><span>${f(y)}</span></div>`).join('')}</div>`
  }
  // Damage every non-fighter laser target takes per hit. The Pulse Laser stays at 1.
  structureDamage(){return Math.max(1,Number(this.weaponItem().structureDamage)||1)}
  restockDiscount(){return this.hasSkill('quartermaster')?.85:1}

  // ---------- Operator record: stats and achievements (v58) ----------
  // Only real contracts count (not DEV tests or the simulator). Contract results
  // are bumped with force because currentMission is being cleared at that moment.
  statsLive(){const m=this.currentMission;return !!m&&!m.devTest&&!m.devTemplateTest&&!m.devGroundTest&&!m.training}
  stats(){
    const s=this.state.stats||(this.state.stats={});
    s.contracts=s.contracts||{done:0,failed:0,abandoned:0,byFaction:{}};s.kills=s.kills||{fighters:0,armour:{},generators:0,reactors:0,moons:0,knees:0};
    for(const k of['shotDown','dronesLost','creditsEarned','insurancePaid','cleanRuns'])s[k]=s[k]||0;
    if(!this.state.achievements)this.state.achievements={};return s
  }
  bumpStat(path,n=1,force=false){
    if(!force&&!this.statsLive())return;
    const s=this.stats(),keys=path.split('.');let o=s;
    for(let i=0;i<keys.length-1;i++)o=o[keys[i]]||(o[keys[i]]={});
    const k=keys[keys.length-1];o[k]=(o[k]||0)+n;this.checkAchievements();
    if(keys[0]==='kills')this.recordBounty(keys,n)
  }
  // v480 bounties: every confirmed kill on a real mission pays credits and a little XP,
  // scaled by target and risk (fighter 1, armour 1, heavy walker 3, generator 2, reactor 5).
  // Fight contracts carry part of their pay this way, and a
  // fight met on a delivery pays the same as the same fight anywhere else.
  bountyUnits(keys){
    const kind=keys[1],sub=keys[2];
    if(kind==='fighters')return 1;
    if(kind==='generators')return 2;
    if(kind==='reactors')return 5;
    if(kind==='aces')return 5; // v810: on top of the fighter kill itself
    if(kind==='tenders')return 3; // v1100: shield tenders, also on top of the kill
    if(kind==='minelayers')return 2; // v1950: on top of the kill
    // v1800: back to 1 and 2. A bot pilot (selftest.js) clears six ghosts only 11 to 26%
    // slower than six pirates, taking the same hits, so v1720's 2 and 3 overpaid them.
    if(kind==='ghosts')return 1;
    if(kind==='jammers')return 2;
    // Armour fields are large (15-27 units), so each unit is worth less than a fighter duel.
    if(kind==='armour')return ['strider','crab','tesla'].includes(sub)?3:1;
    return 0
  }
  recordBounty(keys,n=1){
    const m=this.currentMission;if(!m||m.training||m.devTest||m.devTemplateTest||m.devGroundTest)return;
    // v1830: no bounty on a lattice you were paid to leave asleep (Lattice Survey, woken).
    if(typeof routeDiversion!=='undefined'&&routeDiversion.active&&routeDiversion.surveyJob&&routeDiversion.state==='latticeFight')return;
    const units=this.bountyUnits(keys)*n;if(units<=0)return;
    const risk=Math.max(1,Number(m.risk)||1),b=this.missionBounty||(this.missionBounty={cr:0,xp:0,counts:{}});
    const cr=units*(100+90*risk)*this.contractPayMultiplier(risk)*(this.hasSkill('bountyBroker')?1.25:1);
    // v1720: kills carry real experience, so a fight is worth more than a quiet delivery of
    // the same risk (was 4+2 per risk point a unit). Armour fields have 15-27 units, so
    // each counts half for experience.
    b.cr+=cr;b.xp+=units*(10+4*risk)*(keys[1]==='armour'?.5:1);
    // Remembered for the kill callout ("HOSTILE DOWN · +CR 550").
    this.lastBounty={cr:Math.round(cr/10)*10,at:performance.now()};
    const label=keys[1]==='armour'?(['strider','crab','tesla'].includes(keys[2])?'heavy walkers':'armour'):keys[1];
    b.counts[label]=(b.counts[label]||0)+n
  }
  bountyTag(){const b=this.lastBounty;return b&&performance.now()-b.at<400&&b.cr>0?` · +CR ${b.cr.toLocaleString()}`:''}
  bountySummary(){
    const b=this.missionBounty;if(!b||b.cr<=0)return null;
    const names={ghosts:['ghost construct','ghost constructs'],jammers:['ghost jammer','ghost jammers'],fighters:['fighter','fighters'],armour:['armour unit','armour units'],'heavy walkers':['heavy walker','heavy walkers'],generators:['generator','generators'],reactors:['reactor','reactors'],aces:['named ace','named aces'],tenders:['shield tender','shield tenders'],minelayers:['minelayer','minelayers']};
    const text=Object.entries(b.counts).map(([k,v])=>`${v} ${(names[k]||[k,k])[v===1?0:1]}`).join(', ');
    return {cr:Math.round(b.cr/50)*50,xp:Math.round(b.xp),text}
  }
  armourKills(){return Object.values(this.stats().kills.armour).reduce((a,b)=>a+b,0)}
  // v2480 (Dave: get the organisation logos in here). The canonical network marks from
  // network-logos.js, drawn inline beside each network and storyline on the Networks tab.
  networkLogoSvg(id,cls=''){
    const def=globalThis.AgentXNetworkLogos?.[id];if(!def)return'';
    return`<svg class="networkLogoMark ${cls}" viewBox="${def.viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" data-vector-ignore="1">${def.paths.map(d=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="square" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`
  }
  networkIdForName(name){
    const t=String(name||'').toLowerCase();
    if(t.includes('free traders'))return'trade';if(t.includes('osd')||t.includes('orbital security'))return'security';
    if(t.includes('red jackal'))return'jackals';if(t.includes('helix'))return'helix';if(t.includes('quickbite'))return'quickbite';
    if(/(^|[^a-z])vox([^a-z]|$)/.test(t))return'vox';return''
  }
  storyArcs(){
    const f=this.state.mailFlags||{},arc=(name,flags)=>({name,done:flags.filter(x=>f[x+'Done']).length,total:flags.length});
    return[arc('Mara Venn · VOX',['mara1','mara2','mara3']),arc('Kudo Shang · OSD',['kudo1','kudo2','kudo3']),arc('Corvella Pallis · Free Traders',['corvella1']),
      arc('Cassian Erivan-Snade · Red Jackals',['cassian1']),arc('Navira Derris · Helix',['helix1','helix2']),arc('Nyxo Malloc · QuickBite',['nyxo1','nyxo2']),
      ...(globalThis.AgentXCustodianHunt?[arc(AgentXCustodianHunt.arcName,AgentXCustodianHunt.steps.map(s=>s.flag))]:[]),
      ...(globalThis.AgentXFactionContent?.chains||[]).map(c=>arc(c.arcName,c.steps.map(s=>s.flag).concat((globalThis.AgentXFactionContent.epilogues||[]).filter(e=>e.faction===c.faction).map(e=>e.flag))))]
  }
  achievementDefs(){
    const s=this.stats(),bt=s.contracts.byTemplate||{},k=s.kills,heavy=(k.armour.strider||0)+(k.armour.crab||0)+(k.armour.tesla||0),f=this.state.mailFlags||{};
    const minRep=Math.min(...Object.values(this.factions).map(x=>x.rep));
    const chains=globalThis.AgentXFactionContent?.chains||[];
    const agentDone=chains.reduce((n,c)=>n+c.steps.filter(st=>f[st.flag+'Done']).length,0),capstones=chains.filter(c=>f[c.steps[2].flag+'Done']).length;
    return[
      {id:'firstContract',name:'On the Books',text:'Complete a contract.',v:s.contracts.done,goal:1},
      {id:'contractor',name:'Contractor',text:'Complete 25 contracts.',v:s.contracts.done,goal:25},
      {id:'veteran',name:'Veteran Operator',text:'Complete 100 contracts.',v:s.contracts.done,goal:100},
      {id:'ace',name:'Ace',text:'Destroy 50 fighters.',v:k.fighters,goal:50},
      {id:'swarmBreaker',name:'Swarm Breaker',text:'Destroy 250 fighters.',v:k.fighters,goal:250},
      {id:'pointDefence',name:'Point Defence',text:'Shoot down 250 projectiles.',v:s.shotDown,goal:250},
      {id:'wallOfFire',name:'Wall of Fire',text:'Shoot down 1,000 projectiles.',v:s.shotDown,goal:1000},
      {id:'kneeCapper',name:'Knee Capper',text:'Break 50 walker knees.',v:k.knees,goal:50},
      {id:'armourBreaker',name:'Armour Breaker',text:'Destroy 100 ground armour.',v:this.armourKills(),goal:100},
      {id:'toppler',name:'Toppler',text:'Bring down 10 heavy walkers.',v:heavy,goal:10},
      {id:'cleanRun',name:'Clean Run',text:'Complete a contract without taking a hit.',v:s.cleanRuns,goal:1},
      {id:'untouchable',name:'Untouchable',text:'Complete 10 contracts without taking a hit.',v:s.cleanRuns,goal:10},
      {id:'reactorSpecialist',name:'Reactor Specialist',text:'Destroy 3 reactors.',v:k.reactors,goal:3},
      {id:'moonbreaker',name:'Moonbreaker',text:'Destroy a moon.',v:k.moons,goal:1},
      {id:'longGame',name:'The Long Game',text:'Finish the VOX story.',v:f.kudo3Done?1:0,goal:1},
      {id:'wellConnected',name:'Well Connected',text:'Reach Favoured with every network.',v:Math.max(0,minRep),goal:25},
      // v500: goals for the faction, bounty, elite, diversion and Black Contract content.
      {id:'insideMan',name:'Inside Man',text:'Complete a faction agent mission.',v:agentDone,goal:1},
      {id:'fiveFavours',name:'Five Favours',text:'Earn the unique reward from every network.',v:capstones,goal:5},
      {id:'bountyHunter',name:'Bounty Hunter',text:'Earn CR 100,000 in bounties.',v:s.bountyEarned||0,goal:100000},
      {id:'headHunter',name:'Head Hunter',text:'Earn CR 1,000,000 in bounties.',v:s.bountyEarned||0,goal:1000000},
      {id:'eliteOperator',name:'Elite Operator',text:'Complete 10 elite contracts.',v:s.contracts.elite||0,goal:10},
      {id:'goodSamaritan',name:'Good Samaritan',text:'Investigate 10 route diversions or distress beacons.',v:s.diversionsInvestigated||0,goal:10},
      {id:'remnantHunter',name:'Remnant Hunter',text:'Finish a Black Contract at threat 5.',v:Number(f.blackThreat)||0,goal:5},
      {id:'networkBreaker',name:'Network Breaker',text:'Finish a Black Contract at threat 10.',v:Number(f.blackThreat)||0,goal:10},
      {id:'aceHunter',name:'Ace Hunter',text:'Destroy 5 named aces.',v:k.aces||0,goal:5},
      // v900: goals for the overnight board work and favours (stats.contracts.byTemplate).
      {id:'tunnelRat',name:'Tunnel Rat',text:'Complete 5 Bunker Raids.',v:bt.bunker_raid||0,goal:5},
      {id:'hiveBurner',name:'Hive Burner',text:'Complete 3 Nest Clearances.',v:bt.nest_clearance||0,goal:3},
      {id:'factoryCloser',name:'Factory Closer',text:'Complete a Factory Strike.',v:bt.factory_strike||0,goal:1},
      {id:'lunchHero',name:'Lunch Hero',text:'Complete 10 Taco Runs.',v:bt.taco_run||0,goal:10},
      {id:'stationGuard',name:'Station Guard',text:'Complete 5 Station Defences.',v:bt.station_defence||0,goal:5},
      {id:'favourite',name:"Everyone's Favourite",text:'Complete 5 personal favours.',v:s.favoursDone||0,goal:5},
      // v1080: world-type content (ice, crystal and arid ground).
      {id:'coldStart',name:'Cold Start',text:'Complete 3 Ice Field Armour contracts.',v:bt.ice_field_armour||0,goal:3},
      {id:'crystalCourier',name:'Crystal Courier',text:'Complete 3 Crystal Consignments.',v:bt.crystal_consignment||0,goal:3},
      {id:'cartographer',name:'Cartographer',text:'Complete 5 Survey Runs.',v:bt.survey_run||0,goal:5},
      {id:'tenderBreaker',name:'Tender Breaker',text:'Destroy 10 shield tenders.',v:k.tenders||0,goal:10},
      {id:'surveyor',name:'Surveyor',text:'Land on an ice, a crystal and an arid world.',v:['ice','crystal','arid'].filter(w=>this.state.seenProfiles?.[`world_${w}`]).length,goal:3},
      // v1540: ghost constructs, volcanic worlds and the new land jobs.
      {id:'ghostbreaker',name:'Ghostbreaker',text:'Destroy 15 ghost constructs.',v:(k.ghosts||0)+(k.jammers||0),goal:15},
      {id:'laneSweeper',name:'Lane Sweeper',text:'Shoot 20 mines laid by minelayers.',v:s.minesShot||0,goal:20},
      {id:'signalRestored',name:'Signal Restored',text:'Destroy 5 ghost jammers.',v:k.jammers||0,goal:5},
      {id:'quietPassage',name:'Quiet Passage',text:'Fly past a dormant lattice without waking it.',v:s.latticesPassed||0,goal:1},
      {id:'firewalker',name:'Firewalker',text:'Land on a volcanic world.',v:this.state.seenProfiles?.world_volcanic?1:0,goal:1},
      {id:'ventReader',name:'Vent Reader',text:'Complete 3 Vent Surveys.',v:bt.vent_survey||0,goal:3},
      {id:'blackBox',name:'Black Box',text:'Complete 3 Crash Recoveries.',v:bt.crash_recovery||0,goal:3},
      {id:'lightsOn',name:'Lights On',text:'Complete 3 Relay Repairs.',v:bt.relay_repair||0,goal:3},
      {id:'impactRecord',name:'Impact Record',text:'Complete 3 Core Samples jobs.',v:bt.crater_cores||0,goal:3},
      {id:'lightTouch',name:'Light Touch',text:'Complete 3 Lattice Surveys without waking the lattice.',v:s.latticeQuiet||0,goal:3},
      {id:'shepherd',name:'Shepherd',text:'See 3 convoy freighters safely through.',v:s.convoysSafe||0,goal:3},
      {id:'nothingToDeclare',name:'Nothing to Declare',text:'Finish 3 Customs Runs without being scanned.',v:s.customsClean||0,goal:3},
      {id:'everyLastPod',name:'Every Last Case',text:'Deliver at least 9 in 10 cases from a Cargo Spill.',v:s.spillTidy||0,goal:1}
    ]
  }
  checkAchievements(){
    const got=this.state.achievements||(this.state.achievements={});
    for(const a of this.achievementDefs())if(!got[a.id]&&a.v>=a.goal){got[a.id]=this.state.completed||0;if(typeof mode!=='undefined'&&mode==='play')callout(`ACHIEVEMENT · ${a.name.toUpperCase()}`,1.2)}
  }
  // ---- v300 in-mission combat effects (consumables and skills) ----
  resetCombatEffects(){this.fx={overchargeT:0,flareT:0,naniteLeft:0,naniteT:0,streak:0,lastStandUsed:false,graceT:0,boltsShot:0,hotCD:0}}
  updateCombatEffects(dt){
    const fx=this.fx;if(!fx)return;
    fx.overchargeT=Math.max(0,fx.overchargeT-dt);fx.flareT=Math.max(0,fx.flareT-dt);fx.graceT=Math.max(0,fx.graceT-dt);fx.hotCD=Math.max(0,fx.hotCD-dt);
    if(fx.naniteLeft>0){fx.naniteT-=dt;if(fx.naniteT<=0){fx.naniteT=1.2;if(shield<this.maxShield()){shield++;hud()}fx.naniteLeft--;}}
    if(typeof fighters!=='undefined')for(const f of fighters)if(f.stunT>0)f.stunT=Math.max(0,f.stunT-dt);
    globalThis.AgentXHijacked?.update(dt);globalThis.AgentXAces?.update(dt);globalThis.AgentXTenders?.update(dt);globalThis.AgentXMinelayers?.update(dt);globalThis.AgentXGhosts?.update(dt)
  }
  onFighterKilled(f){
    globalThis.AgentXHijacked?.onKilled(f);
    this.fx.streak++;this.bumpStat('kills.fighters');globalThis.AgentXAces?.onKilled(f);globalThis.AgentXTenders?.onKilled(f);globalThis.AgentXMinelayers?.onKilled(f);globalThis.AgentXGhosts?.onKilled(f);
    // Field Lattice (Helix reward): every kill feeds the shield back by one.
    const gain=this.currentMission?this.internalSum('killShield'):0;
    if(gain>0&&typeof shield!=='undefined'&&shield<this.maxShield()){shield=Math.min(this.maxShield(),shield+gain);hud()}
  }
  // Hot Box (QuickBite reward): each new stage tops up every fitted consumable by one charge.
  onStageAdvance(){
    if(!this.currentMission||!(this.internalSum('stageRefill')>0))return;
    let added=0;const n=this.internalSum('stageRefill');
    for(let i=0;i<this.activeSlotCount();i++){
      const item=this.items[this.activeLoadout[i]];if(!item)continue;
      const pack=this.packSize(item),k=Math.min(n,pack-this.activeCharges[i]);if(k>0){this.activeCharges[i]+=k;added+=k}
    }
    const src=this.fittedInternalItems().filter(it=>it.stageRefill>0).sort((a,b)=>b.stageRefill-a.stageRefill)[0];
    if(added){this.syncDeployedKit();this.updateGearHud();callout(`${String(src?.hud||'STORES')} · STORES TOPPED UP`,.6)}
  }
  onPlayerHit(){this.fx.streak=0;this.missionHits=(this.missionHits||0)+1}
  onBoltShotDown(bolt){
    this.bumpStat('shotDown');
    // Interdictor Array (OSD reward): the fighter that fired the projectile is stalled.
    const stall=this.currentMission?this.internalSum('boltStall'):0,src=bolt?.src;
    if(stall>0&&src&&!src.dead&&!src.dying)src.stunT=Math.max(src.stunT||0,stall);
    if(!this.hasSkill('pointDefence2'))return;
    this.fx.boltsShot++;
    if(this.fx.boltsShot%3===0&&shield<this.maxShield()){shield++;hud();callout('POINT DEFENCE · SHIELD +1',.45)}
  }
  tryLastStand(){
    if(!this.hasSkill('lastStand')||this.fx.lastStandUsed||!this.currentMission)return false;
    this.fx.lastStandUsed=true;this.fx.graceT=2;callout('LAST STAND',.7);return true
  }
  hotTriggerReady(){return this.hasSkill('hotTrigger')&&this.fx.hotCD<=0}
  armHotTrigger(){this.fx.hotCD=BASE_LASER_INTERVAL*this.laserIntervalMultiplier()*2}
  // v300: hostile toughness follows the gear band a contract's risk expects, so a
  // correctly equipped drone always needs ~10-14 pulses per kill, under-gearing hurts
  // and over-gearing shreds. Pay is computed before this and is unaffected.
  contractToughnessScale(risk){
    const dmg=[1,1.5,2,2.75,3.5],band=clamp(1+Math.floor((Math.max(1,Number(risk)||1)-1)/2),1,5);
    return dmg[band-1]
  }
  scaleContractToughness(modules,risk){
    const k=this.contractToughnessScale(risk);
    // v1810: the same rule for fights that live inside another stage (station defence, wreck
    // ambush, taco run, combat recovery). They were added after v300 and kept hull 12 at
    // every risk, so a risk 9 station fight took 4 pulses a kill where a risk 9 dogfight
    // took 14, while the card promised the same weapon grade for both.
    const scaled=new Set(['fighters','customs_drones','combat_recovery','station_defence_recovery','asteroid_wreck_recovery','taco_asteroid_delivery']);
    for(const m of modules||[])if(scaled.has(m.type)&&Number(m.target)>0&&!m.toughnessScaled){
      const base=Math.max(12,Number(m.fighterHp)||12);m.fighterHp=Math.round((12+(base-12)*.5)*k);m.toughnessScaled=true;
      // Elite risk adds bodies rather than more hull: +10% hostiles per point above 9, at most 22.
      if(risk>9&&Number.isFinite(Number(m.target)))m.target=Math.min(22,Math.round(Number(m.target)*(1+.1*(risk-9))))
    }
    return modules
  }
  maxContractRisk(){
    // Risk rises mainly with experience; strong favour can surface harder work early.
    const lvl=this.levelForXP(),rep=this.bestReputation();
    let cap=clamp(3+Math.floor((lvl-1)/2),3,9);
    if(rep>=25)cap++;if(rep>=60)cap++;
    // Elite contracts (risk 10-12) open with operator level only: 15, 18 and 21.
    return Math.max(clamp(cap,3,9),cap>=9?this.eliteRiskCap():0)
  }
  // Until the kit is actually deployed at launch, the fitted (base) internals apply,
  // so slot-adding internals such as the Nomad Pod are counted when the loadout is normalised.
  // v670: the simulator has no deployed kit but must still ignore hub-fitted internals.
  fittedInternalIds(){return this.currentMission&&(this.state.deployedKit||this.currentMission.training)?this.activeInternalLoadout:this.state.internalLoadout}
  hasInternal(id){return (this.fittedInternalIds()||[]).includes(id)}
  maxShield(){return this.activeFrame().shields+this.internalSum('shieldBonus')+(this.hasSkill('hardenedField')?2:0)}
  shieldRegeneration(){
    // The consumables lesson deliberately demonstrates shield loss and recovery, so
    // automatic repair is disabled for that simulator stage. Earlier training keeps
    // the forgiving fast recharge used for movement/aim practice.
    if(this.currentMission?.training&&(this.currentStage?.()?.tutorialConsumables||this.currentStage?.()?.tutorialAbandon))return null;
    if(this.currentMission?.training)return {delay:.28,interval:.42};
    let interval=8;
    interval*=Number(this.activeFrame().regenMult)||1;
    interval*=this.internalProduct('regenMult');
    return {delay:this.hasSkill('quickRegen')?2:4,interval:Math.max(1.2,interval)*(globalThis.AgentXDifficulty?.regenMult()||1)}   // v3082: slower on the hardest levels
  }
  enemyHitIntentMultiplier(){return Number(this.activeFrame().enemyHitMult)||1}
  weaponAimMultiplier(){return (Number(this.activeFrame().aimMult)||1)*this.internalProduct('aimMult')*(Number(this.weaponItem().aimMult)||1)*(this.hasSkill('deadeye')?1.15:1)}
  laserIntervalMultiplier(){return (Number(this.activeFrame().fireIntervalMult)||1)*(Number(this.weaponItem().intervalMult)||1)}
  laserBurstSize(){
    const w=this.weaponItem(),bonus=(Number(this.activeFrame().burstBonus)||0)+this.internalSum('burstBonus');
    // Slow heavy weapons keep a short fixed burst; any burst bonus adds a single shot.
    if(w.burstFixed)return w.burstFixed+(bonus>0?1:0);
    return 4+(Number(w.burstBonus)||0)+bonus
  }
  activeSlotCount(){
    return clamp((this.activeFrame().consumables||1)+this.internalSum('consumableSlotBonus'),1,4)
  }
  internalSlotCount(){return clamp(this.activeFrame().internals||1,1,4)}
  blankFrameProfile(){return {consumables:[null,null,null,null],internals:[null,null,null,null],weapon:null}}
  normaliseFrameProfile(profile){
    const p=profile&&typeof profile==='object'?profile:{};
    const consumables=Array.isArray(p.consumables)?p.consumables.slice(0,4):[null,null,null,null];
    const internals=Array.isArray(p.internals)?p.internals.slice(0,4):[null,null,null,null];
    while(consumables.length<4)consumables.push(null);while(internals.length<4)internals.push(null);
    return {consumables,internals,weapon:typeof p.weapon==='string'?p.weapon:null}
  }
  rememberCurrentFrameLoadout(){
    if(!this.state.frameLoadouts||typeof this.state.frameLoadouts!=='object')this.state.frameLoadouts={};
    this.state.frameLoadouts[this.state.drone]={consumables:this.state.loadout.slice(0,4),internals:this.state.internalLoadout.slice(0,4),weapon:this.state.weaponLoadout||null};
  }
  // Faction rewards are registered to Agent X: a destroyed drone's unique hardware
  // returns to stores at no cost, so only market hardware goes to an insurance claim.
  keepUniqueHardware(ids){
    const kept=[];const rest=(ids||[]).filter(id=>{if(!this.items[id]?.unique)return true;this.addStock(id,1);kept.push(this.items[id].name);return false});
    // v570: the insurance screen names what came back, so a lost frame does not read as lost rewards.
    this.pendingRecoveredUniques=[...new Set([...(this.pendingRecoveredUniques||[]),...kept])];return rest
  }
  addStock(id,n=1){if(id&&n>0&&this.items[id]&&!this.items[id].free)this.state.inventory[id]=(this.state.inventory[id]||0)+n}
  takeStock(id,n){const have=this.state.inventory[id]||0,take=Math.max(0,Math.min(have,n));this.state.inventory[id]=have-take;return take}
  unloadBaseLoadoutToInventory(){
    for(let i=0;i<4;i++){this.addStock(this.state.loadout[i],this.state.loadoutCharges[i]||0)}
    for(const id of this.state.internalLoadout)this.addStock(id,1);
    this.addStock(this.state.weaponLoadout,1);
    this.state.loadout=[null,null,null,null];this.state.loadoutCharges=[0,0,0,0];this.state.internalLoadout=[null,null,null,null];this.state.weaponLoadout=null;
  }
  restoreFrameLoadout(frameId=this.state.drone,buy=false){
    if(this.equipmentLocked()||frameId!==this.state.drone)return false;
    this.normalizeLoadout();
    const profile=this.normaliseFrameProfile(this.state.frameLoadouts?.[frameId]);
    // Internals first: one of them (Nomad Pod) can add a consumable slot.
    const internalCap=this.internalSlotCount();
    for(let i=0;i<internalCap;i++){
      if(this.state.internalLoadout[i])continue;
      const id=profile.internals[i],item=id?this.items[id]:null;
      if(!item||item.slot!=='internal'||(this.state.inventory[id]||0)<1)continue;
      this.state.inventory[id]--;this.state.internalLoadout[i]=id;
    }
    const cap=this.activeSlotCount();
    // Consumable slots remember WHAT they carry even when empty, so auto-restock knows
    // what to buy; charges come from stock up to the pack size.
    for(let i=0;i<cap;i++){
      if(this.state.loadout[i])continue;
      const id=profile.consumables[i],item=id?this.items[id]:null;
      if(!item||item.slot!=='consumable')continue;
      this.state.loadout[i]=id;this.state.loadoutCharges[i]=this.takeStock(id,this.packSize(item));
    }
    if(!this.state.weaponLoadout&&profile.weapon&&this.items[profile.weapon]?.slot==='weapon'&&!this.items[profile.weapon].free&&(this.state.inventory[profile.weapon]||0)>0){
      this.state.inventory[profile.weapon]--;this.state.weaponLoadout=profile.weapon
    }
    // Back at base after a run: packs are refilled (stock first, then market when
    // auto-restock is on and funds allow) so the bay shows what will launch.
    const r=this.topUpLoadout(buy);if(buy)this.returnRestock=r;
    return true
  }
  normalizeLoadout(){
    const cap=this.activeSlotCount(),internalCap=this.internalSlotCount();
    this.state.inventory={...this.emptyInventory(),...(this.state.inventory||{})};
    this.state.loadout=Array.isArray(this.state.loadout)?this.state.loadout.slice(0,4):[null,null,null,null];
    while(this.state.loadout.length<4)this.state.loadout.push(null);
    this.state.loadoutCharges=Array.isArray(this.state.loadoutCharges)?this.state.loadoutCharges.slice(0,4).map(n=>Math.max(0,Math.round(Number(n)||0))):[0,0,0,0];
    while(this.state.loadoutCharges.length<4)this.state.loadoutCharges.push(0);
    this.state.internalLoadout=Array.isArray(this.state.internalLoadout)?this.state.internalLoadout.slice(0,4):[null,null,null,null];
    while(this.state.internalLoadout.length<4)this.state.internalLoadout.push(null);
    for(let i=0;i<4;i++){
      const id=this.state.loadout[i],item=id?this.items[id]:null;
      if(id&&(!item||item.slot!=='consumable'||i>=cap)){this.addStock(item?id:null,this.state.loadoutCharges[i]);this.state.loadout[i]=null;this.state.loadoutCharges[i]=0;continue}
      if(!id){this.state.loadoutCharges[i]=0;continue}
      const pack=this.packSize(item);
      if(this.state.loadoutCharges[i]>pack){this.addStock(id,this.state.loadoutCharges[i]-pack);this.state.loadoutCharges[i]=pack}
    }
    for(let i=0;i<4;i++){
      const id=this.state.internalLoadout[i],item=id?this.items[id]:null;
      if(id&&(!item||item.slot!=='internal'||i>=internalCap)){this.addStock(item?id:null,1);this.state.internalLoadout[i]=null}
    }
    const w=this.state.weaponLoadout,wi=w?this.items[w]:null;
    if(w&&(!wi||wi.slot!=='weapon'||wi.free)){if(wi&&!wi.free)this.addStock(w,1);this.state.weaponLoadout=null}
  }
  equipmentLocked(){return !!this.currentMission}
  // Market purchase. `units` are charges for consumables, single pieces otherwise.
  buyItem(id,units=1){
    const item=this.items[id],access=this.productAccess(item);if(!item||item.free||!access.ok)return false;
    units=Math.max(1,Math.round(units));
    const first=this.marketPrice(item),rest=Number(item.price)||0,total=first+rest*(units-1);
    if(this.state.money<total){
      // Buy as many as the balance allows rather than refusing outright.
      if(this.state.money<first)return false;
      units=1+Math.floor((this.state.money-first)/Math.max(1,rest));return this.buyItem(id,units)
    }
    this.state.money-=total;this.consumeMarketDiscount(id);this.addStock(id,units);
    if(item.slot==='consumable')this.topUpLoadout(false);
    this.save();this.renderHeader();this.renderShop();this.renderWorkshop();this.renderProgressionSandbox();this.renderMail();return true
  }
  // v2810 (Dave: a way to sell old gear from the stores, but never your last weapon). Only
  // spare stock in the stores can be sold, one unit at a time, at 10% of the market price:
  // it is for clearing space, not a way to make money.
  // Fitted gear is not in the stores, the Mk I pulse laser is free and always fitted when
  // nothing else is, and faction-registered hardware is never sold, so the drone can never
  // be left without a weapon.
  sellPrice(item){return item&&!item.free&&!item.unique?Math.max(10,Math.floor((Number(item.price)||0)*.1/10)*10):0}
  sellRefusal(id){
    const item=this.items[id];if(!item)return 'That item is not in your stores.';
    if(this.equipmentLocked())return 'Your drone is deployed. Selling is locked until it returns.';
    if(item.free)return `The ${item.name} is standard issue and cannot be sold.`;
    if(item.unique)return `${item.name} is faction-registered hardware. It is never sold.`;
    if(!(this.state.inventory[id]>0))return `No spare ${item.name} in stores. Fitted gear cannot be sold.`;
    return null
  }
  sellItem(id){
    const no=this.sellRefusal(id);if(no){this.hubNotice(no);return false}
    const item=this.items[id],price=this.sellPrice(item);
    this.state.inventory[id]--;this.state.money+=price;
    this.save();this.renderHeader();this.renderShop();this.renderWorkshop();this.renderProgressionSandbox();
    this.hubNotice(`Sold one ${item.name} for CR ${price.toLocaleString()}.`,'info');return true
  }
  buyFrame(id){
    const frame=this.frames[id],access=this.productAccess(frame);if(!frame||id==='AX-1'||!access.ok||this.state.ownedFrames.includes(id)||this.state.money<frame.price)return false;
    this.state.money-=frame.price;this.state.ownedFrames.push(id);if(!this.state.frameLoadouts[id])this.state.frameLoadouts[id]=this.blankFrameProfile();this.save();this.renderHeader();this.renderShop();this.renderWorkshop();this.renderProgressionSandbox();return true
  }
  selectFrame(id){
    if(this.equipmentLocked()||!this.frames[id]||!this.state.ownedFrames.includes(id)||this.state.drone===id)return false;
    this.normalizeLoadout();this.rememberCurrentFrameLoadout();this.unloadBaseLoadoutToInventory();
    this.state.drone=id;this.restoreFrameLoadout(id);this.save();this.renderHeader();this.renderWorkshop();this.renderShop();return true
  }
  equipItem(id,slotIndex=null){
    if(this.equipmentLocked())return false;
    this.normalizeLoadout();const item=this.items[id];if(!item)return false;
    if(item.slot==='weapon'){
      if(item.free){this.addStock(this.state.weaponLoadout,1);this.state.weaponLoadout=null}
      else{if(!(this.state.inventory[id]>0))return false;this.addStock(this.state.weaponLoadout,1);this.state.inventory[id]--;this.state.weaponLoadout=id}
    }else if(item.slot==='internal'){
      if(!(this.state.inventory[id]>0))return false;
      const target=this.state.internalLoadout;let slot=slotIndex??-1;
      if(slot<0)for(let i=0;i<this.internalSlotCount();i++)if(!target[i]){slot=i;break}
      if(slot<0||slot>=this.internalSlotCount())return false;
      if(target[slot])this.addStock(target[slot],1);
      this.state.inventory[id]--;target[slot]=id;
    }else{
      if(!(this.state.inventory[id]>0))return false;
      const cap=this.activeSlotCount(),L=this.state.loadout,Cc=this.state.loadoutCharges,pack=this.packSize(item);
      let slot=slotIndex??-1;
      if(slot<0)for(let i=0;i<cap;i++)if(L[i]===id&&Cc[i]<pack){slot=i;break}
      if(slot<0)for(let i=0;i<cap;i++)if(!L[i]||Cc[i]===0){slot=i;break}
      if(slot<0||slot>=cap)return false;
      if(L[slot]!==id){this.addStock(L[slot],Cc[slot]);L[slot]=id;Cc[slot]=0}
      Cc[slot]+=this.takeStock(id,pack-Cc[slot]);
    }
    this.rememberCurrentFrameLoadout();this.save();this.renderWorkshop();this.renderShop();return true
  }
  unloadSlot(i,slotType='consumable'){
    if(this.equipmentLocked())return false;
    if(slotType==='weapon'){if(!this.state.weaponLoadout)return false;this.addStock(this.state.weaponLoadout,1);this.state.weaponLoadout=null}
    else{
      const limit=slotType==='internal'?this.internalSlotCount():this.activeSlotCount();if(i<0||i>=limit)return false;
      if(slotType==='internal'){const id=this.state.internalLoadout[i];if(!id)return false;this.addStock(id,1);this.state.internalLoadout[i]=null}
      else{const id=this.state.loadout[i];if(!id)return false;this.addStock(id,this.state.loadoutCharges[i]);this.state.loadout[i]=null;this.state.loadoutCharges[i]=0}
    }
    this.rememberCurrentFrameLoadout();this.save();this.renderWorkshop();this.renderShop();return true
  }
  // Fill every assigned consumable slot to its pack size: stock first, then (when
  // `buy` and auto-restock is on) the shortfall from the market at restock price.
  restockPlan(){
    const cap=this.activeSlotCount(),plan=[];let cost=0;const stock={...this.state.inventory};
    for(let i=0;i<cap;i++){
      const id=this.state.loadout[i],item=id?this.items[id]:null;if(!item)continue;
      const need=Math.max(0,this.packSize(item)-(this.state.loadoutCharges[i]||0));if(!need)continue;
      const fromStock=Math.min(need,stock[id]||0);stock[id]=(stock[id]||0)-fromStock;
      const short=need-fromStock,access=this.productAccess(item),unit=Math.round((Number(item.price)||0)*this.restockDiscount());
      const buy=access.ok?short:0;cost+=buy*unit;plan.push({slot:i,id,fromStock,buy,unit,blocked:short-buy});
    }
    return {plan,cost}
  }
  topUpLoadout(buy=false){
    const {plan}=this.restockPlan();let spent=0,missing=0;
    for(const p of plan){
      this.state.loadoutCharges[p.slot]+=this.takeStock(p.id,p.fromStock);
      if(buy&&this.state.autoRestock&&p.buy>0){
        const afford=Math.min(p.buy,Math.floor((this.state.money-spent)/Math.max(1,p.unit)));
        if(afford>0){spent+=afford*p.unit;this.state.loadoutCharges[p.slot]+=afford}
        missing+=p.buy-Math.max(0,afford)
      }
    }
    if(spent>0)this.state.money-=spent;
    return {spent,missing}
  }
  // Put back any slot that lost its item (a failed run, a skipped debrief, a frame
  // swap) from the frame's remembered profile, falling back to the last kit that
  // actually launched, so auto-restock always knows what to buy.
  refillSlotIdsFromProfile(){
    const cap=this.activeSlotCount(),internalCap=this.internalSlotCount();
    const own=this.normaliseFrameProfile(this.state.frameLoadouts?.[this.state.drone]);
    const lastRaw=this.state.lastLaunchLoadout,useLast=lastRaw&&lastRaw.frame!==this.state.drone&&!own.consumables.some(Boolean);
    const last=this.normaliseFrameProfile(useLast?lastRaw:null);
    for(let i=0;i<cap;i++){
      if(this.state.loadout[i])continue;
      const id=own.consumables[i]||last.consumables[i],item=id?this.items[id]:null;
      if(!item||item.slot!=='consumable'||this.state.loadout.includes(id))continue;
      this.state.loadout[i]=id;this.state.loadoutCharges[i]=this.takeStock(id,this.packSize(item));
    }
    for(let i=0;i<internalCap;i++){
      if(this.state.internalLoadout[i])continue;
      const id=own.internals[i],item=id?this.items[id]:null;
      if(!item||item.slot!=='internal'||(this.state.inventory[id]||0)<1)continue;
      this.state.inventory[id]--;this.state.internalLoadout[i]=id;
    }
    const w=own.weapon;
    if(!this.state.weaponLoadout&&w&&this.items[w]?.slot==='weapon'&&!this.items[w].free&&(this.state.inventory[w]||0)>0){this.state.inventory[w]--;this.state.weaponLoadout=w}
  }
  deployLoadout(){
    this.normalizeLoadout();
    this.refillSlotIdsFromProfile();
    const restock=this.topUpLoadout(true);this.lastRestock=restock;
    this.rememberCurrentFrameLoadout();this.state.lastLaunchLoadout={...this.state.frameLoadouts[this.state.drone],frame:this.state.drone};
    this.activeLoadout=this.state.loadout.slice(0,4);this.activeCharges=this.state.loadoutCharges.slice(0,4);
    this.activeInternalLoadout=this.state.internalLoadout.slice(0,4);this.activeWeapon=this.state.weaponLoadout||'laser1';
    this.state.deployedKit={frame:this.state.drone,loadout:this.activeLoadout.slice(),charges:this.activeCharges.slice(),internals:this.activeInternalLoadout.slice(),weapon:this.activeWeapon,dead:false};
    this.state.loadout=[null,null,null,null];this.state.loadoutCharges=[0,0,0,0];this.state.internalLoadout=[null,null,null,null];this.state.weaponLoadout=null;
    this.resetCombatEffects();this.save()
  }
  recoverUnusedLoadout(recover=true){
    if(recover){
      for(let i=0;i<4;i++)this.addStock(this.activeLoadout[i],this.slotCharges(i));
      for(const id of this.activeInternalLoadout)this.addStock(id,1);
      if(this.activeWeapon&&this.activeWeapon!=='laser1')this.addStock(this.activeWeapon,1);
    }
    this.clearActiveLoadout()
  }
  // v307: the deployed kit lives in memory during a run, so it is mirrored into
  // the save. A reload mid-mission returns it to stores (as an abandon); a reload
  // after the drone was destroyed reopens the insurance claims instead.
  syncDeployedKit(){const k=this.state.deployedKit;if(!k||!this.currentMission)return;k.charges=this.activeCharges.slice();k.loadout=this.activeLoadout.slice()}
  markDeployedKitLost(){const k=this.state.deployedKit;if(!k)return;this.syncDeployedKit();k.dead=true;this.save()}
  recoverOrphanedKit(){
    const k=this.state.deployedKit;if(!k||typeof k!=='object'){delete this.state.deployedKit;return false}
    delete this.state.deployedKit;
    const internals=(k.internals||[]).filter(id=>this.items[id]),weapon=k.weapon&&k.weapon!=='laser1'&&this.items[k.weapon]?k.weapon:null;
    if(k.dead){
      const frameId=this.frames[k.frame]?k.frame:'AX-1',lost=(k.loadout||[]).filter((id,i)=>id&&(k.charges?.[i]||0)>0);
      this.noteRecoveredFrame(frameId);if(!this.frameAlwaysKept(frameId)){this.state.ownedFrames=this.state.ownedFrames.filter(id=>id!==frameId);if(!this.state.ownedFrames.includes('AX-1'))this.state.ownedFrames.unshift('AX-1');if(this.state.drone===frameId)this.state.drone='AX-1'}
      this.state.pendingInsurance={title:'Contract interrupted',reason:'Drone destroyed',destroyedFrameId:frameId,frameExcess:this.frameReplacementExcess(frameId),lostConsumables:lost,insuredItems:this.keepUniqueHardware([...internals,...(weapon?[weapon]:[])]),returnPanel:'missions',resolved:{}};
    }else{
      (k.loadout||[]).forEach((id,i)=>{if(id&&this.items[id])this.addStock(id,Math.max(0,k.charges?.[i]|0))});
      internals.forEach(id=>this.addStock(id,1));if(weapon)this.addStock(weapon,1);
    }
    this.normalizeLoadout();return true
  }
  boardRefreshFee(){return this.state.freeBoardRefresh===false?150*this.levelForXP():0}
  clearActiveLoadout(){if(this.state){if(this.state.deployedKit)delete this.state.deployedKit;this.state.freeBoardRefresh=true}this.activeLoadout=[null,null,null,null];this.activeCharges=[0,0,0,0];this.activeInternalLoadout=[null,null,null,null];this.activeWeapon='laser1'}
  slotCharges(i){const id=this.activeLoadout[i];if(!id)return 0;const c=this.activeCharges?.[i];return Number.isFinite(c)?Math.max(0,c):1}
  updateGearHud(){
    if(!gearHudEl)return;
    // Training hides consumables until the dedicated consumables lesson. That stage
    // deliberately exposes slot 1 so the player learns the numbered-slot control.
    const tutorialConsumables=!!(this.currentMission?.training&&this.currentStage?.()?.tutorialConsumables);
    const active=!!this.currentMission&&!this.open&&mode!=='simulatorCut'&&mode!=='dead'&&(!this.currentMission.training||tutorialConsumables);
    gearHudEl.classList.toggle('show',active);gearHudEl.innerHTML='';if(!active)return;
    const cap=this.activeSlotCount();
    for(let i=0;i<cap;i++){
      const id=this.activeLoadout[i],item=id?this.items[id]:null,n=this.slotCharges(i),ready=!!item&&n>0,el=document.createElement('div');
      el.className='gearHudSlot'+(ready?' ready':' empty used');
      el.setAttribute('aria-label',`Consumable ${i+1}: ${item?`${item.name}, ${n} left`:'empty'}`);
      const key=tutorialConsumables?String(i+1):(i===0?'MMB':String(i+1));
      el.innerHTML=`<span class="gearHudKey">${key}</span><span class="gearHudIcon">${item?this.itemIcon(item.id):this.itemIcon(null)}</span><span class="gearHudLabel">${item?`${item.hud}${n>1||!ready?` ×${n}`:''}`:'EMPTY'}</span>`;
      gearHudEl.appendChild(el)
    }
  }
  currentMissileTarget(){
    if(mode==='play'&&phase==='surface'&&groundAssault?.active)return groundAssault.missileTarget();
    if(mode!=='play'||phase!=='space')return null;
    if(globalThis.AgentXGhosts?.jammed())return null;   // v1570: a ghost jammer in range blocks every missile
    const id=spaceLockId||spacePursuitId;
    return id?fighters.find(f=>f.id===id&&!f.dead&&!f.dying)||null:null
  }
  hostilesInView(max=99){
    if(typeof fighters==='undefined')return [];
    if(mode==='play'&&phase==='surface'&&groundAssault?.active)return groundAssault.inView(max);
    return fighters.filter(f=>!f.dead&&!f.dying&&f.t>=0).map(f=>({f,q:camPoint([f.x,f.y,f.z])})).filter(o=>{if(o.q[2]<=1)return false;const p=projectCam(o.q);return p&&p.x>-40&&p.x<W+40&&p.y>-40&&p.y<viewH+40}).sort((a,b)=>a.q[2]-b.q[2]).slice(0,max).map(o=>o.f)
  }
  useActiveSlot(i){
    if(!this.currentMission||this.open||i<0||i>=this.activeSlotCount())return false;
    const id=this.activeLoadout[i],item=id?this.items[id]:null;if(!item||this.slotCharges(i)<1)return false;
    const spend=(msg,hold=.6)=>{this.activeCharges[i]=this.slotCharges(i)-1;this.syncDeployedKit();this.save();this.updateGearHud();if(msg)callout(msg,hold);return true};
    const fx=this.fx;
    if(item.effect==='shieldBoost'){
      if(shield>=this.maxShield()){callout('SHIELDS FULL',.45);return false}
      const before=shield;shield=Math.min(this.maxShield(),shield+(item.restore||2));shieldRegenDelay=shieldRegenTick=0;hud();
      return spend(`SHIELD BOOST +${shield-before}`)
    }
    if(item.effect==='homingMissile'){
      const target=this.currentMissileTarget();if(!target){callout(globalThis.AgentXGhosts?.jammed()?'LOCK JAMMED · DESTROY THE JAMMER':'NO MISSILE TARGET',.8);return false}
      if(!launchHomingMissile(target,(item.missileDamage||6)*(this.hasSkill('heavyWarheads')?1.4:1),item.missileSpeed||72)){callout('MISSILE NOT AVAILABLE',.45);return false}
      return spend(`${item.name.toUpperCase()} AWAY`,.55)
    }
    if(item.effect==='cluster'){
      if(globalThis.AgentXGhosts?.jammed()){callout('LOCK JAMMED · DESTROY THE JAMMER',.8);return false}
      const targets=this.hostilesInView(4).filter(f=>!f.ghost||AgentXGhosts.solid(f));if(!targets.length){callout('NO TARGETS IN VIEW',.45);return false}
      for(let k=0;k<4;k++)launchHomingMissile(targets[k%targets.length],(item.missileDamage||6)*(this.hasSkill('heavyWarheads')?1.4:1),item.missileSpeed||80);
      return spend(`CLUSTER AWAY · ${targets.length} TARGET${targets.length>1?'S':''}`,.55)
    }
    if(item.effect==='nanite'){
      if(fx.naniteLeft>0){callout('NANITES ALREADY WORKING',.45);return false}
      if(shield>=this.maxShield()){callout('SHIELDS FULL',.45);return false}
      fx.naniteLeft=item.total||3;fx.naniteT=.35;return spend('NANITE REPAIR ACTIVE')
    }
    if(item.effect==='overcharge'){fx.overchargeT=Math.max(fx.overchargeT,item.duration||6);return spend('LASERS OVERCHARGED')}
    if(item.effect==='flare'){fx.flareT=Math.max(fx.flareT,item.duration||4);for(const b of bolts)b.flared=false;flash=Math.max(flash,.05);return spend('DECOY FLARE')}
    if(item.effect==='emp'){
      const hit=this.hostilesInView();for(const f of hit)f.stunT=Math.max(f.stunT||0,item.duration||3);
      let cleared=0;for(const b of bolts)if(!b.dead){b.dead=true;cleared++;const p=boltScreenPoint?.(b);if(p)spark(p.x,p.y,C.c,8)}
      flash=Math.max(flash,.14);shake=Math.max(shake,2.5);SoundFX.projectileDestroyed?.();
      return spend(`EMP · ${hit.length} STALLED${cleared?` · ${cleared} PROJECTILES CLEARED`:''}`)
    }
    return false
  }
  useSecondaryFire(){
    for(let i=0;i<this.activeSlotCount();i++)if(this.activeLoadout[i]&&this.slotCharges(i)>0)return this.useActiveSlot(i);
    callout('SECONDARY EMPTY',.35);return false
  }
  insuranceExcessRate(){
    if(this.hasSkill('insurance2'))return .10;
    if(this.hasSkill('insurance'))return .20;
    return .30
  }
  trainingInsuranceDiscount(){return this.state.trainingInsuranceBenefit?.01:0}
  insuredLiability(base){
    const excess=Math.max(0,Number(base)||0)*this.insuranceExcessRate();
    return Math.round(excess*(1-this.trainingInsuranceDiscount()))
  }
  frameReplacementExcess(frameId=this.state.drone){const f=this.frames[frameId]||this.frames['AX-1'];return this.frameAlwaysKept(f.id)?0:this.insuredLiability(f.price)}
  // v2820: the AX-1 and faction-registered reward frames are never lost with the drone.
  frameAlwaysKept(id){return id==='AX-1'||!!this.frames[id]?.unique}
  noteRecoveredFrame(id){if(id!=='AX-1'&&this.frames[id]?.unique)(this.pendingRecoveredUniques=this.pendingRecoveredUniques||[]).push(this.frames[id].name)}
  contractPayMultiplier(risk=1){
    let m=1;
    if(this.hasSkill('negotiator'))m+=.10;
    if(this.hasSkill('negotiator2'))m+=.10;
    // v450 economy: high-risk work carries a risk premium (risk 9 +48%, elite 12 +84%)
    // so late gear is reachable, and Veteran rank adds 2% per level above 20.
    m+=Math.max(0,(Number(risk)||1)-5)*.12;
    m+=this.veteranBonus();
    return m
  }
  veteranBonus(){return Math.min(.3,Math.max(0,this.levelForXP()-20)*.02)}
  eliteRiskCap(){const l=this.levelForXP();return 9+(l>=15?1:0)+(l>=18?1:0)+(l>=21?1:0)}
  positiveRepMultiplier(){return this.hasSkill('connections')?1.25:1}
  contractSlotCount(){return this.hasSkill('connections')?7:6}

  contractRiskForSlot(slot){
    const lvl=this.levelForXP(),centre=1+Math.floor((lvl-1)*.55);
    const offsets=[-2,-1,0,0,1,2,1];
    return clamp(centre+(offsets[slot%offsets.length]||0),1,this.maxContractRisk())
  }
  pickFaction(allowed=null,templateWeights=null){
    const ids=Array.isArray(allowed)&&allowed.length?allowed.filter(id=>this.factions[id]):Object.keys(this.factions).filter(id=>id!=='quickbite');
    if(!ids.length)return'trade';
    // Most templates keep the original reputation-weighted faction draw. A template
    // may additionally express that its premise is naturally more common for some
    // clients; multiply that authored weight by the existing reputation weight rather
    // than replacing reputation as a campaign influence.
    if(templateWeights&&typeof templateWeights==='object'){
      const weighted=ids.map(id=>{
        const rep=this.factions[id].rep||0,repWeight=rep>=60?5:(rep>=25?4:(rep>=-20?3:(rep>=-55?2:1)));
        return{id,weight:repWeight*Math.max(0,Number(templateWeights[id]??1)||0)}
      }).filter(x=>x.weight>0);
      if(weighted.length){
        const total=weighted.reduce((n,x)=>n+x.weight,0),roll=Math.random()*total;let acc=0;
        for(const x of weighted){acc+=x.weight;if(roll<=acc)return x.id}
        return weighted[weighted.length-1].id
      }
    }
    const weighted=[];
    for(const id of ids){
      const rep=this.factions[id].rep||0;
      const weight=rep>=60?5:(rep>=25?4:(rep>=-20?3:(rep>=-55?2:1)));
      for(let i=0;i<weight;i++)weighted.push(id)
    }
    return weighted[(Math.random()*weighted.length)|0]||ids[0]||'trade'
  }
  missionTemplate(id){return globalThis.AgentXMissionData?.templates?.[id]||null}
  templateChoice(values,fallback=''){
    const a=Array.isArray(values)?values:[];return a.length?a[(Math.random()*a.length)|0]:fallback
  }
  formatTemplateText(text,vars={}){
    // v770: a variable that opens a sentence ("{cargo} did not arrive") is capitalised.
    return String(text??'').replace(/\{([A-Za-z0-9_]+)\}/g,(all,key)=>Object.prototype.hasOwnProperty.call(vars,key)?String(vars[key]):all)
      .replace(/(^|[.!?]\s+)([a-z])/g,(m,lead,ch)=>lead+ch.toUpperCase())
  }
  templateRisk(template){
    const cfg=template?.risk||{},level=this.levelForXP(),minLevel=Math.max(1,Number(template?.minLevel)||1),step=Math.max(1,Math.round(Number(cfg.levelsPerStep)||2));
    const floorRisk=Math.max(1,Math.round(Number(cfg.min)||1));
    let risk=(Number(cfg.base)||1)+Math.floor(Math.max(0,level-minLevel)/step);
    const jitter=Math.max(0,Math.round(Number(cfg.jitter)||0));
    if(jitter)risk+=((Math.random()*(jitter*2+1))|0)-jitter;
    // Elite work is a share of a high-level board, not the whole board: roughly a
    // third of contracts that would exceed risk 9 stay elite, the rest top out at 8-9.
    if(risk>9&&Math.random()>=.35)risk=9-((Math.random()*2)|0);
    // Templates that scale all the way (max 9) continue into elite risk at high level.
    const tmax=Math.max(1,Number(cfg.max)||9),cap=Math.max(floorRisk,Math.min(tmax>=9?99:tmax,this.maxContractRisk()));
    return clamp(Math.round(risk),floorRisk,cap)
  }
  resolveTemplateValue(value,vars={}){
    if(typeof value==='string'&&value.charAt(0)==='$')return vars[value.slice(1)]??value;
    if(Array.isArray(value))return value.map(v=>this.resolveTemplateValue(v,vars));
    if(value&&typeof value==='object'){
      // Resolve a data-authored random choice once when the contract is generated.
      // This is useful for true mission requirements such as planet-vs-moon landing,
      // where the runtime must receive one stable answer rather than reroll per frame.
      if(Array.isArray(value.choices)&&value.choices.length){
        const choices=value.choices,weights=Array.isArray(value.weights)?value.weights:[];
        const weighted=choices.map((choice,i)=>({choice,weight:Math.max(0,Number(weights[i]??1)||0)})).filter(x=>x.weight>0);
        if(weighted.length){
          const total=weighted.reduce((n,x)=>n+x.weight,0),roll=Math.random()*total;let acc=0;
          for(const x of weighted){acc+=x.weight;if(roll<=acc)return this.resolveTemplateValue(x.choice,vars)}
          return this.resolveTemplateValue(weighted[weighted.length-1].choice,vars)
        }
        return this.resolveTemplateValue(choices[0],vars)
      }
      if(Object.prototype.hasOwnProperty.call(value,'base')&&(Object.prototype.hasOwnProperty.call(value,'perRisk')||Object.prototype.hasOwnProperty.call(value,'random'))){
        const base=Number(value.base)||0,perRisk=Number(value.perRisk)||0,random=Math.max(0,Number(value.random)||0);
        let result=base+perRisk*(Number(vars.risk)||0)+Math.random()*random;
        if(value.round)result=Math.round(result);
        if(Number.isFinite(Number(value.min)))result=Math.max(Number(value.min),result);
        if(Number.isFinite(Number(value.max)))result=Math.min(Number(value.max),result);
        return result
      }
      return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,this.resolveTemplateValue(v,vars)]))
    }
    return value
  }
  templateEncounterChoice(template,faction){
    const table=template?.encounterTable,weights=table?.weightsByFaction?.[faction]||table?.weights||{},entries=table?.entries||{};
    const choices=[];
    for(const [id,rawWeight] of Object.entries(weights)){
      const weight=Math.max(0,Number(rawWeight)||0);
      if(!weight)continue;
      const entry=id==='none'?{id:'none'}:entries[id];
      if(!entry)continue;
      choices.push({id,weight,entry})
    }
    if(!choices.length)return null;
    const total=choices.reduce((n,x)=>n+x.weight,0),roll=Math.random()*total;
    let acc=0;
    for(const choice of choices){acc+=choice.weight;if(roll<=acc)return{id:choice.id,...choice.entry}}
    const last=choices[choices.length-1];return{id:last.id,...last.entry}
  }
  makeTemplateContract(template,slot=0,options={}){
    if(!template)return null;
    if(typeof template.forSetting==='function')template=template.forSetting(this.pickTemplateSetting(template,options?.setting));   // v3016
    const allowed=Array.isArray(template.allowedFactions)?template.allowedFactions.filter(id=>this.factions[id]):[];
    const requestedFaction=String(options?.faction||'');
    const faction=(requestedFaction&&this.factions[requestedFaction]&&(!allowed.length||allowed.includes(requestedFaction))&&template.presentation?.[requestedFaction])
      ?requestedFaction
      :this.pickFaction(template.allowedFactions,template.factionWeights);
    const risk=this.templateRisk(template),pack=template.presentation?.[faction]||{},defaults=template.defaults||{},encounter=this.templateEncounterChoice(template,faction),brief=this.templateChoice(pack.briefs,null);
    // v3005 (Dave: OSD still took me to Free Traders for cargo delivery). OSD work that ends
    // at a depot handoff ends at the OSD picket station instead.
    // v3005 (Dave: randomly sent to either for OSD space work): the picket station or the
    // battlecruiser Resolute, an even chance.
    // v3042: QuickBite work that ends at a depot ends at QuickBite's own dispatch hub.
    // v3061: a handoff that names its own facility (the Customs Run's fence ship) keeps it.
    const depotJob=(template.sections||[]).some(s=>s?.type==='free_traders_depot_terminal'&&!s.params?.facility);
    // v3043: Helix work goes to the Helix orbital biolab's specimen intake, Jackal work to a
    // dead drop on a derelict freighter. Only Free Traders work still ends at the freight depot.
    const osdPicket=faction==='security'&&depotJob,qbHub=faction==='quickbite'&&depotJob,helixLab=faction==='helix'&&depotJob,jackalDrop=faction==='jackals'&&depotJob;
    const osdFacility=osdPicket?(Math.random()<.5?'osdCruiser':'osd'):(qbHub?'quickbite':(jackalDrop?'jackals':null));
    const destination=helixLab?'the Helix orbital biolab':jackalDrop?'a quiet locker on a derelict freighter':qbHub?'the QuickBite dispatch hub':osdPicket?(osdFacility==='osdCruiser'?'the OSD battlecruiser Resolute':'the OSD picket fort'):String(brief?.destination||this.templateChoice(pack.destinations,defaults.destination||'Contract Destination')||defaults.destination||'Contract Destination'),cargo=this.templateChoice(pack.cargo,defaults.cargo||'sealed cargo'),targetGroup=String(brief?.target||defaults.target||'hostile group'),motive=String(brief?.motive||''),situation=String(brief?.situation||''),targetProfile=String(brief?.profile||'standard'),title=this.templateChoice(brief?.titles||pack.titles,template.id||'Contract');
    const textVars={...defaults,cargo,destination,target:targetGroup,motive,situation,profile:targetProfile,faction:this.factions[faction]?.name||faction,risk};
    const description=this.formatTemplateText(this.templateChoice(brief?.descriptions||pack.descriptions,'Complete the assigned contract.'),textVars);
    const sectionVars={...defaults,risk,cargo,destination,target:targetGroup,motive,situation,profile:targetProfile,faction};
    const planetaryRequirements=this.resolveTemplateValue(template.planetaryRequirements||{},sectionVars);
    const modules=(template.sections||[]).filter(section=>{
      const only=Array.isArray(section?.onlyFactions)?section.onlyFactions:null,exclude=Array.isArray(section?.excludeFactions)?section.excludeFactions:null;
      return (!only||only.includes(faction))&&(!exclude||!exclude.includes(faction))
    }).flatMap(section=>{
      if(section.type==='template_encounter'){
        if(!encounter)return[];
        const selected=encounter.id==='none'?(section.none||null):encounter;
        if(!selected)return[];
        const params=this.resolveTemplateValue(selected.params||{},sectionVars);
        const module={type:selected.type||'fighters',label:section.label||selected.label||'Approach Encounter',difficulty:risk,...params};
        if(encounter.id!=='none')module.encounterId=encounter.id;
        if(selected.profile)module.profile=selected.profile;
        if(pack.cargoStyle)module.cargoStyle=pack.cargoStyle;
        return[module]
      }
      const params=this.resolveTemplateValue(section.params||{},sectionVars);
      const module={type:section.type,label:section.label||section.type,difficulty:risk,...params};
      if(pack.cargoStyle)module.cargoStyle=pack.cargoStyle;
      return[module]
    });
    // v3003 (Dave: you pick up cargo, you should end at a cargo hatch, and data pickups in
    // the city for secure handover too). What is collected decides how it travels: logs,
    // reports and records are downloaded at the city pickup and uploaded at the depot
    // terminal. Anything else (or anything said to be in a case, bag, box or crate) is a
    // physical case that goes in through the depot's cargo intake hatch.
    const cargoKind=/\b(logs?|reports?|records)\b/i.test(cargo||'')&&!/\b(case|bag|box|crate)\b/i.test(cargo||'')?'data':'cargo';
    for(const m of modules){
      if((osdPicket||qbHub||jackalDrop)&&m.type==='free_traders_depot_terminal')m.facility=osdFacility;
      if(jackalDrop&&m.type==='space_transit'&&/FREIGHT DEPOT/.test(String(m.hud||'')+String(m.message||'')))Object.assign(m,{message:'HEADING TO THE DEAD DROP',hud:'TO DEAD DROP'});
      if(helixLab&&m.type==='space_transit'&&/FREIGHT DEPOT/.test(String(m.hud||'')+String(m.message||'')))Object.assign(m,{message:'HEADING TO HELIX BIOLAB',hud:'TO HELIX BIOLAB'});
      if(qbHub&&m.type==='space_transit'&&/FREIGHT DEPOT/.test(String(m.hud||'')+String(m.message||'')))Object.assign(m,{message:'HEADING TO QUICKBITE DISPATCH',hud:'TO QUICKBITE HUB'});
      if(osdPicket&&m.type==='space_transit'&&/FREIGHT DEPOT/.test(String(m.hud||'')+String(m.message||'')))Object.assign(m,osdFacility==='osdCruiser'?{message:'HEADING TO THE RESOLUTE',hud:'TO RESOLUTE'}:{message:'HEADING TO OSD PICKET',hud:'TO OSD PICKET'});
      if(m.type==='urban_ground_pickup')m.cargoKind=cargoKind;
      if(m.type==='free_traders_depot_terminal'&&m.transferHud==='CARGO HANDOFF'){
        m.cargoKind=cargoKind;
        if(cargoKind==='data')Object.assign(m,{startMessage:'Upload the data at the depot terminal',transferMessage:`Uploading ${cargo}`,transferHud:'DATA UPLOAD',receivedHud:'DATA RECEIVED',completeVoice:'dataTransferComplete'});
      }
    }
    // v3043: Helix deliveries go in through the biolab's specimen intake (helix-biolab.js).
    if(helixLab){const i=modules.findIndex(x=>x.type==='free_traders_depot_terminal');if(i>=0)modules[i]=this.helixIntakeModule(modules[i],cargoKind)}
    const reward=template.reward||{},roundPay=Math.max(1,Math.round(Number(reward.roundPay)||50)),fighterModule=modules.find(x=>x.type==='fighters'||x.type==='customs_drones'),asteroidModule=modules.find(x=>x.type==='asteroids');
    const fighterWork=fighterModule?Math.max(0,Number(fighterModule.target)||0)*(1.45+Math.max(0,Number(fighterModule.fighterHp)||12)*.36):0;
    const asteroidWork=asteroidModule?Math.max(0,Number(asteroidModule.target)||0):0;
    const rawPay=(Number(reward.basePay)||0)+(Number(reward.payPerRisk)||0)*risk+(Number(reward.payRiskSquare)||0)*risk*risk+(Number(reward.payPerFighterWork)||0)*fighterWork+(Number(reward.payPerAsteroidWork)||0)*asteroidWork+Math.random()*Math.max(0,Number(reward.randomPay)||0);
    const pay=Math.round((rawPay*this.contractPayMultiplier(risk))/roundPay)*roundPay;
    const xp=Math.round((Number(reward.baseXp)||0)+(Number(reward.xpPerRisk)||0)*risk+(Number(reward.xpRiskSquare)||0)*risk*risk+(Number(reward.xpPerFighterWork)||0)*fighterWork+(Number(reward.xpPerAsteroidWork)||0)*asteroidWork);
    const difficulty=risk<=1?1:(risk<=3?2:(risk<=5?3:5)),serial=(this.state.boardGeneration||0)*10+slot;
    const routeEncounter=(options?.noRouteEncounter||template.devOnly||template.noRouteEncounter)?null:   /* v3061: the Customs Run keeps none, as before its fence stage */    /* v3046: DEV-only templates (the station tour) never get route encounters */ (globalThis.AgentXEncounters?.apply(this,{template,faction,risk,modules})||null);
    return{
      id:`proc_${Date.now().toString(36)}_${serial}_${((Math.random()*0xffffff)|0).toString(36)}`,
      faction,title,kind:'procedural',family:template.family||template.id,templateId:template.id,templateVersion:template.version||1,...(template.setting?{setting:template.setting}:{}),
      cargo,destination,cargoStyle:pack.cargoStyle||'',targetGroup,motive,situation,targetProfile,musicMode:template.musicMode||null,...(template.volcanic?{volcanicWorld:true}:(template.volcanic===false?{volcanicWorld:false}:{})),
      planetaryRequirements,
      risk,minLevel:template.minLevel||1,minRep:-100,pay,xp,difficulty,implemented:true,intelStyle:template.intelStyle||'hiddenGroup',scenarioVersion:11,boardSchemaVersion:this.contractBoardSchemaVersion(),
      routeEncounter,
      // Hidden route encounters and optional diversions are not listed: they are surprises.
      description,modules:this.scaleContractToughness(modules,risk),stages:modules.filter(x=>!x.routeEncounter&&(x.type!=='route_diversion'||x.main)).map(x=>x.label)
    }
  }
  contractBoardSchemaVersion(){return 3}
  // v3016: a ground job's setting (forest, swamp, canyon), by weight, among those the level allows.
  pickTemplateSetting(template,wanted){
    const w=template.settingWeights||{},min=template.settingMinLevel||{},lvl=this.levelForXP();
    if(wanted&&w[wanted]!=null)return wanted;
    const keys=Object.keys(w).filter(k=>lvl>=(Number(min[k])||1));if(!keys.length)return Object.keys(w)[0];
    let t=Math.random()*keys.reduce((n,k)=>n+(Number(w[k])||0),0);for(const k of keys){t-=Number(w[k])||0;if(t<=0)return k}return keys[keys.length-1]
  }
  settingWords(key){const S=globalThis.AgentXMissionData?.groundSettings?.[key];return S?{place:S.place,site:S.site,siteA:S.siteA}:{}}
  boardRules(){return globalThis.AgentXMissionData?.boardRules||{}}
  eligibleMissionTemplates(){
    const lvl=this.levelForXP(),templates=Object.values(globalThis.AgentXMissionData?.templates||{});
    return templates.filter(template=>{
      if(!template||template.board?.enabled===false)return false;
      const minLevel=Math.max(1,Number(template.minLevel)||1);
      if(lvl<minLevel)return false;
      if(template.maxLevel!=null&&lvl>Number(template.maxLevel))return false;
      // v760: post-story templates name a story flag that must be set first.
      if(template.requiresFlag&&!this.state.mailFlags?.[template.requiresFlag])return false;
      const allowed=Array.isArray(template.allowedFactions)?template.allowedFactions:[];
      return !allowed.length||allowed.some(id=>this.factions[id]);
    })
  }
  templateBoardCategory(template){return String(template?.board?.category||template?.family||template?.id||'other')}
  templateBoardWeight(template){
    const fallback=Math.max(0,Number(this.boardRules().defaultWeight)||1);
    return Math.max(0,Number(template?.board?.weight??fallback)||0)
  }
  templateBoardMaxPerBoard(template){
    const fallback=Math.max(1,Math.round(Number(this.boardRules().defaultMaxPerTemplate)||2));
    return Math.max(1,Math.round(Number(template?.board?.maxPerBoard)||fallback))
  }
  requiredBoardCategories(eligible=this.eligibleMissionTemplates()){
    const available=new Set(eligible.map(t=>this.templateBoardCategory(t)));
    return (Array.isArray(this.boardRules().requiredCategories)?this.boardRules().requiredCategories:[]).filter(category=>available.has(String(category))).map(String)
  }
  weightedMissionTemplate(candidates){
    const weighted=(candidates||[]).map(template=>({template,weight:this.templateBoardWeight(template)})).filter(x=>x.weight>0);
    if(!weighted.length)return null;
    const total=weighted.reduce((sum,x)=>sum+x.weight,0),roll=Math.random()*total;
    let acc=0;
    for(const x of weighted){acc+=x.weight;if(roll<=acc)return x.template}
    return weighted[weighted.length-1].template
  }
  pickMissionTemplate(existingContracts=[],options={}){
    const eligible=this.eligibleMissionTemplates();
    if(!eligible.length)return null;
    const counts=new Map(),categories=new Set();
    for(const mission of existingContracts||[]){
      const id=String(mission?.templateId||'');
      if(id)counts.set(id,(counts.get(id)||0)+1);
      const template=id?this.missionTemplate(id):null;
      if(template)categories.add(this.templateBoardCategory(template))
    }
    let candidates=eligible.filter(template=>(counts.get(template.id)||0)<this.templateBoardMaxPerBoard(template));
    if(!candidates.length)candidates=eligible.slice();

    // Do not let pure RNG produce a one-note board. When the final open slots
    // are needed to preserve one of the configured core categories, reserve
    // those slots for the missing categories. The order is shuffled afterwards,
    // so this does not create visible fixed-category positions.
    const missing=this.requiredBoardCategories(eligible).filter(category=>!categories.has(category));
    const remaining=Math.max(1,Math.round(Number(options.remainingSlots)||1));
    if(missing.length&&remaining<=missing.length){
      const required=candidates.filter(template=>missing.includes(this.templateBoardCategory(template)));
      if(required.length)candidates=required
    }

    const avoidId=String(options.avoidTemplateId||'');
    if(avoidId){
      const alternatives=candidates.filter(template=>template.id!==avoidId);
      if(alternatives.length)candidates=alternatives
    }
    return this.weightedMissionTemplate(candidates)
  }
  shuffleContractBoard(board){
    for(let i=board.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[board[i],board[j]]=[board[j],board[i]]}
    return board
  }
  boardTemplateSignature(board){
    return (Array.isArray(board)?board:[]).map(m=>String(m?.templateId||m?.family||'')).sort().join('|')
  }
  proceduralTitle(faction,family){
    const titles={
      trade:{
        asteroids:['Lane Clearance','Hazard Removal','Shipping Lane Sweep'],
        fighters:['Pirate Suppression','Escort Route Sweep','Free Trader Defence'],
        combo:['Route Sanitisation','Dangerous Passage','Priority Corridor'],
        deep_core:['Contracted Strike','Hostile Facility Removal']
      },
      security:{
        asteroids:['Orbital Debris Sweep','Navigation Hazard Clearance','Approach Lane Security'],
        fighters:['Interceptor Sweep','Outer Patrol','Hostile Contact Sweep'],
        combo:['Corridor Pacification','Security Route Clearance','Threat Suppression'],
        deep_core:['Deep Core Strike','Strategic Denial']
      },
      jackals:{
        asteroids:['Breakout Lane','Quiet Passage','Smuggler Route Clearance'],
        fighters:['Pursuit Breaker','No Questions Asked','Rival Sweep'],
        combo:['Escape Corridor','Hot Route','Clear the Way'],
        deep_core:['Black Site Raid','Hard Target'],
        jackal_party_delivery:['Party Supplies','After Hours Delivery','Penthouse Drop']
      },
      helix:{
        asteroids:['Survey Corridor Clearance','Mining Approach Sweep','Debris Suppression'],
        fighters:['Asset Defence','Perimeter Sweep','Security Clearance'],
        combo:['Prospecting Route','Industrial Corridor','Survey Route Security'],
        deep_core:['Asset Denial','Facility Strike']
      },
      quickbite:{
        food_delivery:["Miner's Lunch",'Hot Food Run','Belt Lunch Delivery']
      }
    };
    const a=titles[faction]?.[family]||['Contract'];
    return a[(Math.random()*a.length)|0]
  }
  makeProceduralContract(slot=0,forcedFamily=null,boardContext=[]){
    const template=forcedFamily?this.missionTemplate(forcedFamily):this.pickMissionTemplate(boardContext,{remainingSlots:1});
    if(template)return this.makeTemplateContract(template,slot);
    const family=forcedFamily||'fighters';
    const risk=family==='food_delivery'?1:(family==='jackal_party_delivery'?clamp(this.contractRiskForSlot(slot),2,5):this.contractRiskForSlot(slot));
    const faction=family==='food_delivery'?'quickbite':(family==='jackal_party_delivery'?'jackals':this.pickFaction());
    const asteroidTarget=clamp(7+risk*3+((Math.random()*6)|0),8,42);
    // The contract knows the real size and toughness of the hostile group, but the
    // operator is not given a game-like kill quota. Pay is the practical clue.
    const fighterTarget=clamp(4+risk+((Math.random()*3)|0),5,18);
    const fighterHp=clamp(12+Math.floor((risk-1)/3)*2,12,18);
    const modules=[];
    if(family==='food_delivery'){
      modules.push({type:'courier_food',label:'Food Delivery',difficulty:1,routeSeconds:21+Math.random()*4})
    }else if(family==='jackal_party_delivery'){
      const customsTarget=clamp(5+risk,7,10);
      const customsHp=clamp(12+Math.floor(Math.max(0,risk-2)/2)*2,12,16);
      // v215 scenario engine: the old monolithic customs/descent/city mission is
      // expressed as reusable pieces. The flow controller owns the hand-offs.
      modules.push({type:'customs_drones',label:'Customs Intercept',difficulty:risk,target:customsTarget,fighterHp:customsHp});
      modules.push({type:'planet_descent',label:'Planet Descent',difficulty:risk});
      // Reusable surface destination approach: land on open terrain, acquire a
      // world-space destination marker, and physically travel to the city before
      // the urban traffic module takes over. This is deliberately a generic piece
      // rather than bespoke party-delivery choreography.
      modules.push({type:'surface_destination_approach',label:'Plains Approach',difficulty:risk,terrain:'plains',destination:'city',routeLength:430,treeClumps:9});
      modules.push({type:'jackal_city_delivery',label:'Penthouse Delivery',difficulty:risk,cityLength:620})
    }else if(family==='asteroids'){
      modules.push({type:'asteroids',label:'Asteroid Clearance',target:asteroidTarget,difficulty:risk})
    }else if(family==='fighters'){
      modules.push({type:'fighters',label:'Interceptor Sweep',target:fighterTarget,fighterHp,difficulty:risk})
    }else if(family==='combo'){
      modules.push({type:'asteroids',label:'Marked Hazard Clearance',target:asteroidTarget,difficulty:risk,markedTargets:true});
      modules.push({type:'fighters',label:'Pirate Defence',target:fighterTarget,fighterHp,difficulty:risk})
    }else{
      // Deep-core contracts are also composed: ordinary fighter combat can now
      // be reused independently from the descent and the surface/base assault.
      modules.push({type:'fighters',label:'Orbital Defenders',target:clamp(fighterTarget+2,8,18),fighterHp,difficulty:risk});
      modules.push({type:'planet_descent',label:'Planet Descent',difficulty:risk});
      modules.push({type:'deep_core_surface',label:'Surface / Reactor Strike',difficulty:risk})
    }

    const asteroid=modules.find(x=>x.type==='asteroids');
    const fighters=modules.find(x=>x.type==='fighters');
    let description='';
    if(family==='food_delivery'){
      description='A miner at a remote belt site has ordered lunch. Get the sandwich through the rocks and into the mine while it is still recognisably food.'
    }else if(family==='jackal_party_delivery'){
      description='A Red Jackal client wants a sealed case of “party supplies” delivered directly to a city penthouse. Customs are expected to object. Fight through the customs drones, descend to the plains, navigate to the city and make the hatch delivery.'
    }else if(family==='asteroids'){
      const where=faction==='helix'?'industrial approach':(faction==='trade'?'commercial lane':(faction==='security'?'navigation corridor':'covert route'));
      description=`Clear ${asteroid.target} hazardous asteroids from a ${where}.`
    }else if(family==='fighters'){
      const who=faction==='jackals'?'pursuit craft':'hostile raiders';
      description=`A group of ${who} is threatening operations in the sector. Clear them out.`
    }else if(family==='combo'){
      description='Clear the marked hazards from the route, then deal with the hostile group operating beyond it.'
    }else{
      description='Break through orbital defenders, descend to the surface, breach the installation and destroy its reactor.'
    }

    // Fighter pay derives from the hidden real group: more hulls and tougher hulls
    // both push the offer upward, so the reward itself becomes useful intelligence.
    const fighterWork=fighters?fighters.target*(1.45+fighters.fighterHp*.36):0;
    const customs=modules.find(x=>x.type==='customs_drones'||x.type==='jackal_party_delivery');
    const customsWork=customs?customs.target*(1.55+customs.fighterHp*.38)+28:0;
    const workload=(asteroid?.target||0)*1.0+fighterWork+customsWork+(family==='deep_core'?38+risk*5:0);
    const basePay=family==='food_delivery'?(250+((Math.random()*3)|0)*50):(family==='jackal_party_delivery'?Math.round((1400+workload*78+risk*risk*110)/50)*50:Math.round((500+workload*82+risk*risk*95)/50)*50);
    // Costs rise about x4 per equipment tier; ordinary earnings rise more gently.
    // The workload/risk formula already grows naturally, so these modest tier multipliers
    // bring the overall result close to the intended ~x2 money / ~x1.5-1.7 XP rhythm.
    const rewardTier=clamp(1+Math.floor((risk-1)/2),1,5),payScale=[0,1,1.35,1.8,2.5,3.5][rewardTier],xpScale=[0,1,1.15,1.35,1.60,1.90][rewardTier];
    const pay=family==='food_delivery'?Math.round(basePay*this.contractPayMultiplier(risk)):Math.round((basePay*payScale*this.contractPayMultiplier(risk))/50)*50;
    const xp=family==='food_delivery'?55:Math.round((55+workload*(family==='jackal_party_delivery'?6.2:7)+risk*18)*xpScale);
    const difficulty=family==='food_delivery'?1:(risk<=1?1:(risk<=3?2:(risk<=5?3:5)));
    const serial=(this.state.boardGeneration||0)*10+slot;
    return{
      id:`proc_${Date.now().toString(36)}_${serial}_${((Math.random()*0xffffff)|0).toString(36)}`,
      faction,title:this.proceduralTitle(faction,family),kind:'procedural',
      family,risk,minLevel:1,minRep:-100,pay,xp,difficulty,implemented:true,intelStyle:'hiddenGroup',scenarioVersion:11,boardSchemaVersion:this.contractBoardSchemaVersion(),
      description,modules:this.scaleContractToughness(modules,risk),stages:modules.map(x=>x.label)
    }
  }
  generateContractBoardCandidate(){
    const board=[],slots=this.contractSlotCount();
    for(let i=0;i<slots;i++){
      const template=this.pickMissionTemplate(board,{remainingSlots:slots-i});
      if(!template)break;
      board.push(this.makeTemplateContract(template,i))
    }
    return this.shuffleContractBoard(board)
  }
  // Standing 40+: one of that network's jobs on each board is a priority contract
  // paying +25%, or +40% once its agent capstone is complete.
  priorityBonus(factionId){
    const f=this.factions[factionId];if(!f||f.rep<40)return 0;
    return globalThis.AgentXFactionContent?.capstoneDone?.(this,factionId)?.40:.25
  }
  markPriorityContracts(board){
    const seen=new Set((board||[]).filter(m=>m?.priority).map(m=>m.faction));
    for(const m of board||[]){
      if(!m||m.private||m.priority||seen.has(m.faction))continue;
      const bonus=this.priorityBonus(m.faction);if(!bonus)continue;
      seen.add(m.faction);m.priority=true;m.pay=Math.round(m.pay*(1+bonus)/50)*50
    }
    return board
  }
  generateContractBoard(){
    this.state.boardGeneration=(this.state.boardGeneration||0)+1;
    const previous=this.boardTemplateSignature(this.state.contractBoard),slots=this.contractSlotCount();
    let board=[];
    // Refresh should normally change the actual mix of mission families, not just
    // reroll titles and payouts. A few retries are enough while still allowing an
    // identical mix when the eligible catalogue is temporarily very small.
    for(let attempt=0;attempt<8;attempt++){
      const candidate=this.generateContractBoardCandidate();
      board=candidate;
      if(candidate.length!==slots||!previous||this.boardTemplateSignature(candidate)!==previous)break
    }
    // Defensive fallback: all current ordinary mission families are templates,
    // but never leave the board short if malformed future data removes them all.
    while(board.length<slots)board.push(this.makeProceduralContract(board.length,'fighters',board));
    this.markPriorityContracts(board);
    this.missions=board;
    this.state.contractBoard=JSON.parse(JSON.stringify(board));
    return board
  }
  ensureContractBoard(){
    const b=this.state.contractBoard,lvl=this.levelForXP(),schema=this.contractBoardSchemaVersion(),templates=Object.values(globalThis.AgentXMissionData?.templates||{});
    const templatedFamilies=new Map(templates.map(t=>[String(t?.family||t?.id||''),t]));
    // v1570: look a contract's template up by its own id first. Several templates share a
    // family, and keying by family alone made boards holding them regenerate on every load.
    const templatesById=new Map(templates.map(t=>[t?.id,t]));
    const templateCoverageOk=Array.isArray(b)&&b.every(m=>{
      const t=(m?.templateId&&templatesById.get(m.templateId))||templatedFamilies.get(String(m?.family||''));
      return !t||(m?.templateId===t.id&&m?.templateVersion===(t.version||1))
    });
    const eligibilityOk=Array.isArray(b)&&b.every(m=>{
      const t=m?.templateId?this.missionTemplate(m.templateId):null;
      if(!t)return false;
      return lvl>=(Number(t.minLevel)||1)&&(t.maxLevel==null||lvl<=Number(t.maxLevel))
    });
    if(Array.isArray(b)&&b.length===this.contractSlotCount()&&templateCoverageOk&&eligibilityOk&&b.every(m=>m&&m.boardSchemaVersion===schema&&m.implemented&&m.intelStyle&&m.scenarioVersion===11&&Array.isArray(m.modules)&&m.modules.length&&(m.risk||1)<=this.maxContractRisk())){
      this.missions=b;
      return
    }
    this.generateContractBoard();
    this.save()
  }
  refreshContracts(){
    this.generateContractBoard();
    this.save();
    if(this.open)this.renderMissions()
  }
  replaceContract(id){
    const i=this.missions.findIndex(m=>m.id===id);
    if(i<0)return;
    const old=this.missions[i],context=this.missions.filter((_,index)=>index!==i);
    this.state.boardGeneration=(this.state.boardGeneration||0)+1;
    const template=this.pickMissionTemplate(context,{remainingSlots:1,avoidTemplateId:old?.templateId});
    this.missions[i]=template?this.makeTemplateContract(template,i):this.makeProceduralContract(i,'fighters',context);
    this.markPriorityContracts(this.missions);
    this.state.contractBoard=JSON.parse(JSON.stringify(this.missions))
  }
  currentStage(){
    return this.currentMission?.modules?.[this.currentStageIndex]||null
  }
  hasMoreStages(){
    return !!this.currentMission&&this.currentStageIndex<(this.currentMission.modules?.length||1)-1
  }
  advanceCurrentMissionStage(){
    if(!this.currentMission)return false;
    // v215: Campaign records progress/rewards; ScenarioFlow owns how one piece
    // hands off to the next and how a terminal piece leaves the mission area.
    return scenarioFlow.completeCurrentStage()
  }

  escapeHtml(value){
    return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
  }
  hashText(value){
    let h=2166136261>>>0;for(const ch of String(value??'')){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return h>>>0
  }
  contactForMission(m){
    const template=m?.templateId?this.missionTemplate(m.templateId):null,pack=template?.presentation?.[m?.faction]||null;
    const explicit=this.contactFromId(pack?.contactId);if(explicit)return explicit;
    const ids=this.contactIdsByFaction?.[m?.faction]||[];if(!ids.length)return null;
    return this.mailContacts[ids[0]]||null
  }
  contactFromId(id){return this.mailContacts?.[id]||null}
  missionEncounterTag(m){
    const a=Array.isArray(m?.encounters)?m.encounters:[];
    const preferred=['customs_intercept','pirate_ambush','rogue_drones','xeno_swarm','station_xeno'];
    return preferred.find(id=>a.includes(id))||a[0]||''
  }
  templateCivilianSettlement(m){
    const template=m?.templateId?this.missionTemplate(m.templateId):null,policy=template?.civilianTrafficPolicy;
    if(!policy||typeof jackalDelivery==='undefined'||!jackalDelivery?.settlement)return null;
    const raw=jackalDelivery.settlement(),incidents=Math.max(0,Number(raw?.incidents)||0),assaults=Math.max(0,Number(raw?.shots)||0),collisions=Math.max(0,Number(raw?.collisions)||0);
    if(!incidents)return{incidents:0,assaults,collisions,severity:0,payMultiplier:1,repMultiplier:1,allowGift:true,failureRepPenalty:0};
    const severity=Math.max(1,collisions*Math.max(0,Number(policy.collisionWeight)||1)+assaults*Math.max(0,Number(policy.assaultWeight)||2));
    const tiers=Array.isArray(policy.tiers)?policy.tiers:[];
    const tier=tiers.filter(t=>severity>=(Number(t.min)||1)&&(t.max==null||severity<=Number(t.max))).sort((a,b)=>(Number(b.min)||0)-(Number(a.min)||0))[0]||{};
    return{incidents,assaults,collisions,severity,payMultiplier:Number.isFinite(Number(tier.payMultiplier))?Number(tier.payMultiplier):1,repMultiplier:Number.isFinite(Number(tier.repMultiplier))?Number(tier.repMultiplier):1,allowGift:tier.allowGift!==false,failureRepPenalty:Math.max(0,Math.round(Number(tier.failureRepPenalty)||0))}
  }
  routineMailText(templateId,vars={}){
    if(templateId==='mission_template_complete_v1'){
      const template=this.missionTemplate(vars.missionTemplateId),f=this.factions[vars.faction],pack=template?.presentation?.[vars.faction]||{};
      const subjects=Array.isArray(pack.completionSubjects)?pack.completionSubjects:[],bodies=Array.isArray(pack.completionBodies)?pack.completionBodies:[];
      const subject=subjects.length?subjects[Math.abs(Number(vars.subjectVariant)||0)%subjects.length]:`Contract complete: ${vars.title||'Contract'}`;
      const bodyTemplate=bodies.length?bodies[Math.abs(Number(vars.bodyVariant)||0)%bodies.length]:'Contract completion confirmed. Payment: CR {credits}. Standing: +{rep}.';
      const textVars={...this.settingWords(vars.setting),cargo:vars.cargo||'',destination:vars.destination||'',target:vars.target||'',motive:vars.motive||'',situation:vars.situation||'',credits:Number(vars.credits||0).toLocaleString(),rep:Math.max(0,Number(vars.repGain)||0),faction:f?.name||vars.faction||''};
      const body=[this.formatTemplateText(bodyTemplate,textVars)],encounter=String(vars.encounter||'');
      const encounterPool=Array.isArray(pack.encounterAcknowledgements?.[encounter])?pack.encounterAcknowledgements[encounter]:[];
      if(encounterPool.length){
        const line=encounterPool[Math.abs(Number(vars.encounterVariant)||0)%encounterPool.length];
        body.splice(Math.min(1,body.length),0,this.formatTemplateText(line,textVars))
      }
      return{from:`${f?.name||'Client Network'} · Contract Desk`,subject,body}
    }
    if(templateId==='mission_template_failure_v1'){
      const template=this.missionTemplate(vars.missionTemplateId),pack=template?.presentation?.[vars.faction]||{},outcome=vars.outcome==='abandoned'?'abandoned':'failed';
      const reaction=outcome==='abandoned'?(pack.abandonMail||{}):(pack.failureMail||{}),contact=this.contactFromId(vars.contactId||reaction.contactId||pack.contactId),f=this.factions[vars.faction];
      const subjects=Array.isArray(reaction.subjects)?reaction.subjects:[],bodies=Array.isArray(reaction.bodies)?reaction.bodies:[];
      const subject=subjects.length?subjects[Math.abs(Number(vars.subjectVariant)||0)%subjects.length]:(outcome==='abandoned'?'CONTRACT ABANDONED':'MISSION FAILED');
      const bodyTemplate=bodies.length?bodies[Math.abs(Number(vars.bodyVariant)||0)%bodies.length]:(outcome==='abandoned'?'You abandoned the contract. Do not repeat that performance.':'The contract failed. Your performance was unacceptable.');
      const textVars={...this.settingWords(vars.setting),cargo:vars.cargo||'',destination:vars.destination||'',target:vars.target||'',motive:vars.motive||'',situation:vars.situation||'',reason:vars.reason||'',faction:f?.name||vars.faction||'',incidents:Math.max(0,Number(vars.civilianIncidents)||0),assaults:Math.max(0,Number(vars.civilianAssaults)||0),collisions:Math.max(0,Number(vars.civilianCollisions)||0)};
      const body=this.formatTemplateText(bodyTemplate,textVars),mailBody=[body],civil=reaction===pack.abandonMail?(pack.civilianTrafficMail?.abandonAddenda||[]):(pack.civilianTrafficMail?.failureAddenda||[]);
      if(textVars.incidents>0&&Array.isArray(civil)&&civil.length)mailBody.push(this.formatTemplateText(civil[Math.abs(Number(vars.civilianVariant)||0)%civil.length],textVars));
      const from=contact?`${contact.name} · ${contact.role}, ${f?.name||''}`.replace(/, $/,''):`${f?.name||'Client Network'} · Contract Liaison`;
      return{from,subject,body:mailBody}
    }
    if(templateId==='mission_template_civilian_v1'){
      const template=this.missionTemplate(vars.missionTemplateId),pack=template?.presentation?.[vars.faction]||{},reaction=pack.civilianTrafficMail||{},contact=this.contactFromId(vars.contactId||reaction.contactId||pack.contactId),f=this.factions[vars.faction];
      const assaults=Math.max(0,Number(vars.assaults)||0),collisions=Math.max(0,Number(vars.collisions)||0),incidents=Math.max(0,Number(vars.incidents)||0),assault=assaults>0;
      const subjects=assault?(reaction.assaultSubjects||reaction.subjects||[]):(reaction.incidentSubjects||reaction.subjects||[]),bodies=assault?(reaction.assaultBodies||reaction.bodies||[]):(reaction.incidentBodies||reaction.bodies||[]);
      const subject=subjects.length?subjects[Math.abs(Number(vars.subjectVariant)||0)%subjects.length]:(assault?'CIVILIAN TRAFFIC ASSAULT':'CIVILIAN TRAFFIC INCIDENT');
      const bodyTemplate=bodies.length?bodies[Math.abs(Number(vars.bodyVariant)||0)%bodies.length]:'Civilian traffic was involved during the contract. The settlement has been reduced.';
      const textVars={...this.settingWords(vars.setting),cargo:vars.cargo||'',destination:vars.destination||'',credits:Number(vars.credits||0).toLocaleString(),fullCredits:Number(vars.fullCredits||0).toLocaleString(),incidents,assaults,collisions,incidentWord:incidents===1?'incident':'incidents',assaultWord:assaults===1?'assault':'assaults',collisionWord:collisions===1?'collision':'collisions',faction:f?.name||vars.faction||''};
      const body=this.formatTemplateText(bodyTemplate,textVars),from=contact?`${contact.name} · ${contact.role}, ${f?.name||''}`.replace(/, $/,''):`${f?.name||'Client Network'} · Contract Liaison`;
      return{from,subject,body:[body]}
    }
    if(templateId==='mission_template_personal_v1'){
      const template=this.missionTemplate(vars.missionTemplateId),pack=template?.presentation?.[vars.faction]||{},personal=pack.personalFollowUp||{},contact=this.contactFromId(vars.contactId||personal.contactId||pack.contactId),f=this.factions[vars.faction],encounter=String(vars.encounter||'');
      const encounterFollowups=Array.isArray(personal.encounterBodies?.[encounter])?personal.encounterBodies[encounter]:[];
      const followups=encounterFollowups.length?encounterFollowups:(Array.isArray(personal.bodies)?personal.bodies:(Array.isArray(pack.personalFollowups)?pack.personalFollowups:[])),subjects=Array.isArray(personal.subjects)?personal.subjects:[];
      const bodyTemplate=followups.length?followups[Math.abs(Number(vars.bodyVariant)||0)%followups.length]:'Good work, X.',subject=subjects.length?subjects[Math.abs(Number(vars.subjectVariant)||0)%subjects.length]:`Re: ${vars.title||'Contract'}`;
      const body=this.formatTemplateText(bodyTemplate,{...this.settingWords(vars.setting),cargo:vars.cargo||'',destination:vars.destination||'',target:vars.target||'',motive:vars.motive||'',situation:vars.situation||'',credits:Number(vars.credits||0).toLocaleString(),rep:Math.max(0,Number(vars.repGain)||0),faction:f?.name||vars.faction||''});
      const from=contact?`${contact.name} · ${contact.role}, ${f?.name||''}`.replace(/, $/,''):`${f?.name||'Client Network'} · Contract Liaison`;
      return{from,subject,body:[body]}
    }
    const rewardPack=globalThis.AgentXMissionData?.rewardMail?.[vars.faction]||null,isRewardMail=templateId==='gift_credits_v1'||templateId==='gift_item_v1'||templateId==='gift_discount_v1';
    const contact=this.contactFromId((isRewardMail?rewardPack?.contactId:null)||vars.contactId||rewardPack?.contactId),f=this.factions[vars.faction],name=contact?.name||(f?.name||'Contract Desk'),role=contact?.role||'Contract Desk';
    const from=contact?`${name} · ${role}, ${f?.name||''}`.replace(/, $/,''):`${f?.name||'Client Network'} · Contract Desk`;
    const title=String(vars.title||'Contract'),rep=Math.max(0,Number(vars.repGain)||0),encounter=vars.encounter||'',tone=contact?.tone||'formal',variantRaw=Math.abs(Number(vars.variant)||0),variant=variantRaw%3;
    const renderRewardMail=(kind,textVars,fallbackSubject,fallbackBody)=>{
      const spec=rewardPack?.[kind]||null,subjects=Array.isArray(spec?.subjects)?spec.subjects:[],variants=Array.isArray(spec?.bodies)?spec.bodies:[];
      if(!spec)return{from,subject:fallbackSubject,body:fallbackBody};
      const subject=subjects.length?subjects[variantRaw%subjects.length]:fallbackSubject,selected=variants.length?variants[variantRaw%variants.length]:fallbackBody;
      const lines=(Array.isArray(selected)?selected:[selected]).filter(v=>v!=null&&String(v)!=='').map(v=>this.formatTemplateText(v,textVars));
      return{from,subject,body:lines.length?lines:fallbackBody}
    };
    const encounterLine=encounter==='station_xeno'
      ?({flirty:'Sweetie, Relay 10 says you cleared a whole xeno infestation on the way in. Big guns, nasty xenos, parcel still delivered. You do know how to show off for me.',warm:'Babe, Relay 10 also logged the xeno infestation. You were hired to move freight, not clear a swarm, but you handled it anyway.',terse:'Relay 10 also logged the xeno infestation. That was outside the delivery brief. Noted.',polished:'Relay 10 reported the xeno infestation on your approach. Clearing it was beyond the contracted delivery scope, and it has been noted.',clipped:'Additional action recorded: xeno infestation cleared at Relay 10. Outside tasking. Good work.',rough:'Those xeno grints at Relay 10 were not in the brief. You cleared them anyway. Fronking good work.',formal:'Relay 10 recorded an unplanned xeno infestation during your approach. Your successful clearance action has been added to the completion record.',warmrough:'Sweetie, Relay 10 says you cleared a whole xeno mess on the way in. That was not the job, but it was fronking appreciated.',dry:'Relay 10 appended “xeno infestation” to an otherwise routine delivery record. Apparently routine was too much to ask.',casual:'Relay 10 says you had xenos all over the approach. Nice work clearing the drass before you landed.'}[tone]||'An unplanned xeno infestation was cleared during the contract. The additional action has been noted.')
      :'';
    if(templateId==='contract_complete_v1'){
      let subject=`Contract complete: ${title}`,body=[];
      if(tone==='flirty')body=[variant===0?`Sweetie, ${title} is signed off. I do enjoy watching you make dangerous work look attractive.`:(variant===1?`Babe, that one is closed. You and that big armed drone are becoming terribly good at making me happy.`:`${title} is done, gorgeous. Try not to look too pleased with yourself.`),`VOX has released the contract payment. Standing change: +${rep}.`];
      else if(tone==='warm')body=[variant===0?`Sweetie, ${title} is signed off.`:(variant===1?`Babe, that one is closed.`:`${title} is done and dusted, sweetie.`),`VOX has released the contract payment. Standing change: +${rep}.`];
      else if(tone==='terse')body=[`${title}: closed.`,`Payment released through VOX. Standing +${rep}.`];
      else if(tone==='polished')body=[`Completion of “${title}” has been confirmed.`,`Payment has been released through VOX. Standing change: +${rep}.`];
      else if(tone==='clipped')body=[`Confirmed complete: ${title}.`,`Settlement released. Standing +${rep}.`];
      else if(tone==='rough')body=[variant===0?`That was fronking solid work on ${title}.`:`${title} is closed. No drass left for us to clean up.`,`VOX has the settlement moving. Standing +${rep}.`];
      else if(tone==='formal')body=[`Completion of “${title}” is confirmed.`,`The agreed settlement has been released through VOX. Standing change: +${rep}.`];
      else if(tone==='warmrough')body=[variant===0?`Babe, that was fronking nice work.`:`Sweetie, ${title} is closed and nobody important is shouting at me. Perfect.`,`Payment is released. Standing +${rep}.`];
      else if(tone==='dry')body=[variant===0?`Against several reasonable expectations, ${title} is complete.`:`${title} has reached the unlikely state of being finished.`,`VOX has released payment. Standing +${rep}.`];
      else body=[variant===0?`Nice one, X. ${title} is closed.`:`All sorted on ${title}.`,`Payment is through VOX. Standing +${rep}.`];
      if(encounterLine)body.splice(1,0,encounterLine);
      return{from,subject,body}
    }
    if(templateId==='quickbite_complete_v1'){
      const body=[`Dude, ${title} is done.`,encounterLine||'Nobody is yelling at me right now. Awesome.','Payment is through.'].filter(Boolean);
      return{from,subject:`DONE: ${title}`,body}
    }
    if(templateId==='gift_credits_v1'){
      const amount=Math.max(0,Number(vars.amount)||0),amountText=amount.toLocaleString();
      return renderRewardMail('credits',{amount:amountText,faction:f?.name||vars.faction||''},'Small discretionary bonus',[`CR ${amountText} has been attached to your VOX account. This is separate from the contract settlement.`])
    }
    if(templateId==='gift_item_v1'){
      const item=this.items[vars.itemId],itemName=item?.name||'equipment';
      return renderRewardMail('item',{item:itemName,faction:f?.name||vars.faction||''},`Courtesy issue: ${itemName}`,[`One ${itemName} has been released to your VOX workshop account. No invoice.`])
    }
    if(templateId==='gift_discount_v1'){
      const item=this.items[vars.itemId],itemName=item?.name||'equipment',pct=Math.round((Number(vars.percent)||.10)*100);
      return renderRewardMail('discount',{item:itemName,percent:pct,faction:f?.name||vars.faction||''},`Supplier concession: ${itemName}`,[`${pct}% off one purchase of ${itemName}.`])
    }
    return{from:vars.from||'VOX SYSTEM',subject:vars.subject||'Message',body:['Message template unavailable.']}
  }
  naturalMailSubject(subject){
    const raw=String(subject||'Message').trim();
    const letters=raw.match(/[A-Za-z]/g)||[];
    if(!letters.length||letters.some(ch=>ch>='a'&&ch<='z'))return raw;
    let out=raw.toLowerCase();
    out=out.replace(/\b(vox|osd|xp|cr|ai|rmb|lmb)\b/g,token=>token.toUpperCase());
    out=out.replace(/\bax-1\b/g,'AX-1');
    return out.replace(/[a-z]/,ch=>ch.toUpperCase())
  }
  resolveMail(message){
    if(!message)return message;
    if(!message.templateId)return{...message,subject:this.naturalMailSubject(message.subject)};
    const r=this.routineMailText(message.templateId,message.vars||{});
    return{...message,...r,subject:this.naturalMailSubject(r.subject),body:Array.isArray(r.body)?r.body:[String(r.body||'')]}
  }
  mailPriority(message){
    const p=String(message?.priority||'').toLowerCase();
    if(p==='medium')return 'normal';
    if(p==='low'||p==='normal'||p==='high')return p;
    if(message?.category==='story'||message?.action?.type==='story')return 'high';
    if(message?.reward||message?.category==='gift'||message?.category==='network'||message?.category==='system')return 'normal';
    if(message?.category==='faction')return 'low';
    return 'normal'
  }
  mailPriorityLabel(message){const p=this.mailPriority(message);return p==='high'?'HIGH':(p==='low'?'LOW':'NORMAL')}
  unreadMailCount(){return this.state.mail.reduce((n,m)=>n+(!m.read&&this.mailPriority(m)!=='low'?1:0),0)}
  unreadMailHasHigh(){return this.state.mail.some(m=>!m.read&&this.mailPriority(m)==='high')}
  noteMailVoice(priority){
    const p=String(priority||'').toLowerCase();
    if(p==='low')return;
    if(p==='high'||this.pendingMailVoicePriority!=='high')this.pendingMailVoicePriority=p==='high'?'high':'normal'
  }
  beginPostMissionVoiceHold(){this.deferHubVoiceNotifications=true}
  queueSkillPointReminder(){if(this.skillPointsAvailable()>0)this.pendingSkillPointVoice=true}
  flushHubVoiceNotifications(){
    if(this.deferHubVoiceNotifications)return;
    const mailPriority=this.pendingMailVoicePriority,skill=!!this.pendingSkillPointVoice&&this.skillPointsAvailable()>0;
    this.pendingMailVoicePriority=null;this.pendingSkillPointVoice=false;
    if(mailPriority){audio.playVoice(mailPriority==='high'?'mailImportant':'mailNormal',{once:false,priority:false})}
    if(skill)audio.playVoice('unspentSkillPoints',{once:false,priority:false,delayBeforeMs:mailPriority?1000:350})
  }
  closeMissionDebrief(returnPanel){
    this.deferHubVoiceNotifications=false;
    this.render();this.setPanel(returnPanel||'missions');
    this.flushHubVoiceNotifications()
  }
  enqueueMail(message){
    if(!message||!message.id)return false;
    if(this.state.mail.some(m=>m.id===message.id))return false;
    const compact=!!message.templateId;
    const entry={
      id:message.id,seq:++this.state.mailSeq,
      ...(compact?{templateId:message.templateId,vars:(message.vars&&typeof message.vars==='object')?message.vars:{}}:{from:message.from||'VOX SYSTEM',subject:message.subject||'Message',body:Array.isArray(message.body)?message.body:[String(message.body||'')]}),
      category:message.category||'general',priority:this.mailPriority(message),
      read:!!message.read,action:message.action||null,actions:Array.isArray(message.actions)?message.actions:null,reward:message.reward||null,claimed:!!message.claimed,
      ...(message.contract?{contract:message.contract,contractDone:!!message.contractDone,arrivedAt:Number(this.state.completed)||0}:{})
    };
    this.state.mail.push(entry);
    this.noteMailVoice(entry.priority);
    if(this.state.mail.length>100){
      // Never prune the welcome mail (it would be re-sent as new) or anything with live actions;
      // a reward that has already been claimed no longer needs keeping.
      const removable=[...this.state.mail].sort((a,b)=>a.seq-b.seq).find(m=>m.read&&m.category!=='story'&&m.id!=='welcome_vox'&&(!m.reward||m.claimed)&&!m.action&&!(Array.isArray(m.actions)&&m.actions.length));
      if(removable)this.state.mail=this.state.mail.filter(m=>m.id!==removable.id)
    }
    this.save();this.updateMailBadge();return true
  }
  ensureWelcomeMail(){
    const body=[
      'Your Vector Operations Exchange remote-combat contractor account is now active.',
      'VOX brokers work between independent operators and client networks, holds contract payments, records reputation and provides access to approved equipment suppliers.',
      'You have been allocated one AX-1 general-purpose drone under the basic replacement scheme. The AX-1 frame is replaced free if destroyed. Consumables are expendable and permanent fitted hardware is subject to your current insurance excess.',
      'Complete ordinary work to build experience, credits and standing. Better relationships can expose equipment before your operator level would normally bring it to market.',
      'Try not to destroy anything the client did not ask you to destroy.',
      'The ? button at the top of this terminal opens the operator guide: controls, contracts, networks and what comes later.'
    ];
    const actions=[
      {type:'tutorial',tutorialId:'movement_shooting',label:'START SIMULATOR'},
      {type:'panel',panel:'missions',label:'VIEW AVAILABLE CONTRACTS'}
    ];
    const existing=this.state.mail.find(m=>m.id==='welcome_vox');
    if(existing){
      // Upgrade old saves as well as fresh accounts, otherwise Dave's existing
      // welcome message would never gain the simulator button because mail IDs are unique.
      let changed=false;
      if(JSON.stringify(existing.body)!==JSON.stringify(body)){existing.body=body;changed=true}
      if(JSON.stringify(existing.actions)!==JSON.stringify(actions)){existing.actions=actions;changed=true}
      if(existing.action){existing.action=null;changed=true}
      if(changed)this.save();
      return false
    }
    return this.enqueueMail({
      id:'welcome_vox',from:'Mara Venn · Contractor Services, VOX',subject:'Welcome to VOX / AX-1 allocation',category:'system',priority:'normal',
      body,actions
    })
  }
  tutorialMission(id='movement_shooting'){
    if(id!=='movement_shooting')return null;
    return{
      id:'tutorial_movement_shooting',title:'VOX Simulator',kind:'tutorial',family:'tutorial',training:true,private:true,
      faction:null,risk:0,minLevel:1,minRep:-100,pay:0,xp:0,difficulty:3,implemented:true,
      description:'VOX contractor simulator.',
      modules:[
        {type:'asteroids',label:'Movement & Shooting',target:5,difficulty:3,tutorial:true,tutorialStaticCut:true},
        // Stage 2 teaches hostile-projectile interception, sustained RMB target lock,
        // and using the locked target's double-chevron off-screen direction cue.
        {type:'fighters',label:'Pirate Combat',target:999,fighterHp:12,difficulty:2,tutorial:true,tutorialPreview:true,tutorialCombat:true},
        // Stage 3 teaches numbered consumable use under pressure. Pirate drones use
        // the planetary-drone meshes for visual variety while retaining space-combat AI.
        {type:'fighters',label:'Consumables',target:999,fighterHp:20,difficulty:2,tutorial:true,tutorialPreview:true,tutorialConsumables:true,tutorialDroneSwarm:true},
        // Stage 4 demonstrates mission abandonment as the survival option when the
        // operator is already at critical shields and has no recovery consumable.
        {type:'fighters',label:'Emergency Withdrawal',target:999,fighterHp:20,difficulty:3,tutorial:true,tutorialPreview:true,tutorialAbandon:true},
        // Stage 5 is one continuous final exercise: normal planet descent, open-plains
        // navigation to a bunker, autopilot entry, tunnel obstacle run, reactor and escape.
        {type:'tutorial_final_run',label:'Navigation / Reactor Run',difficulty:2,tutorial:true,tutorialFinalRun:true}
      ],
      stages:['Movement & Shooting','Pirate Combat','Consumables','Emergency Withdrawal','Navigation / Reactor Run']
    }
  }
  launchTutorial(id='movement_shooting'){
    if(this.currentMission||this.pendingMission)return false;
    const m=this.tutorialMission(id);if(!m)return false;
    this.currentMission=m;this.pendingMission=null;this.currentStageIndex=0;
    this.clearActiveLoadout();
    this.open=false;campaignShell.classList.remove('open');this.updateGearHud();
    level=1;
    audio.music.setMode('calm');audio.resetMissionVoices();
    reset({deferMissionStart:true});paused=false;document.body.classList.remove('paused');last=performance.now();
    const stage=m.modules[0];scenarioFlow.prepareStage(stage);scenarioFlow.enterStage(stage,{via:'simulator',mission:m});
    return true
  }
  finishTraining(success=true,reason=''){
    const m=this.currentMission;if(!m?.training)return false;
    asteroidField.stop();
    this.clearActiveLoadout();
    this.currentMission=null;this.currentStageIndex=0;this.updateGearHud();

    // The VOX training insurance benefit is awarded exactly once. Re-running the
    // simulator must never stack additional discounts or generate duplicate mail.
    if(success&&!this.state.trainingInsuranceBenefit){
      this.state.trainingInsuranceBenefit=true;
      this.beginPostMissionVoiceHold();
      this.enqueueMail({
        id:'vox_training_insurance_benefit',
        from:'VOX Insurance Services',
        subject:'Training completion / insurance benefit applied',
        category:'system',
        priority:'high',
        body:[
          'Congratulations on completing the VOX Drone Training Simulation.',
          'VOX Insurance Services has applied a training-completion benefit to your contractor account.',
          'Future insurance excess payments are reduced by 1%.',
          'TRAINING BENEFIT: INSURANCE EXCESS PAYMENTS -1%'
        ]
      });
      this.save();
    }

    paused=true;document.body.classList.add('paused');
    this.showDebrief({training:true,success,heading:success?'SIMULATOR COMPLETE':'SIMULATION ENDED',title:m.title,pay:0,xp:0,liability:0,reason,returnPanel:'mail'});
    return true
  }
  updateSkillBadge(){
    const badge=document.getElementById('skillPointsBadge'),tab=document.querySelector('.campaignTab[data-tab="perks"]'),n=Math.max(0,this.skillPointsAvailable()|0);
    if(badge){badge.textContent=String(n);badge.hidden=n<1}
    if(tab)tab.classList.toggle('hasSkillPoints',n>0)
  }
  updateMailBadge(){
    this.updateSkillBadge?.();
    const badge=document.getElementById('mailUnreadBadge'),tab=document.querySelector('.campaignTab[data-tab="mail"]'),n=this.unreadMailCount(),high=this.unreadMailHasHigh();
    if(badge){badge.textContent=String(n);badge.hidden=n<1;badge.classList.toggle('high',high);badge.classList.toggle('normal',n>0&&!high)}
    if(tab){tab.classList.toggle('hasUnread',n>0);tab.classList.toggle('hasHighUnread',high);tab.classList.toggle('hasNormalUnread',n>0&&!high)}
  }
  markMailRead(id){
    const m=this.state.mail.find(x=>x.id===id);if(!m||m.read)return false;
    m.read=true;this.save();this.updateMailBadge();return true
  }
  missionClientName(m){return m?.clientName||this.factions[m?.faction]?.name||'Private client'}
  storyContract(id){
    const c=globalThis.AgentXStoryContent.contract(id);
    // Faction agent missions sit in the mid/late game, so their hostiles use the same
    // risk-band toughness as board contracts instead of the fixed early-story values.
    if(c?.factionChain||c?.factionEpilogue||c?.voxHunt){
      const k=this.contractToughnessScale(c.risk);
      for(const m of c.modules||[])if(Number.isFinite(m.fighterHp)&&!m.toughnessScaled){m.fighterHp=Math.round(m.fighterHp*k);m.toughnessScaled=true}
    }
    return c
  }
  storyOfferMail(id){return globalThis.AgentXStoryContent.offerMail(id)}
  storyBriefingMail(id){return globalThis.AgentXStoryContent.briefingMail?.(id)||null}
  devStoryMailOptions(){return globalThis.AgentXStoryContent.devMailOptions()}
  devSendStoryMail(contractId){
    if(this.currentMission||this.pendingMission)return{ok:false,reason:'Finish or abandon the active/prepared mission first.'};
    const offer=this.storyOfferMail(contractId),contract=this.storyContract(contractId);
    if(!offer||!contract)return{ok:false,reason:'That story mission is not implemented yet.'};

    // Reset only this story contract's mail/progression so the offer can be tested
    // repeatedly without disturbing ordinary faction reputation, money or contracts.
    if(contractId==='mara_signal_1'){
      const ids=new Set(['mara_offer_1','mara_wait_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.maraOffer1;
      delete this.state.mailFlags.mara1Done;
      delete this.state.mailFlags.mara1CompletedAt;
      this.state.mailFlags.maraOffer1=true;
    }else if(contractId==='mara_signal_2'){
      const ids=new Set(['mara_offer_2','mara_wait_2']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.maraOffer2;
      delete this.state.mailFlags.mara2Done;
      delete this.state.mailFlags.mara2CompletedAt;
      this.state.mailFlags.maraOffer2=true;
    }
    else if(contractId==='kudo_defence_1'){
      const ids=new Set(['kudo_offer_1','kudo_wait_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.kudoOffer1;
      delete this.state.mailFlags.kudo1Done;
      delete this.state.mailFlags.kudo1CompletedAt;
      this.state.mailFlags.kudoOffer1=true;
    }
    else if(contractId==='kudo_bunker_2'){
      const ids=new Set(['kudo_offer_2','kudo_wait_2']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.kudoOffer2;
      delete this.state.mailFlags.kudo2Done;
      delete this.state.mailFlags.kudo2CompletedAt;
      this.state.mailFlags.kudoOffer2=true;
    }
    else if(contractId==='corvella_manifest_1'){
      const ids=new Set(['corvella_offer_1','corvella_wait_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.corvellaOffer1;
      delete this.state.mailFlags.corvella1Done;
      delete this.state.mailFlags.corvella1CompletedAt;
      this.state.mailFlags.corvellaOffer1=true;
    }
    else if(contractId==='cassian_favour_1'){
      const ids=new Set(['mara_manifest_1','cassian_offer_1','cassian_wait_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.cassianOffer1;
      delete this.state.mailFlags.cassian1Done;
      delete this.state.mailFlags.cassian1CompletedAt;
      this.state.mailFlags.cassianOffer1=true;
    }
    else if(contractId==='helix_xeno_samples_1'){
      const ids=new Set(['mara_xeno_1','helix_offer_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.helixOffer1;
      delete this.state.mailFlags.helix1Done;
      delete this.state.mailFlags.helix1CompletedAt;
      this.state.mailFlags.helixOffer1=true;
    }
    else if(contractId==='taco_beacon_false_lead_1'){
      const ids=new Set(['taco_beacon_offer_1','taco_beacon_briefing_1','taco_beacon_wait_1']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.tacoBeaconOffer1;
      delete this.state.mailFlags.nyxo1Done;
      delete this.state.mailFlags.nyxo1CompletedAt;
      this.state.mailFlags.tacoBeaconOffer1=true;
    }
    else if(contractId==='helix_xeno_nest_2'){
      const ids=new Set(['helix_nest_offer_2','helix_nest_wait_2']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.helixNestOffer2;
      delete this.state.mailFlags.helix2Done;
      delete this.state.mailFlags.helix2CompletedAt;
      this.state.mailFlags.helixNestOffer2=true;
    }
    else if(contractId==='quickbite_route_anomaly_2'){
      const ids=new Set(['quickbite_route_offer_2','quickbite_route_wait_2']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.quickbiteRouteOffer2;
      delete this.state.mailFlags.nyxo2Done;
      delete this.state.mailFlags.nyxo2CompletedAt;
      this.state.mailFlags.quickbiteRouteOffer2=true;
    }
    else if(contractId==='mara_signal_3'){
      const ids=new Set(['mara_offer_3','mara_wait_3']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.maraOffer3;
      delete this.state.mailFlags.mara3Done;
      delete this.state.mailFlags.mara3CompletedAt;
      this.state.mailFlags.maraOffer3=true;
    }
    else if(contractId==='kudo_factory_3'){
      const ids=new Set(['kudo_offer_3','kudo_wait_3','mara_epilogue_3']);
      this.state.mail=this.state.mail.filter(m=>!ids.has(m.id));
      delete this.state.mailFlags.kudoOffer3;
      delete this.state.mailFlags.kudo3Done;
      delete this.state.mailFlags.kudo3CompletedAt;
      this.state.mailFlags.kudoOffer3=true;this.state.mailFlags.factoryMoonRevision=1;
    }

    if(!this.enqueueMail(offer))return{ok:false,reason:'Could not enqueue story email.'};
    this.selectedMailId=offer.id;
    this.mailFilter='all';
    this.save();
    this.renderMail();
    return{ok:true,mailId:offer.id,label:offer.subject}
  }
  openStoryBriefing(id){
    if(this.currentMission||this.pendingMission)return false;
    const mail=this.storyBriefingMail(id);if(!mail)return false;
    const existing=this.state.mail.find(m=>m.id===mail.id);
    if(!existing)this.enqueueMail(mail);
    this.selectedMailId=mail.id;this.mailFilter='all';this.save();this.renderMail();return true
  }
  prepareStoryContract(id){
    if(this.currentMission||this.pendingMission)return false;
    const m=this.storyContract(id);if(!m)return false;
    this.pendingMission=m;this.save();this.render();this.setPanel('workshop');return true
  }
  evaluateMailTriggers(){
    this.ensureWelcomeMail();
    const flags=this.state.mailFlags,lvl=this.levelForXP();
    // Retire the two placeholder VOX story missions from earlier development saves.
    // Story mission 1 has now been replaced by the real courier-recovery opener, so
    // stale prototype mail/flags must not hide it or launch the discarded follow-up.
    if(!flags.voxStoryRecoveryRevision){
      const legacyStoryMail=new Set(['mara_offer_1','mara_offer_2','mara_wait_1','mara_wait_2']);
      this.state.mail=this.state.mail.filter(m=>!legacyStoryMail.has(m.id));
      delete flags.maraOffer1;delete flags.mara1Done;delete flags.mara1CompletedAt;
      delete flags.maraOffer2;delete flags.mara2Done;delete flags.mara2CompletedAt;
      flags.voxStoryRecoveryRevision=1;
    }
    // Mission 2 now has a real authored implementation. Remove only stale prototype
    // mission-2 mail from saves that passed the earlier recovery migration before this
    // version existed; mission 1 completion will enqueue the new concrete follow-up.
    if(!flags.voxStoryMonolithRevision){
      if(!flags.mara2Done){
        const staleM2=new Set(['mara_offer_2','mara_wait_2']);
        this.state.mail=this.state.mail.filter(m=>!staleM2.has(m.id));
        delete flags.maraOffer2;delete flags.mara2CompletedAt;
      }
      flags.voxStoryMonolithRevision=1;
    }
    // Replace the superseded mission-2 reveal on existing saves. Node 42 is
    // genuine Partition War hardware; the mystery is that it is active. Completing
    // that mission now hands the thread to Kudo for an immediate station defence.
    if(!flags.voxStoryKudoHandoffRevision){
      if(flags.mara2Done&&!flags.kudo1Done){
        this.state.mail=this.state.mail.filter(m=>m.id!=='mara_wait_2'&&m.id!=='kudo_offer_1');
        this.enqueueMail(globalThis.AgentXStoryContent.completionMail('mara_signal_2'));
        flags.kudoOffer1=true;
        this.enqueueMail(this.storyOfferMail('kudo_defence_1'))
      }
      flags.voxStoryKudoHandoffRevision=1;
    }
    if(!flags.voxStoryKudoBunkerRevision){
      if(flags.kudo1Done&&!flags.kudo2Done&&!this.state.mail.some(m=>m.id==='kudo_offer_2')){
        flags.kudoOffer2=true;
        this.enqueueMail(this.storyOfferMail('kudo_bunker_2'))
      }
      flags.voxStoryKudoBunkerRevision=1;
    }
    // Existing saves that already completed Source Trace should receive the new
    // OSD analysis and Free Traders hand-off once, just like a newly completed run.
    if(!flags.freeTraderManifestRevision){
      if(flags.kudo2Done&&!flags.corvella1Done){
        if(!this.state.mail.some(m=>m.id==='kudo_wait_2'))this.enqueueMail(globalThis.AgentXStoryContent.completionMail('kudo_bunker_2'));
        if(!this.state.mail.some(m=>m.id==='corvella_offer_1')){
          flags.corvellaOffer1=true;this.enqueueMail(this.storyOfferMail('corvella_manifest_1'))
        }
      }
      flags.freeTraderManifestRevision=1;
    }
    // Continue the VOX story after Missing Manifest. Existing saves that already
    // completed Corvella's recovery receive Mara's referral and Cassian's favour once.
    if(!flags.cassianFavourRevision){
      if(flags.corvella1Done&&!flags.cassian1Done){
        if(!this.state.mail.some(m=>m.id==='mara_manifest_1'))this.enqueueMail({
          id:'mara_manifest_1',from:'Mara Venn · Contractor Services, VOX',subject:'Off the books',category:'story',priority:'high',
          body:[
            'Corvella sent me the recorder extract. The carrier made an undeclared transfer during the diversion. Part of the cargo left the ship there and vanished from the legitimate freight system.',
            'VOX can follow paperwork. There is no paperwork after that point.',
            'I need someone who works comfortably without it. Cassian Erivan-Snade has agreed to look. “Agreed” may be generous. He knows you are coming and will almost certainly want something first.',
            'Do the minimum necessary. I want his information, not a Red Jackal apprenticeship.'
          ]
        });
        if(!this.state.mail.some(m=>m.id==='cassian_offer_1')){
          flags.cassianOffer1=true;this.enqueueMail(this.storyOfferMail('cassian_favour_1'))
        }
      }
      flags.cassianFavourRevision=1;
    }
    // Cassian's procurement trace hands the biological lead back to Mara, who
    // refers it to Navira Derris. Existing saves that already completed the favour
    // should receive the referral and Helix field-sample mission once.
    if(!flags.helixFieldSamplesRevision){
      if(flags.cassian1Done&&!flags.helix1Done){
        if(!this.state.mail.some(m=>m.id==='mara_xeno_1'))this.enqueueMail({
          id:'mara_xeno_1',from:'Mara Venn · Contractor Services, VOX',subject:'Biological lead',category:'story',priority:'high',
          body:[
            'Cassian found the biological-containment shipment. That is the first part of his trace I cannot use without specialist help.',
            'I sent the details to Navira Derris at Helix. She wants fresh xeno material before she tells me what the equipment may have been intended for.',
            'There is a station under xeno attack in the same broad region. Navira thinks it gives us a cleaner sample than deliberately provoking a nest.',
            'She will brief you directly.'
          ]
        });
        if(!this.state.mail.some(m=>m.id==='helix_offer_1')){
          flags.helixOffer1=true;this.enqueueMail(this.storyOfferMail('helix_xeno_samples_1'))
        }
      }
      flags.helixFieldSamplesRevision=1;
    }
    // Helix now needs real research time before the nest operation. During that
    // pause Mara follows a possible rogue-drone report on a Taco Beacon route.
    // Existing saves that already completed Field Samples receive the same lead.
    if(!flags.tacoBeaconFalseLeadRevision){
      if(flags.helix1Done&&!flags.nyxo1Done&&!this.state.mail.some(m=>m.id==='taco_beacon_offer_1')){
        flags.tacoBeaconOffer1=true;this.enqueueMail(this.storyOfferMail('taco_beacon_false_lead_1'))
      }
      flags.tacoBeaconFalseLeadRevision=1;
    }
    // The Taco Beacon introduction now deliberately chains Mara -> Nyxo before
    // the contract is prepared. Refresh an older stored offer so existing saves get
    // the same two-email briefing instead of launching the job directly from Mara.
    if(!flags.tacoBeaconBriefingRevision){
      if(!flags.nyxo1Done){
        const fresh=this.storyOfferMail('taco_beacon_false_lead_1'),i=this.state.mail.findIndex(m=>m.id==='taco_beacon_offer_1');
        if(i>=0&&fresh){fresh.read=!!this.state.mail[i].read;this.state.mail[i]=fresh}
        else if(flags.helix1Done&&fresh){flags.tacoBeaconOffer1=true;this.enqueueMail(fresh)}
      }
      flags.tacoBeaconBriefingRevision=1;
    }
    // Once the QuickBite false lead has been closed, Navira's tissue analysis is
    // ready. Existing saves that already completed Hot Delivery receive the same
    // Helix follow-up and can launch the authored nest operation from that email.
    if(!flags.helixNestStrikeRevision){
      if(flags.nyxo1Done&&!flags.helix2Done&&!this.state.mail.some(m=>m.id==='helix_nest_offer_2')){
        flags.helixNestOffer2=true;this.enqueueMail(this.storyOfferMail('helix_xeno_nest_2'))
      }
      flags.helixNestStrikeRevision=1;
    }
    // Nyxo's earlier asteroid job established him as a real logistics contact rather
    // than a one-off gag. Once Helix's nest operation is complete, a genuine routing
    // anomaly in QuickBite's network points X at the existing mined relay/beacon.
    if(!flags.quickbiteRouteAnomalyRevision){
      if(flags.helix2Done&&!flags.nyxo2Done&&!this.state.mail.some(m=>m.id==='quickbite_route_offer_2')){
        flags.quickbiteRouteOffer2=true;this.enqueueMail(this.storyOfferMail('quickbite_route_anomaly_2'))
      }
      flags.quickbiteRouteAnomalyRevision=1;
    }
    // Nest Strike now has Navira's debrief (surgical homing-organ extraction).
    // Saves that finished the nest before it existed receive it once.
    if(!flags.helixNestDebriefRevision){
      if(flags.helix2Done&&!this.state.mail.some(m=>m.id==='helix_nest_wait_2')){
        const debrief=globalThis.AgentXStoryContent.completionMail('helix_xeno_nest_2');
        if(debrief)this.enqueueMail(debrief)
      }
      flags.helixNestDebriefRevision=1;
    }
    // Mission 12 (final): saves that finished the carrier before the factory existed get Kudo's offer once.
    if(!flags.factoryMoonRevision){
      if(flags.mara3Done&&!flags.kudo3Done&&!this.state.mail.some(m=>m.id==='kudo_offer_3')){
        flags.kudoOffer3=true;this.enqueueMail(this.storyOfferMail('kudo_factory_3'))
      }
      flags.factoryMoonRevision=1;
    }
    // Mission 11: Mara pulls the threads together and sends X after the carrier.
    if(!flags.maraCarrierInterceptRevision){
      if(flags.nyxo2Done&&!flags.mara3Done&&!this.state.mail.some(m=>m.id==='mara_offer_3')){
        flags.maraOffer3=true;this.enqueueMail(this.storyOfferMail('mara_signal_3'))
      }
      flags.maraCarrierInterceptRevision=1;
    }
    if(this.state.completed>=2&&lvl>=2&&!flags.maraOffer1&&!flags.mara1Done){
      flags.maraOffer1=true;
      this.enqueueMail(this.storyOfferMail('mara_signal_1'))
    }
    this.evaluateFactionChains();
    this.evaluateLateGame();
    this.evaluateBulletin();
    this.evaluateBulletin1580();this.evaluateBulletin2030();this.evaluateBulletin2100();
    this.evaluateThreatAdvisories();
    this.evaluateStandingLetters();
    this.evaluateContactReactions();
    // Story mission 2 is handed out directly by Mara's completion mail for mission 1.
    // It deliberately does not also auto-enqueue here, which would duplicate the offer.
  }
  // v400 faction agent chains: each network's contact offers three personal missions,
  // gated by that network's standing and operator level. Step 3 earns the unique item.
  evaluateFactionChains(){
    const C=globalThis.AgentXFactionContent;if(!C)return;
    const flags=this.state.mailFlags,lvl=this.levelForXP();
    for(const chain of C.chains){
      for(const step of chain.steps){
        const k=step.flag;if(flags[k+'Done'])continue;if(flags[k+'Offer'])break;
        const rep=Number(this.factions[chain.faction]?.rep)||0;
        if(rep>=step.rep&&lvl>=step.level){
          const mail=this.storyOfferMail(step.id);
          if(mail){flags[k+'Offer']=true;this.enqueueMail(mail)}
        }
        break
      }
    }
    // v940: each contact's closing mission, after the capstone, at Trusted 80 and level 16.
    for(const e of C.epilogues||[]){
      const chain=C.chains.find(c=>c.faction===e.faction),cap=chain?.steps[2].flag;
      if(!cap||!flags[cap+'Done']||flags[e.flag+'Offer']||flags[e.flag+'Done'])continue;
      const rep=Number(this.factions[e.faction]?.rep)||0,since=(Number(this.state.completed)||0)-(Number(flags[cap+'CompletedAt'])||0);
      if(rep<e.rep||lvl<e.level||since<5)continue;
      const mail=this.storyOfferMail(e.id);if(mail){flags[e.flag+'Offer']=true;this.enqueueMail(mail)}
    }
    // v3078: Mara's Custodian hunt after the story (custodian-hunt.js)
    globalThis.AgentXCustodianHunt?.evaluate(this);
    this.evaluateFactionLore()
  }
  completeFactionEpilogue(m){
    const e=(globalThis.AgentXFactionContent?.epilogues||[]).find(x=>x.flag===m.storyFlag),flags=this.state.mailFlags;if(!e||flags[e.flag+'Done'])return;
    flags[e.flag+'Done']=true;flags[e.flag+'CompletedAt']=this.state.completed;
    const authored=globalThis.AgentXStoryContent.completionMail(e.id);if(authored)this.enqueueMail(authored);
    this.earnTitle(e.titleReward)
  }
  // v960: titles are collected, not overwritten. The newest becomes the one worn; the
  // Operator page lists every earned title and lets the player pick which to show.
  earnedTitles(){
    const list=Array.isArray(this.state.titles)?this.state.titles.slice():[];
    if(this.state.title&&!list.includes(this.state.title))list.unshift(this.state.title);
    return list
  }
  earnTitle(t){
    if(!t)return;const list=this.earnedTitles();if(!list.includes(t))list.push(t);
    this.state.titles=list;this.state.title=t;this.renderHeader?.()
  }
  // v700: personal letters from the five contacts as X gets to know them (faction-lore.js).
  // At most one per finished contract, the earliest-due first, so nothing arrives in a flood.
  evaluateFactionLore(){
    const C=globalThis.AgentXFactionContent,F=globalThis.AgentXFactionLore;if(!C||!F)return;
    const flags=this.state.mailFlags,completed=Number(this.state.completed)||0;
    if(Number.isFinite(flags.loreSentAt)&&completed<=flags.loreSentAt)return;
    // Mara's letters come first: each follows a story beat by one or two contracts.
    const M=F.MARA;if(M)for(let i=0;i<M.letters.length;i++){
      const l=M.letters[i],key=`maraLore${i+1}`;if(flags[key])continue;if(i>0&&!flags[`maraLore${i}`])break;
      if(!flags[l.after+'Done']||completed<(Number(flags[l.after+'CompletedAt'])||0)+l.gap)break;
      flags[key]=true;flags.loreSentAt=completed;
      this.enqueueMail({id:`lore_mara_${i+1}`,from:M.from,subject:l.subject,category:'story',priority:'normal',body:l.body.slice()});return
    }
    for(let i=0;i<4;i++)for(const chain of C.chains){
      const letter=F.LETTERS[chain.faction]?.[i],key=`${chain.faction}Lore${i+1}`;
      if(!letter||flags[key]||(i>0&&!flags[`${chain.faction}Lore${i}`]))continue;
      if(!F.due(i,{rep:Number(this.factions[chain.faction]?.rep)||0,flags,chain,completed}))continue;
      flags[key]=true;flags.loreSentAt=completed;
      this.enqueueMail({id:`lore_${chain.faction}_${i+1}`,from:chain.from,subject:letter.subject,category:'story',priority:'normal',body:letter.body.slice()});
      return
    }
  }
  // v1490: a contact's note the first time X meets something new (faction-lore.js REACTIONS).
  evaluateContactReactions(){
    const R=globalThis.AgentXFactionLore?.REACTIONS,C=globalThis.AgentXFactionContent;if(!R||!C)return;
    const flags=this.state.mailFlags,completed=Number(this.state.completed)||0;
    if(flags.loreSentAt===completed||flags.reactSentAt===completed)return;
    const st=this.stats(),byFaction=st.contracts?.byFaction||{},ctx={flags,seen:this.state.seenProfiles||{},stats:st};
    for(const r of R){
      const key=`react_${r.id}`;if(flags[key]||!(byFaction[r.faction]>0)||!r.when(ctx))continue;
      const chain=C.chains.find(c=>c.faction===r.faction);if(!chain)continue;
      flags[key]=true;flags.reactSentAt=completed;
      this.enqueueMail({id:`react_${r.id}`,from:chain.from,subject:r.letter.subject,category:'story',priority:'normal',body:r.letter.body.slice()});
      return
    }
  }
  // v450 late game: one notice per level unlock, and the Black Contract series.
  // v610: a save with progress from before tonight's additions gets one short bulletin
  // naming what is new. Fresh accounts never see it (the welcome mail covers them).
  // v840: one letter when a network turns Hostile, and one when that is repaired.
  evaluateStandingLetters(){
    const C=globalThis.AgentXFactionContent,S=globalThis.AgentXFactionLore?.STANDING;if(!C||!S)return;
    const flags=this.state.mailFlags;
    for(const chain of C.chains){
      const id=chain.faction,letters=S[id],rep=Number(this.factions[id]?.rep)||0;if(!letters)continue;
      if(rep<-55&&!flags[`${id}HostileLetter`]){
        flags[`${id}HostileLetter`]=true;
        this.enqueueMail({id:`standing_${id}_hostile`,from:chain.from,subject:letters.hostile.subject,category:'story',priority:'high',body:letters.hostile.body.slice()})
      }else if(rep>=-20&&flags[`${id}HostileLetter`]&&!flags[`${id}RepairedLetter`]){
        flags[`${id}RepairedLetter`]=true;
        this.enqueueMail({id:`standing_${id}_repaired`,from:chain.from,subject:letters.repaired.subject,category:'story',priority:'normal',body:letters.repaired.body.slice()})
      }
    }
  }
  // v720: a one-off VOX advisory the first time X meets a new threat class.
  evaluateThreatAdvisories(){
    const flags=this.state.mailFlags,seen=this.state.seenProfiles||{};
    if(seen.hijacked&&!flags.advisoryHijacked){
      flags.advisoryHijacked=true;
      this.enqueueMail({id:'advisory_hijacked',from:'VOX Operator Records',subject:'Threat advisory: hijacked military drones',category:'system',priority:'normal',
        body:['You have now met hijacked military drones. They show orange on the scope.',
          'These are Partition War hulls stolen and re-tasked by criminal crews. Their wartime loyalty was built to survive capture, so it cannot be wiped cleanly, only overruled.',
          'The two sets of orders fight. Expect a drone to stall its guns for a moment in a loyalty conflict, and expect the others to falter when one is destroyed. Use the gap.',
          'Their hulls are tougher than pirate craft. Bounties are paid as normal.']})
    }
  }
  evaluateBulletin(){
    const flags=this.state.mailFlags;if(flags.bulletinV610)return;
    flags.bulletinV610=true;if(!(Number(this.state.completed)>0))return;
    this.enqueueMail({id:'bulletin_v610',from:'VOX Operator Records',subject:'Operator bulletin: expanded contractor services',category:'system',priority:'normal',
      body:['VOX has expanded contractor services. In short:',
        'Agent missions. Each network contact now has three personal missions for operators with good standing. The third earns registered hardware that is never sold and always recovered.',
        'Route encounters. Board jobs can meet pirates, rogue drones or bounty hunters on the way. Every confirmed kill pays a bounty.',
        'Diversions. Distress beacons, derelicts and civilians under attack may appear off the route. Investigate or carry on.',
        'Market. Scatter Emitters and Rail Drivers now sit beside the Pulse Laser. Contract details say what weapon grade a job expects.',
        'New work on the board. Bunker raids, groundside pickups, wreck recovery, station defence and, for experienced operators, nest clearance. After the VOX story, factory strikes.',
        'New threats. Hijacked military drones, whose old loyalty keeps fighting their new orders, and named pirate and mercenary aces with large bounties.',
        'New worlds. The ground matches the planet you saw from orbit, and planets come ringed, banded or cratered.',
        'Your contacts. Each network contact, and Mara, will write to you personally as you get to know them.',
        'Veterans. Elite contracts from level 15, Black Contracts once the VOX story is finished, and a fourth skill row.',
        'Records. Settings now has Save to file, to back up a campaign or move it to another browser or address.',
        'The operator guide (the ? tab) has the detail.'],
      actions:[{type:'panel',panel:'guide',label:'OPEN OPERATOR GUIDE'}]})
  }
  // v1590: one short note for a save that was already under way when the ghost
  // constructs, volcanic worlds and the new land work arrived. New saves never see it.
  // v2030: one notice to an existing save about the night run's content (10 to 11 Nov).
  evaluateBulletin2030(){
    const flags=this.state.mailFlags;if(flags.bulletinV2030)return;
    // v2100: one bulletin, not two, for a save that had neither: the newest jobs ride along.
    flags.bulletinV2030=true;flags.bulletinV2100=true;if(!(Number(this.state.completed)>0))return;
    this.enqueueMail({id:'bulletin_v2030',from:'VOX Operator Records',subject:'Operator bulletin: escorts, moons and mines',category:'system',priority:'normal',
      body:['More new on the routes. In short:',
        'Convoy escorts. Free Traders, QuickBite and OSD hire escorts for slow freighters crossing pirate lanes. Raiders go for the freighter until you give them a reason not to.',
        'Core samples. Moon work for Helix and the Free Traders: dive low across marked craters to take cores. The sampler only reaches from low down.',
        'Minelayers. Some pirate and mercenary crews seed proximity mines. Kill the layer first. Sometimes you meet a crew in the middle of seeding a lane.',
        'Asteroid clearance is no longer always quiet. Whoever is hiding in the field may come out once you start shooting.',
        'Black Contracts. A tenth set piece, the Last Convoy.',
        'Customs runs. The Red Jackal Combine now has a job of its own: carry cargo through a Customs scanner picket, crossing each ring in a dark gap between its turning arms. Get scanned and the interceptors follow.',
        'Cargo spills. So do the Free Traders. Pick up the cases a crippled hauler spilled, three at a time, and fly them back to her before pirate scavengers take them.',
        'Your contacts now talk about the job in hand more often, and their files on the Networks page record more of what they have told you.',
        'The operator guide (the ? tab) has the detail.'],
      actions:[{type:'panel',panel:'guide',label:'OPEN OPERATOR GUIDE'}]})
  }
  // v2100: for saves that already had the v2030 bulletin, the two network jobs added since.
  evaluateBulletin2100(){
    const flags=this.state.mailFlags;if(flags.bulletinV2100)return;
    flags.bulletinV2100=true;if(!(Number(this.state.completed)>0))return;
    this.enqueueMail({id:'bulletin_v2100',from:'VOX Operator Records',subject:'Operator bulletin: two network jobs',category:'system',priority:'normal',
      body:['Two networks have new work of their own on the board.',
        'Customs runs. The Red Jackal Combine now has a job of its own: carry cargo through a Customs scanner picket, crossing each ring in a dark gap between its turning arms. Get scanned and the interceptors follow.',
        'Cargo spills. So do the Free Traders. Pick up the cases a crippled hauler spilled, three at a time, and fly them back to her before pirate scavengers take them.',
        'The operator guide (the ? tab) has the detail.'],
      actions:[{type:'panel',panel:'guide',label:'OPEN OPERATOR GUIDE'}]})
  }
  evaluateBulletin1580(){
    const flags=this.state.mailFlags;if(flags.bulletinV1580)return;
    flags.bulletinV1580=true;if(!(Number(this.state.completed)>0))return;
    this.enqueueMail({id:'bulletin_v1580',from:'VOX Operator Records',subject:'Operator bulletin: new on the routes',category:'system',priority:'normal',
      body:['New on the routes since your last bulletin. In short:',
        'Ghost constructs. Partition War lattices that lie in old wreck fields looking like debris, and gather into weapons when something passes. They are only solid while formed. Their jammers stop missile locks.',
        'Dormant lattices. Some sleep across the route. Pass quietly, or wake one and clear it for OSD.',
        'More diversions. Fights already in progress, old minefields, and xeno migrations that Helix wants scanned and not shot.',
        'New worlds. Some orange worlds are still volcanic, and moons are pocked with craters.',
        'New land work. Vent Surveys on volcanic worlds, and Crash Recoveries for the flight recorders of downed craft.',
        'On the plains. Crash sites worth a pass, storms and ash falls, and roads into town.',
        'Black Contracts. A new set piece, the Lattice Node.',
        'The operator guide (the ? tab) has the detail.'],
      actions:[{type:'panel',panel:'guide',label:'OPEN OPERATOR GUIDE'}]})
  }
  evaluateLateGame(){
    const E=globalThis.AgentXEndgame;if(!E)return;
    const flags=this.state.mailFlags,lvl=this.levelForXP();
    if(!flags.shelfIntro&&this.marketAccessTier()>=3){
      flags.shelfIntro=true;
      this.enqueueMail({id:'market_shelf_intro',from:'VOX Market Desk',subject:'How the market stocks Military grade and up',category:'system',priority:'normal',
        body:['Military, Experimental and Partition hardware is not all kept in stock. The market holds a shelf of five pieces, and the shelf changes after every two completed contracts.',
          'Anything open to you that is not on the shelf can be ordered. You pay up front and it arrives after two more completed contracts. One order at a time, and you can cancel for a full refund.',
          'Your contacts may also offer you pieces after you work for them, cheaper than the market and with no wait.',
          'Consumables of every open grade stay in stock.'],actions:[{type:'panel',panel:'shop',label:'OPEN MARKET'}]})
    }
    for(const u of E.LEVEL_UNLOCKS){
      if(lvl<u.level||flags[`levelUnlock${u.level}`])continue;
      flags[`levelUnlock${u.level}`]=true;
      this.enqueueMail({id:`level_unlock_${u.level}`,from:'VOX Operator Records',subject:u.subject,category:'system',priority:'normal',body:u.body.slice()})
    }
    if(!flags.kudo3Done||lvl<E.BLACK_LEVEL||flags.blackOfferOpen)return;
    if(Number.isFinite(flags.blackNextAt)&&this.state.completed<flags.blackNextAt)return;
    const threat=(Number(flags.blackThreat)||0)+1,c=E.blackContract(threat);
    flags.blackOfferOpen=true;this.enqueueMail(E.offerMail(c,threat===1))
  }
  completeFactionStep(m){
    const C=globalThis.AgentXFactionContent,step=C?.step(m.storyContractId),flags=this.state.mailFlags;if(!step||flags[step.flag+'Done'])return;
    flags[step.flag+'Done']=true;flags[step.flag+'CompletedAt']=this.state.completed;
    const authored=globalThis.AgentXStoryContent.completionMail(step.id);if(authored)this.enqueueMail(authored);
    if(step.reward&&!flags[step.flag+'Reward']){
      flags[step.flag+'Reward']=true;this.addStock(step.reward,1);
      const item=this.items[step.reward];if(item)this.enqueueMail({id:`reward_${step.reward}`,from:'VOX Stores · Contractor Services',subject:`Registered to your account: ${item.name}`,category:'gift',priority:'high',
        body:[`${item.name} has been registered to Agent X and placed in your stores.`,item.note,'Faction-registered hardware is never sold and is always recovered if a drone is lost. Fit it in the Drone bay.']})
    }
    this.evaluateFactionChains()
  }
  handleStoryCompletion(m){
    if(!m?.storyFlag)return;
    if(m.factionChain)return this.completeFactionStep(m);
    if(m.factionEpilogue)return this.completeFactionEpilogue(m);
    if(m.voxHunt)return globalThis.AgentXCustodianHunt?.complete(this,m);
    const flags=this.state.mailFlags;
    if(m.storyFlag==='mara1'&&!flags.mara1Done){
      flags.mara1Done=true;flags.mara1CompletedAt=this.state.completed;
      flags.maraOffer2=true;
      const authored=globalThis.AgentXStoryContent.completionMail('mara_signal_1');
      if(authored)this.enqueueMail(authored)
    }
    if(m.storyFlag==='mara2'&&!flags.mara2Done){
      flags.mara2Done=true;flags.mara2CompletedAt=this.state.completed;flags.kudoOffer1=true;flags.voxStoryKudoHandoffRevision=1;
      this.enqueueMail(globalThis.AgentXStoryContent.completionMail('mara_signal_2'));
      this.enqueueMail(this.storyOfferMail('kudo_defence_1'))
    }
    if(m.storyFlag==='kudo1'&&!flags.kudo1Done){
      flags.kudo1Done=true;flags.kudo1CompletedAt=this.state.completed;flags.kudoOffer2=true;flags.voxStoryKudoBunkerRevision=1;
      this.enqueueMail(this.storyOfferMail('kudo_bunker_2'))
    }
    if(m.storyFlag==='kudo2'&&!flags.kudo2Done){
      flags.kudo2Done=true;flags.kudo2CompletedAt=this.state.completed;flags.corvellaOffer1=true;flags.freeTraderManifestRevision=1;
      this.enqueueMail(globalThis.AgentXStoryContent.completionMail('kudo_bunker_2'));
      this.enqueueMail(this.storyOfferMail('corvella_manifest_1'))
    }
    if(m.storyFlag==='corvella1'&&!flags.corvella1Done){
      flags.corvella1Done=true;flags.corvella1CompletedAt=this.state.completed;flags.cassianOffer1=true;flags.cassianFavourRevision=1;
      const authored=globalThis.AgentXStoryContent.completionMail('corvella_manifest_1');
      if(authored)this.enqueueMail(authored);
      this.enqueueMail({
        id:'mara_manifest_1',from:'Mara Venn · Contractor Services, VOX',subject:'Off the books',category:'story',priority:'high',
        body:[
          'Corvella sent me the recorder extract. The carrier made an undeclared transfer during the diversion. Part of the cargo left the ship there and vanished from the legitimate freight system.',
          'VOX can follow paperwork. There is no paperwork after that point.',
          'I need someone who works comfortably without it. Cassian Erivan-Snade has agreed to look. “Agreed” may be generous. He knows you are coming and will almost certainly want something first.',
          'Do the minimum necessary. I want his information, not a Red Jackal apprenticeship.'
        ]
      });
      this.enqueueMail(this.storyOfferMail('cassian_favour_1'))
    }
    if(m.storyFlag==='cassian1'&&!flags.cassian1Done){
      flags.cassian1Done=true;flags.cassian1CompletedAt=this.state.completed;flags.helixOffer1=true;flags.helixFieldSamplesRevision=1;
      const authored=globalThis.AgentXStoryContent.completionMail('cassian_favour_1');
      if(authored)this.enqueueMail(authored);
      this.enqueueMail({
        id:'mara_xeno_1',from:'Mara Venn · Contractor Services, VOX',subject:'Biological lead',category:'story',priority:'high',
        body:[
          'Cassian found the biological-containment shipment. That is the first part of his trace I cannot use without specialist help.',
          'I sent the details to Navira Derris at Helix. She wants fresh xeno material before she tells me what the equipment may have been intended for.',
          'There is a station under xeno attack in the same broad region. Navira thinks it gives us a cleaner sample than deliberately provoking a nest.',
          'She will brief you directly.'
        ]
      });
      this.enqueueMail(this.storyOfferMail('helix_xeno_samples_1'))
    }
    if(m.storyFlag==='helix1'&&!flags.helix1Done){
      flags.helix1Done=true;flags.helix1CompletedAt=this.state.completed;flags.tacoBeaconOffer1=true;flags.tacoBeaconFalseLeadRevision=1;
      this.enqueueMail(this.storyOfferMail('taco_beacon_false_lead_1'))
    }
    if(m.storyFlag==='nyxo1'&&!flags.nyxo1Done){
      flags.nyxo1Done=true;flags.nyxo1CompletedAt=this.state.completed;flags.helixNestOffer2=true;flags.helixNestStrikeRevision=1;
      const authored=globalThis.AgentXStoryContent.completionMail('taco_beacon_false_lead_1');
      if(authored)this.enqueueMail(authored);
      this.enqueueMail(this.storyOfferMail('helix_xeno_nest_2'))
    }
    if(m.storyFlag==='helix2'&&!flags.helix2Done){
      flags.helix2Done=true;flags.helix2CompletedAt=this.state.completed;flags.quickbiteRouteOffer2=true;flags.quickbiteRouteAnomalyRevision=1;flags.helixNestDebriefRevision=1;
      const debrief=globalThis.AgentXStoryContent.completionMail('helix_xeno_nest_2');
      if(debrief)this.enqueueMail(debrief);
      this.enqueueMail(this.storyOfferMail('quickbite_route_anomaly_2'))
    }
    if(m.storyFlag==='nyxo2'&&!flags.nyxo2Done){
      flags.nyxo2Done=true;flags.nyxo2CompletedAt=this.state.completed;flags.maraOffer3=true;flags.maraCarrierInterceptRevision=1;
      const authored=globalThis.AgentXStoryContent.completionMail('quickbite_route_anomaly_2');
      if(authored)this.enqueueMail(authored);
      this.enqueueMail(this.storyOfferMail('mara_signal_3'))
    }
    if(m.storyFlag==='mara3'&&!flags.mara3Done){
      flags.mara3Done=true;flags.mara3CompletedAt=this.state.completed;
      const authored=globalThis.AgentXStoryContent.completionMail('mara_signal_3');
      if(authored)this.enqueueMail(authored);
      // Mission 12 (final): Kudo's strike order follows Mara's "We found the factory".
      flags.kudoOffer3=true;flags.factoryMoonRevision=1;this.enqueueMail(this.storyOfferMail('kudo_factory_3'))
    }
    if(m.storyFlag==='kudo3'&&!flags.kudo3Done){
      flags.kudo3Done=true;flags.kudo3CompletedAt=this.state.completed;
      const authored=globalThis.AgentXStoryContent.completionMail('kudo_factory_3');
      if(authored)this.enqueueMail(authored);
      // Story reward (Dave): a standing boost with every network and a nominal title.
      for(const f of Object.values(this.factions))this.applyRep(f.id,15);
      this.earnTitle('Moonbreaker');
      const epilogue=globalThis.AgentXStoryContent.epilogueMail?.('kudo_factory_3');
      if(epilogue)this.enqueueMail(epilogue);
      flags.voxNextAt=this.state.completed+2
    }
  }
  queueContractMail(m,repGain){
    const f=this.factions[m?.faction];if(!f||m.private)return;
    const template=m?.templateId?this.missionTemplate(m.templateId):null,pack=template?.presentation?.[m.faction]||null;
    if(template&&pack){
      const encounter=this.missionEncounterTag(m),completionSeed=this.hashText(`${m.id}|template-complete`),subjectCount=Math.max(1,pack.completionSubjects?.length||0),bodyCount=Math.max(1,pack.completionBodies?.length||0),encounterCount=Math.max(1,pack.encounterAcknowledgements?.[encounter]?.length||0);
      this.enqueueMail({
        id:`complete_${this.state.completed}_${m.id}`,templateId:'mission_template_complete_v1',
        vars:{missionTemplateId:m.templateId,setting:m.setting||'',faction:m.faction,title:m.title,cargo:m.cargo||'',destination:m.destination||'',target:m.targetGroup||'',motive:m.motive||'',situation:m.situation||'',credits:m.pay,repGain,encounter,subjectVariant:completionSeed%subjectCount,bodyVariant:Math.floor(completionSeed/7)%bodyCount,encounterVariant:Math.floor(completionSeed/13)%encounterCount},
        category:'faction',priority:encounter?'normal':'low'
      });
      const personal=pack.personalFollowUp||{},encounterFollowups=Array.isArray(personal.encounterBodies?.[encounter])?personal.encounterBodies[encounter]:[],followups=encounterFollowups.length?encounterFollowups:(Array.isArray(personal.bodies)?personal.bodies:(Array.isArray(pack.personalFollowups)?pack.personalFollowups:[]));
      const baseChance=Math.max(0,Math.min(1,Number(personal.chance??pack.personalChance)||0)),personalChance=encounter?Math.max(baseChance,Math.max(0,Math.min(1,Number(personal.encounterChance)||0))):baseChance,minRisk=Math.max(1,Number(personal.minRisk)||5),encounterMinRisk=Math.max(1,Number(personal.encounterMinRisk)||1);
      const forceFollowUp=!!m.devForceFollowUp;
      if(followups.length&&(forceFollowUp||((m.risk||1)>=(encounter?encounterMinRisk:minRisk)&&Math.random()<personalChance))){
        const contact=this.contactFromId(personal.contactId||pack.contactId)||this.contactForMission(m),personalSeed=this.hashText(`${m.id}|template-personal|${encounter}`),subjectCount=Math.max(1,personal.subjects?.length||0);
        this.enqueueMail({
          id:`personal_${this.state.completed}_${m.id}`,templateId:'mission_template_personal_v1',
          vars:{missionTemplateId:m.templateId,setting:m.setting||'',contactId:contact?.id||'',faction:m.faction,title:m.title,cargo:m.cargo||'',destination:m.destination||'',target:m.targetGroup||'',motive:m.motive||'',situation:m.situation||'',credits:m.pay,repGain,encounter,subjectVariant:personalSeed%subjectCount,bodyVariant:Math.floor(personalSeed/7)%followups.length},
          category:'faction',priority:'normal'
        })
      }
      return
    }
    const contact=this.contactForMission(m),encounter=this.missionEncounterTag(m),variant=this.hashText(`${m.id}|complete`)%3;
    this.enqueueMail({
      id:`complete_${this.state.completed}_${m.id}`,
      templateId:m.faction==='quickbite'?'quickbite_complete_v1':'contract_complete_v1',
      vars:{contactId:contact?.id||'',faction:m.faction,title:m.title,repGain,encounter,variant},
      category:'faction',priority:encounter?'normal':'low'
    })
  }
  // v307: a failed/abandoned story job stays open; the agent sends one short
  // in-voice line explaining why, with the same accept button. Older retry
  // notes for the same job are replaced, so the inbox never piles up.
  queueStoryRetryMail(m,outcome='failed'){
    const id=m?.storyContractId;if(!id||m.devTest||m.devTemplateTest||m.training)return false;
    const key=`${id}Retries`,n=(Number(this.state.mailFlags[key])||0)+1;this.state.mailFlags[key]=n;
    this.state.mail=this.state.mail.filter(x=>!String(x.id).startsWith(`${id}_retry_`));
    const mail=globalThis.AgentXStoryContent?.retryMail?.(id,outcome,n);
    return mail?this.enqueueMail(mail):false
  }
  queueContractFailureMail(m,outcome='failed',reason=''){
    const f=this.factions[m?.faction];if(!f||m.private)return;
    const template=m?.templateId?this.missionTemplate(m.templateId):null,pack=template?.presentation?.[m.faction]||null;
    if(!template||!pack)return;
    const abandoned=outcome==='abandoned',reaction=abandoned?(pack.abandonMail||{}):(pack.failureMail||{}),bodies=Array.isArray(reaction.bodies)?reaction.bodies:[],civilian=this.templateCivilianSettlement(m);
    if(!bodies.length)return;
    const contact=this.contactFromId(reaction.contactId||pack.contactId)||this.contactForMission(m),seed=this.hashText(`${m.id}|template-${abandoned?'abandoned':'failed'}`),subjects=Array.isArray(reaction.subjects)?reaction.subjects:[];
    this.enqueueMail({
      id:`${abandoned?'abandon':'failed'}_${this.state.failed}_${m.id}`,
      templateId:'mission_template_failure_v1',
      vars:{missionTemplateId:m.templateId,setting:m.setting||'',contactId:contact?.id||'',faction:m.faction,title:m.title,cargo:m.cargo||'',destination:m.destination||'',target:m.targetGroup||'',motive:m.motive||'',situation:m.situation||'',reason:String(reason||''),outcome:abandoned?'abandoned':'failed',subjectVariant:seed%Math.max(1,subjects.length),bodyVariant:Math.floor(seed/7)%bodies.length,civilianIncidents:civilian?.incidents||0,civilianAssaults:civilian?.assaults||0,civilianCollisions:civilian?.collisions||0,civilianVariant:Math.floor(seed/13)},
      category:'faction',priority:'normal'
    })
  }
  queueTemplateCivilianIncidentMail(m,settlement,actualPay){
    const template=m?.templateId?this.missionTemplate(m.templateId):null,pack=template?.presentation?.[m?.faction]||null,reaction=pack?.civilianTrafficMail||null;
    if(!template||!pack||!reaction||!(settlement?.incidents>0))return false;
    const contact=this.contactFromId(reaction.contactId||pack.contactId)||this.contactForMission(m),assault=settlement.assaults>0,subjects=assault?(reaction.assaultSubjects||reaction.subjects||[]):(reaction.incidentSubjects||reaction.subjects||[]),bodies=assault?(reaction.assaultBodies||reaction.bodies||[]):(reaction.incidentBodies||reaction.bodies||[]);
    if(!bodies.length)return false;
    const seed=this.hashText(`${m.id}|civilian-traffic|${settlement.assaults}|${settlement.collisions}`);
    this.enqueueMail({
      id:`civilian_${this.state.completed}_${m.id}`,templateId:'mission_template_civilian_v1',
      vars:{missionTemplateId:m.templateId,setting:m.setting||'',contactId:contact?.id||'',faction:m.faction,cargo:m.cargo||'',destination:m.destination||'',credits:actualPay,fullCredits:m.pay,incidents:settlement.incidents,assaults:settlement.assaults,collisions:settlement.collisions,subjectVariant:seed%Math.max(1,subjects.length),bodyVariant:Math.floor(seed/7)%bodies.length},
      category:'faction',priority:'high'
    });
    return true
  }
  queueJackalCivilianIncidentMail(m,settlement,actualPay){
    const n=Math.max(1,settlement?.incidents|0),full=Number(m?.pay)||0;
    let subject='Keep it quiet',body=[];
    if(n===1){
      subject='You brought heat onto the route';
      body=[
        'One civilian incident on a quiet delivery is one too many. That kind of attention gets routes watched and doors closed.',
        `We cut the settlement from CR ${full.toLocaleString()} to CR ${actualPay.toLocaleString()}. Do cleaner work next time.`,
        'There will be no courtesy bonus on this run.'
      ]
    }else if(n===2){
      subject='Too much heat';
      body=[
        'Two civilian incidents on one delivery is not subtle. We had to spend contacts cooling the route down after you left.',
        `Your CR ${full.toLocaleString()} contract has been cut to CR ${actualPay.toLocaleString()}.`,
        'No bonus. No gift. Next time keep the traffic out of your guns and your flight path.'
      ]
    }else{
      subject='No payment. You made a mess.';
      body=[
        `${n} civilian incidents turned a discreet delivery into exactly the sort of public spectacle we paid you to avoid.`,
        `The CR ${full.toLocaleString()} settlement has been cancelled. We are not paying for a job that brings that much heat onto a Jackal route.`,
        'If you want future work, learn the difference between customs and civilians.'
      ]
    }
    this.enqueueMail({id:`jackal_heat_${this.state.completed}_${m.id}`,from:'Red Jackal Combine · Route Handler',subject,category:'network',priority:'normal',body})
  }
  maybeQueueFactionGift(m){
    const f=this.factions[m?.faction];if(!f||m.private)return;
    const encounter=this.missionEncounterTag(m),chance=encounter?0.58:0.28;
    if(Math.random()>=chance)return;
    const contact=this.contactForMission(m),roll=Math.random(),id=`gift_${this.state.completed}_${m.id}`,variant=this.hashText(id);
    if(roll<.40){
      const amount=Math.round((125+Math.min(6,m.risk||1)*55+Math.random()*150+(encounter?175:0))/25)*25;
      this.enqueueMail({id,templateId:'gift_credits_v1',vars:{contactId:contact?.id||'',faction:m.faction,title:m.title,encounter,amount,variant},category:'gift',priority:'normal',reward:{type:'credits',amount}})
    }else if(roll<.75){
      const tier=this.marketAccessTier()>=2&&Math.random()>.55?2:1;
      const choices=tier===2?['shieldBooster2','homingMissile2']:['shieldBooster','homingMissile'];
      const itemId=choices[(Math.random()*choices.length)|0];
      this.enqueueMail({id,templateId:'gift_item_v1',vars:{contactId:contact?.id||'',faction:m.faction,title:m.title,encounter,itemId,variant},category:'gift',priority:'normal',reward:{type:'item',itemId,count:1}})
    }else{
      const candidates=this.shop.filter(it=>it.slot==='internal'&&this.productAccess(it).ok&&it.tier<=Math.max(1,this.normalMarketTier()));
      const item=candidates[(Math.random()*candidates.length)|0]||this.items.shieldExtender;
      this.enqueueMail({id,templateId:'gift_discount_v1',vars:{contactId:contact?.id||'',faction:m.faction,title:m.title,encounter,itemId:item.id,percent:.10,variant},category:'gift',priority:'normal',reward:{type:'discount',itemId:item.id,percent:.10,uses:1}})
    }
  }
  // ---------- After the story (Dave): Mara keeps in touch ----------
  // Every few completed contracts she sends either an off-board VOX contract that pays
  // well above the board, or a gift from VOX stores. The story is over; the job is not.
  maybeQueueVoxFollowUp(m){
    const flags=this.state.mailFlags;
    if(m?.voxMailId){const mail=this.state.mail.find(x=>x.id===m.voxMailId);if(mail)mail.contractDone=true}
    if(m?.blackContract){
      // v2030: a convoy lost on the way is no Black Contract done. The same one comes back.
      if((m.diversions||[]).some(d=>d.main&&d.outcome==='lost')){flags.blackOfferOpen=false;flags.blackNextAt=this.state.completed+2;return}
      // The next Black Contract arrives after two more jobs, one threat level higher.
      flags.blackThreat=Math.max(Number(flags.blackThreat)||0,Number(m.threat)||1);flags.blackOfferOpen=false;flags.blackNextAt=this.state.completed+2;
      this.stats().blackDone=(this.stats().blackDone||0)+1;this.checkAchievements();return
    }
    if(!flags.kudo3Done||m?.storyFlag==='kudo3')return;
    if(!Number.isFinite(flags.voxNextAt))flags.voxNextAt=this.state.completed+2;
    if(this.state.completed<flags.voxNextAt)return;
    flags.voxNextAt=this.state.completed+2+((Math.random()*3)|0);
    if(Math.random()<.55)this.queueVoxContractMail();else this.queueVoxGiftMail()
  }
  voxPick(a){return a[(Math.random()*a.length)|0]}
  // v1000: the Guide's codex. Entries unlock as the player meets each thing in play.
  renderCodex(){
    const host=typeof document!=='undefined'&&document.getElementById('guideCodex'),X=globalThis.AgentXCodex;if(!host||!X)return;
    const st=this.stats(),ctx={flags:this.state.mailFlags||{},seen:this.state.seenProfiles||{},stats:st,byFaction:st.contracts?.byFaction||{}};
    const esc=t=>this.escapeHtml(String(t));let open=0;
    const rows=X.ENTRIES.map(e=>{let ok=false;try{ok=!!e.unlocked(ctx)}catch(_){}if(ok)open++;
      return ok?`<div class="codexEntry"><b>${esc(e.title)}</b><p>${esc(e.body)}</p></div>`:`<div class="codexEntry locked"><b>Unknown entry</b><p>Not yet encountered.</p></div>`});
    host.innerHTML=`<p>What VOX has on file. ${open} of ${X.ENTRIES.length} entries open. New entries open as you meet each thing in the field.</p>`+rows.join('')
  }
  // v930: a VOX Wire news digest every five to seven contracts. Reactive headlines
  // (things the player has done) go first; the general pool refills once all are read.
  maybeQueueVoxWire(){
    const W=globalThis.AgentXVoxWire;if(!W)return;
    const flags=this.state.mailFlags,done=Number(this.state.completed)||0;
    if(!Number.isFinite(flags.wireNextAt)){flags.wireNextAt=done+3;return}
    if(done<flags.wireNextAt)return;
    const seen=new Set(Array.isArray(this.state.wireSeen)?this.state.wireSeen:[]);
    const ctx={flags,stats:this.stats(),bt:this.stats().contracts.byTemplate||{},state:this.state,level:this.levelForXP()};
    const ready=h=>!seen.has(h.id)&&(!h.when||h.when(ctx));
    let pick=W.HEADLINES.filter(h=>h.when&&ready(h));
    let general=W.HEADLINES.filter(h=>!h.when&&ready(h));
    if(!general.length){for(const h of W.HEADLINES)if(!h.when)seen.delete(h.id);general=W.HEADLINES.filter(h=>!h.when)}
    general=general.sort(()=>Math.random()-.5);
    pick=pick.slice(0,2).concat(general).slice(0,3);if(!pick.length)return;
    for(const h of pick)seen.add(h.id);this.state.wireSeen=[...seen];
    const n=flags.wireSeq=(flags.wireSeq||0)+1;flags.wireNextAt=done+5+((Math.random()*3)|0);
    this.enqueueMail({id:`vox_wire_${n}`,from:'VOX Wire',subject:'VOX Wire news digest',category:'network',priority:'low',body:pick.map(h=>h.text)})
  }
  // v890: personal favours. Once a network's capstone is done, its contact sends one of
  // their own board jobs every five to eight contracts, at 1.6x pay and 1.3x XP, with an
  // opening line in voice. One open favour per contact; completing it clears the slot.
  // v3006 (Dave: I'm accumulating far too many contact actions. I never need to use the job
  // board). Personal offers (contact favours and Mara's VOX contracts) arrived faster than
  // anyone could fly them and never went away. Now at most MAX_CONTACT_OFFERS are open at a
  // time (no new one is sent while the cap is full), and one left untaken for OFFER_LAPSE_JOBS
  // jobs lapses. Story offers and Black Contracts are not touched, and neither is an offer
  // that is prepared or in flight.
  get MAX_CONTACT_OFFERS(){return 2}
  get OFFER_LAPSE_JOBS(){return 8}
  openContactOffers(){
    return (this.state.mail||[]).filter(m=>m.contract?.voxContract&&!m.contract.blackContract&&!m.contractDone&&!m.lapsed&&m.action?.type==='vox')
  }
  pruneContactOffers(){
    const done=Number(this.state.completed)||0,busy=id=>this.currentMission?.voxMailId===id||this.pendingMission?.voxMailId===id;
    const open=this.openContactOffers().sort((a,b)=>b.seq-a.seq);let changed=false;
    open.forEach((m,i)=>{
      if(!Number.isFinite(m.arrivedAt)){m.arrivedAt=done;changed=true}
      if(busy(m.id))return;
      if(i<this.MAX_CONTACT_OFFERS&&done-m.arrivedAt<this.OFFER_LAPSE_JOBS)return;
      m.lapsed=true;m.action=null;m.read=true;changed=true;
      if(Array.isArray(m.body))m.body.push('This offer has lapsed. The client found someone else.');
      const f=m.contract.favourFaction;if(f&&this.state.mailFlags){this.state.mailFlags[`${f}FavourOpen`]=false;this.state.mailFlags[`${f}FavourNextAt`]=done+5+((Math.random()*4)|0)}
    });
    if(changed){this.save();this.updateMailBadge?.()}
  }
  maybeQueueFavour(m){
    const C=globalThis.AgentXFactionContent,F=globalThis.AgentXFactionLore?.FAVOURS;if(!C||!F)return;
    const flags=this.state.mailFlags,done=Number(this.state.completed)||0;
    if(m?.favourFaction)flags[`${m.favourFaction}FavourOpen`]=false;
    for(const chain of C.chains){
      const f=chain.faction,cap=chain.steps[2].flag,key=`${f}FavourNextAt`;
      if(!flags[cap+'Done']||flags[`${f}FavourOpen`]||!F[f])continue;
      if(!Number.isFinite(flags[key]))flags[key]=(Number(flags[cap+'CompletedAt'])||done)+4;
      if(done<flags[key])continue;
      if(this.queueFavourMail(chain)){flags[`${f}FavourOpen`]=true;flags[key]=done+5+((Math.random()*4)|0);return}
    }
  }
  queueFavourMail(chain){
    if(this.openContactOffers().length>=this.MAX_CONTACT_OFFERS)return false;
    const f=chain.faction,templates=this.eligibleMissionTemplates().filter(t=>(t.allowedFactions||[]).includes(f)&&t.presentation?.[f]&&!t.board?.major);
    if(!templates.length)return false;
    const c=this.makeTemplateContract(templates[(Math.random()*templates.length)|0],0,{faction:f});if(!c)return false;
    const flags=this.state.mailFlags,n=flags.favourSeq=(flags.favourSeq||0)+1;
    Object.assign(c,{id:`favour_${f}_${n}_${Date.now().toString(36)}`,private:true,voxContract:true,favourFaction:f,
      pay:Math.round(c.pay*1.6/50)*50,xp:Math.round(c.xp*1.3)});
    this.enqueueMail({id:`favour_offer_${f}_${n}`,from:chain.from,category:'vox',priority:'high',contract:c,
      subject:this.voxPick(['A personal favour','Off the board','Just for you','A private job']),
      body:[this.voxPick(globalThis.AgentXFactionLore.FAVOURS[f]),`${c.title}. ${c.description}`,`Favour rate: CR ${c.pay.toLocaleString()} and ${c.xp} XP.`],
      action:{type:'vox',label:'OPEN PERSONAL CONTRACT'}});
    return true
  }
  queueVoxContractMail(){
    if(this.openContactOffers().length>=this.MAX_CONTACT_OFFERS)return false;
    const template=this.pickMissionTemplate([],{remainingSlots:1});if(!template)return false;
    const c=this.makeTemplateContract(template,0);if(!c)return false;
    const flags=this.state.mailFlags,n=flags.voxSeq=(flags.voxSeq||0)+1;
    // v3072 (Dave: I don't understand, that sounds like Corvella). The job's brief is written in
    // its own network contact's voice ("Babe, I have a jeweller waiting"), so passed on as Mara's
    // words it read as Mara talking like Corvella. Mara now says whose brief it is and quotes it.
    const contact=this.contactForMission(c),fac=this.factions[c.faction],facName=fac?.name?(/^QuickBite/.test(fac.name)?'':'the ')+fac.name:'the client network',who=contact?`${contact.name} of ${facName}`:facName,brief=c.description;
    Object.assign(c,{id:`vox_contract_${n}_${Date.now().toString(36)}`,private:true,voxContract:true,clientName:'Vector Operations Exchange',agentName:'Mara Venn',
      pay:Math.round(c.pay*2.2/50)*50,xp:Math.round(c.xp*1.5),description:`Brief from ${who}, passed on by VOX: "${brief}"`});
    const P=this.voxPick.bind(this);
    this.enqueueMail({id:`vox_offer_${n}_${Date.now().toString(36)}`,from:'Mara Venn · Contractor Services, VOX',category:'vox',priority:'high',contract:c,
      subject:P(['Something off the books','A VOX job, if you want it','Paid properly, for once','One for you']),
      body:[P(['VOX has a job that does not belong on the public board. The client asked for you by name, which these days is not unusual.',
               'The committee closed the factory file, but they did not close their wallet. This one pays properly.',
               'I have a contract here that I would rather give to someone who finishes things.',
               'Nothing world-ending this time. Just well paid.']),
            `${c.title}. The client is ${who}. Their brief, word for word:`,
            `"${brief}"`,
            `VOX rate: CR ${c.pay.toLocaleString()} and ${c.xp} XP.`,
            P(['Usual rules. Bring the drone back if you can.','Take it or leave it. I will not be offended either way.','The pay is real. The danger probably is too.'])],
      action:{type:'vox',label:'OPEN VOX CONTRACT'}});
    return true
  }
  queueVoxGiftMail(){
    const flags=this.state.mailFlags,n=flags.voxSeq=(flags.voxSeq||0)+1,id=`vox_gift_${n}_${Date.now().toString(36)}`,roll=Math.random(),P=this.voxPick.bind(this);
    const from='Mara Venn · Contractor Services, VOX',subject=P(['Something for the hangar','On the house','A small thank you','From the VOX stores']);
    const tier=Math.min(5,this.normalMarketTier()+1),pool=this.shop.filter(it=>(it.slot==='internal'||it.slot==='consumable')&&(it.tier||1)<=tier&&(it.tier||1)>=Math.max(1,tier-1));
    if(roll<.45||!pool.length){
      const amount=Math.round((1500+this.levelForXP()*450+Math.random()*1500)/50)*50;
      this.enqueueMail({id,from,subject,category:'vox',priority:'normal',reward:{type:'credits',amount},
        body:['VOX had a budget line nobody was using. I used it.',`CR ${amount.toLocaleString()} is yours. Do not tell the committee.`]});
    }else if(roll<.8){
      const item=P(pool);
      this.enqueueMail({id,from,subject,category:'vox',priority:'normal',reward:{type:'item',itemId:item.id,count:1},
        body:[`Stores had a ${item.name} going spare. I signed it out in your name before anyone asked what it was for.`,'Fit it or sell it. Either way it is not coming back.']});
    }else{
      const item=P(pool.filter(it=>it.slot==='internal').length?pool.filter(it=>it.slot==='internal'):pool);
      this.enqueueMail({id,from,subject,category:'vox',priority:'normal',reward:{type:'discount',itemId:item.id,percent:.25,uses:1},
        body:[`I talked to the market desk. Your next ${item.name} is a quarter off.`,'Do not ask what I promised them.']});
    }
    return true
  }
  prepareVoxContract(mailId){
    if(this.currentMission||this.pendingMission)return false;
    const mail=this.state.mail.find(x=>x.id===mailId);if(!mail?.contract||mail.contractDone)return false;
    const c=JSON.parse(JSON.stringify(mail.contract));c.voxMailId=mailId;
    this.pendingMission=c;this.save();this.render();this.setPanel('workshop');return true
  }
  claimMailReward(mailId){
    const m=this.state.mail.find(x=>x.id===mailId),r=m?.reward;if(!m||!r||m.claimed)return false;
    if(r.type==='credits')this.state.money+=Math.max(0,Math.round(Number(r.amount)||0));
    else if(r.type==='item'&&this.items[r.itemId])this.state.inventory[r.itemId]=(this.state.inventory[r.itemId]||0)+Math.max(1,Math.round(Number(r.count)||1));
    else if(r.type==='offer'){
      const isFrame=!!this.frames[r.itemId];if(!isFrame&&!this.items[r.itemId])return false;
      if((this.state.completed||0)>=r.expiresAt||this.state.money<r.price||isFrame&&this.state.ownedFrames.includes(r.itemId))return false;
      this.state.money-=r.price;
      // A frame you had on order is refunded, since the offer delivers it now.
      if(this.state.marketOrder?.id===r.itemId&&isFrame){this.state.money+=this.state.marketOrder.price;this.state.marketOrder=null}
      this.grantHardware(r.itemId)
    }
    else if(r.type==='discount'&&this.items[r.itemId]){
      const old=this.state.discounts[r.itemId]||{percent:0,uses:0};
      this.state.discounts[r.itemId]={percent:Math.max(Number(old.percent)||0,Number(r.percent)||.10),uses:(Number(old.uses)||0)+Math.max(1,Math.round(Number(r.uses)||1))}
    }else return false;
    m.claimed=true;m.read=true;this.save();this.renderHeader();this.renderShop();this.renderWorkshop();this.renderProgressionSandbox();this.renderMail();return true
  }
  marketPrice(product){
    if(!product||product.productType==='frame')return Number(product?.price)||0;
    const d=this.state.discounts?.[product.id];if(!d||!(d.uses>0)||!(d.percent>0))return Number(product.price)||0;
    return Math.max(0,Math.round((product.price*(1-d.percent))/10)*10)
  }
  consumeMarketDiscount(id){
    const d=this.state.discounts?.[id];if(!d||!(d.uses>0))return;
    d.uses--;if(d.uses<=0)delete this.state.discounts[id]
  }
  // v2450 (Dave: mark the mails that still need following up). A mail's status comes from
  // what its buttons would do now, not from a fixed priority. ACTION: a contract or briefing
  // still to open. ACCEPTED: that contract is prepared or in flight. DONE: finished, or the
  // briefing has already been opened. GIFT and OFFER: an unclaimed reward (not pinned).
  mailStatus(m){
    const acts=Array.isArray(m.actions)&&m.actions.length?m.actions:(m.action?[m.action]:[]);
    const rank={action:5,accepted:4,offer:3,gift:2,done:1};let st=null;const bump=x=>{if(!st||rank[x]>rank[st])st=x};
    for(const a of acts){
      if(a?.type==='vox'){const cur=this.currentMission?.voxMailId===m.id||this.pendingMission?.voxMailId===m.id;bump(m.contractDone?'done':(cur?'accepted':'action'))}
      else if(a?.type==='story'||a?.type==='storyBriefing'){
        const c=this.storyContract(a.contractId),done=!!(c&&this.state.mailFlags?.[`${c.storyFlag}Done`]),cur=this.currentMission?.storyContractId===a.contractId||this.pendingMission?.storyContractId===a.contractId;
        let opened=false;if(a.type==='storyBriefing'&&!done&&!cur){const bm=this.storyBriefingMail(a.contractId);opened=!!(bm&&this.state.mail.some(x=>x.id===bm.id))}
        bump(done||opened?'done':(cur?'accepted':'action'))}
    }
    if(m.reward&&!st){const r=m.reward;if(m.claimed||(r.type==='offer'&&(r.expiresAt-(this.state.completed||0))<=0))bump('done');else bump(r.type==='offer'?'offer':'gift')}
    return st
  }
  mailStatusLabel(st){return({action:'ACTION',accepted:'ACCEPTED',done:'DONE',gift:'GIFT',offer:'OFFER'})[st]||''}
  // Mails that are the live end of a storyline or contract: accepted ones first, then newest.
  openLeads(){
    return this.state.mail.map(m=>({m,st:this.mailStatus(m)})).filter(x=>x.st==='action'||x.st==='accepted')
      .sort((a,b)=>(a.st===b.st?0:(a.st==='accepted'?-1:1))||((b.m.seq||0)-(a.m.seq||0)))
  }
  // The current-lead strip at the top of Mail and Contracts. Click a lead to open its mail.
  leadStrip(){
    const leads=this.openLeads();if(!leads.length)return null;
    const el=document.createElement('div');el.className='storyLeads';
    for(const{m,st}of leads.slice(0,2)){
      const view=this.resolveMail(m),acts=Array.isArray(m.actions)&&m.actions.length?m.actions:(m.action?[m.action]:[]),a=acts.find(x=>['vox','story','storyBriefing'].includes(x?.type));
      const what=st==='accepted'?'Launch from the Drone bay':(a?.label||'Open the mail');
      const b=document.createElement('button');b.type='button';b.className=`storyLead ${st}`;
      b.innerHTML=`<span class="storyLeadTag">${st==='accepted'?'IN PROGRESS':'LEAD'}</span><span class="storyLeadText">${this.escapeHtml(view.subject)} · ${this.escapeHtml(String(view.from).split(' · ')[0])} · ${this.escapeHtml(what)}</span>`;
      b.addEventListener('click',()=>{this.selectedMailId=m.id;this.markMailRead(m.id);this.mailFilter='all';this.setPanel('mail',{mailId:m.id})});el.appendChild(b)
    }
    if(leads.length>2){const more=document.createElement('span');more.className='storyLeadMore';more.textContent=`+${leads.length-2} more open in Mail`;el.appendChild(more)}
    return el
  }
  renderMail(){
    const host=document.getElementById('mailGrid');if(!host)return;
    this.updateMailBadge();host.innerHTML='';
    const all=[...this.state.mail].sort((a,b)=>(b.seq||0)-(a.seq||0));
    if(!all.length){host.innerHTML='<div class="catalogEmptyDetail">No mail.</div>';return}
    // Mail filters (Dave, v56): by kind, plus a persistent HIDE ROUTINE toggle that drops
    // low-priority chatter, standing notices and gifts already claimed.
    const filters=[['all','ALL'],['story','STORY'],['contracts','CONTRACTS'],['gifts','GIFTS'],['unread','UNREAD']];
    const bar=document.createElement('div');bar.className='mailFilters';
    for(const [id,label] of filters){
      const b=document.createElement('button');b.type='button';b.className=`mailFilter${this.mailFilter===id?' active':''}`;b.textContent=label;
      b.addEventListener('click',()=>{this.mailFilter=id;this.renderMail()});bar.appendChild(b)
    }
    const hide=!!this.state.mailHideRoutine,tb=document.createElement('button');tb.type='button';tb.className=`mailFilter mailToggle${hide?' active':''}`;tb.textContent=hide?'ROUTINE HIDDEN':'HIDE ROUTINE';
    tb.addEventListener('click',()=>{this.state.mailHideRoutine=!this.state.mailHideRoutine;this.save();this.renderMail()});bar.appendChild(tb);
    const isStory=m=>m.category==='story'||m.category==='vox'||m.action?.type==='story'||m.action?.type==='vox';
    const routine=m=>!isStory(m)&&(this.mailPriority(m)==='low'||m.category==='network'||(m.reward&&m.claimed));
    const matches=m=>{
      if(hide&&routine(m)&&m.id!==this.selectedMailId)return false;
      const f=this.mailFilter;
      if(f==='story')return isStory(m);
      if(f==='contracts')return m.category==='faction'||m.category==='network'||!!m.contract;
      if(f==='gifts')return !!m.reward;
      if(f==='unread')return !m.read||m.id===this.selectedMailId;
      return true};
    const pin=m=>{const st=this.mailStatus(m);return st==='accepted'?2:(st==='action'?1:0)};
    const mails=all.filter(matches).sort((a,b)=>(pin(b)-pin(a))||((b.seq||0)-(a.seq||0)));
    if(!mails.some(m=>m.id===this.selectedMailId))this.selectedMailId=(mails.find(m=>!m.read)||mails[0]||null)?.id||null;
    const layout=document.createElement('div');layout.className='mailLayout';
    const list=document.createElement('div');list.className='mailList cabinetScrollBody';list.setAttribute('aria-label','Mail inbox');list.tabIndex=0;
    const detail=document.createElement('section');detail.className='mailDetail cabinetScrollBody';detail.tabIndex=0;
    const wrapMailScroller=(body,kind)=>{
      const shell=document.createElement('div');shell.className=`mailScrollHost ${kind} cabinetScrollHost`;
      const track=document.createElement('div');track.className='cabinetScrollbar';track.setAttribute('aria-hidden','true');track.innerHTML='<div class="cabinetScrollThumb" tabindex="-1"></div>';
      shell.append(body,track);return{shell,track}
    };
    if(!mails.length){list.innerHTML='<div class="mailEmpty">No messages in this filter.</div>';detail.innerHTML='<div class="catalogEmptyDetail">Choose another mail filter.</div>'}
    for(const m of mails){
      const view=this.resolveMail(m),p=this.mailPriority(m),st=this.mailStatus(m),label=this.mailStatusLabel(st);
      const row=document.createElement('button');row.type='button';row.className=`mailRow priority-${p}${st?' status-'+st:''}${m.id===this.selectedMailId?' selected':''}${m.read?'':' unread'}`;
      row.innerHTML=`<span class="mailRowSubject">${this.escapeHtml(view.subject)}</span><span class="mailRowFrom">${this.escapeHtml(view.from)}</span><span class="mailPriority">${label}</span>${m.read?'':'<span class="mailNew">NEW</span>'}`;
      row.addEventListener('click',()=>{this.selectedMailId=m.id;this.markMailRead(m.id);this.renderMail()});list.appendChild(row)
    }
    const m=mails.find(x=>x.id===this.selectedMailId);
    if(m){
      const view=this.resolveMail(m),body=view.body.map(p=>`<p>${this.escapeHtml(p)}</p>`).join(''),dst=this.mailStatus(m),priority=dst?({action:'ACTION NEEDED',accepted:'ACCEPTED',done:'DONE',gift:'GIFT TO CLAIM',offer:'OFFER OPEN'})[dst]:'';
      const welcomeSimulator=m.id==='welcome_vox'&&Array.isArray(m.actions)&&m.actions.some(a=>a?.type==='tutorial');
      detail.innerHTML=`<div class="mailDetailKicker priority-${this.mailPriority(m)}${dst?' status-'+dst:''}">${this.escapeHtml(m.category.toUpperCase())}${priority?' · '+priority:''}</div><h2>${this.escapeHtml(view.subject)}</h2><div class="mailFrom">FROM ${this.escapeHtml(view.from)}</div><div class="mailBody">${body}</div><div class="mailActions${welcomeSimulator?' welcomeSimulatorActions':''}"></div>`;
      const actions=detail.querySelector('.mailActions');
      if(welcomeSimulator){
        const recommendation=document.createElement('div');
        recommendation.className='mailSimulatorRecommendation';
        recommendation.textContent='New pilots: simulator training strongly recommended';
        actions.appendChild(recommendation);
      }
      if(m.reward){
        const r=m.reward;let label='CLAIM';
        if(r.type==='credits')label=`CLAIM CR ${Number(r.amount||0).toLocaleString()}`;
        else if(r.type==='item')label=`CLAIM ${this.items[r.itemId]?.name||'ITEM'}`;
        else if(r.type==='discount')label=`CLAIM ${Math.round((r.percent||.10)*100)}% DISCOUNT`;
        let blocked=false,done=m.claimed?'CLAIMED':'';
        if(r.type==='offer'){
          const pr=this.frames[r.itemId]||this.items[r.itemId],price=Number(r.price)||0,left=r.expiresAt-(this.state.completed||0);
          if(m.claimed)done='BOUGHT';else if(left<=0){blocked=true;label='OFFER EXPIRED'}
          else if(this.frames[r.itemId]&&this.state.ownedFrames.includes(r.itemId)){blocked=true;label='FRAME ALREADY OWNED'}
          else if(this.state.money<price){blocked=true;label=`NEED CR ${(price-this.state.money).toLocaleString()} MORE`}
          else label=`BUY ${pr?.name||'ITEM'} · CR ${price.toLocaleString()}`;
          if(!m.claimed&&left>0){const note=document.createElement('div');note.className='mailBody mailOfferNote';note.textContent=`Offer open for ${left} more completed contract${left===1?'':'s'}.`;actions.appendChild(note)}
        }
        const b=document.createElement('button');b.type='button';b.className='mailPrimaryAction';b.textContent=done||label;b.disabled=!!m.claimed||blocked;b.addEventListener('click',()=>this.claimMailReward(m.id));actions.appendChild(b)
      }
      const mailActions=Array.isArray(m.actions)&&m.actions.length?m.actions:(m.action?[m.action]:[]);
      for(const action of mailActions){
        if(action?.type==='vox'){
          const done=!!m.contractDone,prepared=!this.currentMission&&this.pendingMission?.voxMailId===m.id,busy=!prepared&&!!(this.currentMission||this.pendingMission);
          const b=document.createElement('button');b.type='button';b.className='mailPrimaryAction';b.textContent=done?'CONTRACT COMPLETE':(prepared?'PREPARED · LAUNCH FROM DRONE BAY':(busy?'FINISH CURRENT CONTRACT FIRST':(action.label||'OPEN VOX CONTRACT')));b.disabled=done||busy;b.addEventListener('click',()=>prepared?this.setPanel('workshop'):this.prepareVoxContract(m.id));actions.appendChild(b);continue
        }
        if(action?.type==='panel'){
          const b=document.createElement('button');b.type='button';b.className=`mailPrimaryAction${welcomeSimulator?' mailSecondaryAction':''}`;b.textContent=action.label||'OPEN';b.addEventListener('click',()=>this.setPanel(action.panel||'missions'));actions.appendChild(b)
        }else if(action?.type==='tutorial'){
          const active=!!this.currentMission,prepared=!!this.pendingMission;
          const b=document.createElement('button');b.type='button';b.className=`mailPrimaryAction${welcomeSimulator?' mailSimulatorAction':''}`;b.textContent=active?'SIMULATOR UNAVAILABLE':(action.label||'START SIMULATOR');b.disabled=active||prepared;b.addEventListener('click',()=>this.launchTutorial(action.tutorialId||'movement_shooting'));actions.appendChild(b)
          if(welcomeSimulator){
            const skipNote=document.createElement('div');
            skipNote.className='mailBody mailSimulatorSkipNote';
            skipNote.textContent='Or if you are experienced with the drone controls, you may go straight to available contracts.';
            actions.appendChild(skipNote);
          }
        }else if(action?.type==='storyBriefing'){
          const contract=this.storyContract(action.contractId),done=contract&&this.state.mailFlags[`${contract.storyFlag}Done`],active=this.currentMission?.storyContractId===action.contractId,prepared=this.pendingMission?.storyContractId===action.contractId;
          const b=document.createElement('button');b.type='button';b.className='mailPrimaryAction';b.textContent=done?'ASSIGNMENT COMPLETE':(active?'ASSIGNMENT IN FLIGHT':(prepared?'ASSIGNMENT PREPARED':(this.currentMission||this.pendingMission?'FINISH CURRENT CONTRACT FIRST':(action.label||'OPEN BRIEFING'))));b.disabled=!!done||!!active||!prepared&&(!!this.currentMission||!!this.pendingMission);b.addEventListener('click',()=>prepared?this.setPanel('workshop'):this.openStoryBriefing(action.contractId));if(prepared){b.textContent='PREPARED · LAUNCH FROM DRONE BAY';b.classList.add('mailGoBay')}actions.appendChild(b)
        }else if(action?.type==='story'){
          const contract=this.storyContract(action.contractId),done=contract&&this.state.mailFlags[`${contract.storyFlag}Done`],active=this.currentMission?.storyContractId===action.contractId,prepared=this.pendingMission?.storyContractId===action.contractId;
          const b=document.createElement('button');b.type='button';b.className='mailPrimaryAction';b.textContent=done?'ASSIGNMENT COMPLETE':(active?'ASSIGNMENT IN FLIGHT':(prepared?'ASSIGNMENT PREPARED':(this.currentMission||this.pendingMission?'FINISH CURRENT CONTRACT FIRST':(action.label||'OPEN PRIVATE CONTRACT'))));b.disabled=!!done||!!active||!prepared&&(!!this.currentMission||!!this.pendingMission);b.addEventListener('click',()=>prepared?this.setPanel('workshop'):this.prepareStoryContract(action.contractId));if(prepared){b.textContent='PREPARED · LAUNCH FROM DRONE BAY';b.classList.add('mailGoBay')}actions.appendChild(b)
        }
      }
    }
    const listScroll=wrapMailScroller(list,'mailListScrollHost'),detailScroll=wrapMailScroller(detail,'mailDetailScrollHost');
    layout.append(listScroll.shell,detailScroll.shell);{const strip=this.leadStrip();if(strip)host.append(strip)}host.append(bar,layout);
    // Use the exact same draggable outline scrollbar component as the rest of the
    // cabinet UI. The inbox/detail panes are dynamic, so initialise after insertion.
    requestAnimationFrame(()=>{
      if(typeof CabinetScrollbar==='function'){
        new CabinetScrollbar(list,listScroll.track);new CabinetScrollbar(detail,detailScroll.track)
      }
    });
    this.updateMailBadge()
  }


  // v300 progression migration: new skill tree (points refunded), consumables become
  // charges, Flight Stabilisers are retired and refunded at full price.
  migrateProgressionV300(){
    const st=this.state;if((st.progressionVersion||0)>=300)return;
    const retired=this.retiredItems||{};let refund=0;
    for(const [id,price] of Object.entries(retired)){
      refund+=(Number(st.inventory?.[id])||0)*price;if(st.inventory)delete st.inventory[id];
      for(let i=0;i<(st.internalLoadout||[]).length;i++)if(st.internalLoadout[i]===id){refund+=price;st.internalLoadout[i]=null}
      for(const prof of Object.values(st.frameLoadouts||{}))if(Array.isArray(prof?.internals))prof.internals=prof.internals.map(x=>x===id?null:x);
    }
    st.money=(Number(st.money)||0)+refund;
    st.loadoutCharges=(st.loadout||[]).slice(0,4).map(id=>id?1:0);while(st.loadoutCharges.length<4)st.loadoutCharges.push(0);
    const hadSkills=Array.isArray(st.skills)&&st.skills.length>0;
    st.skills=[];st.skillRefundNotice=hadSkills;
    if(typeof st.autoRestock!=='boolean')st.autoRestock=true;
    if(!('weaponLoadout' in st))st.weaponLoadout=null;
    st.progressionVersion=300;st.progressionRefund=refund;
    this.save()
  }
  load(){
    try{
      const raw=localStorage.getItem(this.storageKey);
      if(!raw)return this.defaultState();
      const saved=JSON.parse(raw),base=this.defaultState();
      return this.sanitiseState({...base,...saved,skills:Array.isArray(saved.skills)?saved.skills:[],ownedFrames:Array.isArray(saved.ownedFrames)?saved.ownedFrames:['AX-1'],inventory:{...base.inventory,...(saved.inventory||{})},frameLoadouts:(saved.frameLoadouts&&typeof saved.frameLoadouts==='object')?saved.frameLoadouts:{},reputation:{...base.reputation,...(saved.reputation||{})},mail:Array.isArray(saved.mail)?saved.mail:base.mail,mailFlags:{...base.mailFlags,...(saved.mailFlags||{})},discounts:{...base.discounts,...(saved.discounts||{})}});
    }catch(_){return this.defaultState()}
  }
  // v307: a hand-edited or damaged save must not leave text/NaN where numbers
  // are expected (a NaN balance made every purchase free).
  sanitiseState(st){
    const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d};
    st.money=Math.max(0,Math.round(num(st.money)));st.xp=Math.max(0,Math.round(num(st.xp)));
    st.completed=Math.max(0,num(st.completed)|0);st.failed=Math.max(0,num(st.failed)|0);
    for(const k of Object.keys(st.reputation||{}))st.reputation[k]=Math.max(-100,Math.min(100,num(st.reputation[k])));
    for(const k of Object.keys(st.inventory||{}))st.inventory[k]=Math.max(0,num(st.inventory[k])|0);
    if(!st.frameLoadouts||typeof st.frameLoadouts!=='object'||Array.isArray(st.frameLoadouts))st.frameLoadouts={};
    st.skills=[...new Set((st.skills||[]).filter(x=>typeof x==='string'))];
    st.ownedFrames=[...new Set((st.ownedFrames||[]).filter(x=>typeof x==='string'))];if(!st.ownedFrames.length)st.ownedFrames=['AX-1'];
    if(!Array.isArray(st.loadoutCharges))st.loadoutCharges=[0,0,0,0];
    st.loadoutCharges=st.loadoutCharges.slice(0,4).map(v=>Math.max(0,num(v)|0));while(st.loadoutCharges.length<4)st.loadoutCharges.push(0);
    return st
  }
  save(){
    for(const f of Object.values(this.factions))this.state.reputation[f.id]=f.rep;
    try{localStorage.setItem(this.storageKey,JSON.stringify(this.state))}catch(_){}
  }
  levelForXP(xp=this.state.xp){
    const thresholds=this.xpThresholds(),value=Math.max(0,Number(xp)||0);
    let n=1;while(n<thresholds.length&&value>=thresholds[n])n++;
    if(n===thresholds.length&&value>=thresholds[thresholds.length-1])n+=Math.floor((value-thresholds[thresholds.length-1])/10000);
    return n
  }
  repLabel(rep){
    if(rep>=60)return 'Trusted';
    if(rep>=25)return 'Favoured';
    if(rep>=-20)return 'Neutral';
    if(rep>=-55)return 'Distrusted';
    return 'Hostile';
  }
  missionEligibility(m){
    const lvl=this.levelForXP(),rep=this.factions[m.faction].rep;
    if(lvl<m.minLevel)return {ok:false,reason:`Experience level ${m.minLevel} required`};
    if(rep<m.minRep)return {ok:false,reason:`Reputation ${m.minRep} required for this contract tier`};
    return {ok:true,reason:m.implemented?'Available':'Available · stage module not yet built'};
  }
  isOpen(){return this.open}
  setPanel(name,opts={}){
    if(name==='guide')this.renderCodex();
    document.querySelectorAll('.campaignTab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
    document.querySelectorAll('.campaignPanel').forEach(p=>p.classList.toggle('active',p.dataset.panel===name));
    if(name==='mail'){
      this.mailFilter='all';
      const rank=m=>this.mailPriority(m)==='high'?2:(this.mailPriority(m)==='normal'?1:0);
      const unread=[...this.state.mail].filter(m=>!m.read).sort((a,b)=>rank(b)-rank(a)||(b.seq||0)-(a.seq||0))[0];
      if(opts.mailId&&this.state.mail.some(m=>m.id===opts.mailId))this.selectedMailId=opts.mailId;else if(unread)this.selectedMailId=unread.id;this.renderMail();if(this.selectedMailId&&this.markMailRead(this.selectedMailId))this.renderMail()
    }
    if(campaignBodyEl){campaignBodyEl.scrollTop=0;requestAnimationFrame(()=>campaignScrollbar?.update())}
  }
  showHub(panel='missions'){
    // The hub itself is calm, but remember the exact mission music mode so closing
    // it does not incorrectly force every active contract into the violent playlist.
    this.returnMusicMode=audio.music.mode||this.currentMission?.musicMode||'calm';
    audio.music.setMode('calm');
    this.evaluateMailTriggers();
    if(panel==='missions'&&!this.state.mailFlags.introShown){panel='mail';this.state.mailFlags.introShown=true;this.save()}
    this.open=true;campaignShell.classList.add('open');keys.clear();fireHeld=false;
    this.returnPauseState=paused;paused=true;document.body.classList.add('paused');
    campaignResumeBtn.style.display=this.currentMission?'inline-block':'none';
    this.render();this.setPanel(panel);this.updateGearHud();
    if(panel!=='debrief')this.flushHubVoiceNotifications();
  }
  hideHub(){
    this.open=false;campaignShell.classList.remove('open');
    if(this.currentMission){audio.music.setMode(this.returnMusicMode||this.currentMission.musicMode||'calm');paused=false;document.body.classList.remove('paused');last=performance.now();canvas.focus()}
    else audio.music.setMode('calm');
    this.returnMusicMode=null;
    this.updateGearHud();
  }
  renderHeader(){
    agentLevelEl.textContent=this.levelForXP();
    agentXPEl.textContent=`${this.state.xp.toLocaleString()} XP`;
    // v1740: the line under it says how far the next level is, not just "Experience".
    {const lab=agentXPEl.nextElementSibling;if(lab)lab.textContent=`${this.xpToNextLevel().toLocaleString()} to level ${this.levelForXP()+1}`}
    agentMoneyEl.textContent=`CR ${this.state.money.toLocaleString()}`;
    agentDroneEl.textContent=this.state.drone;
    const titleEl=document.getElementById('agentTitle');if(titleEl){const t=this.state.title||'';titleEl.textContent=t.toUpperCase();titleEl.hidden=!t}
    this.updateSkillBadge();
  }
  wrapCatalogScroller(body,kind='catalogScrollHost'){
    body.classList.add('cabinetScrollBody');body.tabIndex=0;
    const shell=document.createElement('div');shell.className=`${kind} cabinetScrollHost`;
    const track=document.createElement('div');track.className='cabinetScrollbar';track.setAttribute('aria-hidden','true');track.innerHTML='<div class="cabinetScrollThumb" tabindex="-1"></div>';
    shell.append(body,track);
    requestAnimationFrame(()=>{
      if(typeof CabinetScrollbar==='function'){
        const bar=new CabinetScrollbar(body,track);
        if(String(kind).includes('contractScrollHost'))this.contractScrollbar=bar
      }
    });
    return shell
  }
  // v480 job types: what a contract is FOR, shown as an icon and tag so fights,
  // deliveries and asteroid work can be told apart at a glance. Hidden route
  // encounters are not part of the type: a delivery that meets pirates is still a delivery.
  // v580: enemy hulls scale in grade steps with risk (contractToughnessScale) on the
  // assumption that the weapon keeps pace. Say which grade a job expects, and warn
  // when the fitted weapon is below it, so long fights are not a mystery.
  // v710: name the world a landing contract goes to, in its own colour.
  worldHtml(m){
    const req=m?.planetaryRequirements,col=String(req?.landingColour||'').toLowerCase();
    if(!req||!(m.modules||[]).some(x=>x.type==='planet_descent'))return '';
    const hex={green:C.g,yellow:C.y,cyan:C.c,magenta:C.m,blue:C.u,orange:C.o}[col]||C.g;
    const body=req.landingBody==='moon'?'moon':(req.landingBody==='either'?'planet or moon':'planet');
    // v1030: name the ground the plains and dunes will show (see surfaceWorldKind).
    // Only where that ground is actually shown: a forest or city plains approach, or a
    // dune assault. Swamp and rock approaches keep their own scenery (review fix).
    const shows=(m.modules||[]).some(x=>x.type==='dune_assault'||(x.type==='surface_destination_approach'&&!x.environment&&x.scenery!=='rocks'&&x.scenery!=='swamp'&&x.destination!=='swamp'));
    const look=shows?(col==='orange'&&typeof surfaceVolcanicJob==='function'&&surfaceVolcanicJob(m)?'volcanic':{cyan:'ice',magenta:'crystal',yellow:'arid',orange:'arid',blue:'wetland'}[col]):null;
    return `<div class="worldLine">Destination world: <b style="color:${hex}">${col||'green'} ${body}</b>${look?` · ${look}`:''}</div>`
  }
  contactNoteHtml(m){
    const f=this.factions[m?.faction],note=f&&globalThis.AgentXContactNotes?.pick?.(f.id,f.rep,m.id,m.templateId);
    if(!note)return '';
    return `<div class="contactNote"><b>${this.escapeHtml(note.who)}:</b> ${this.escapeHtml(note.text)}</div>`
  }
  gearAdviceHtml(m){
    const band=clamp(1+Math.floor((Math.max(1,Number(m?.risk)||1)-1)/2),1,5),want=this.tierInfo(band);
    const fitted=this.items[this.state.weaponLoadout||'laser1']||this.items.laser1,have=clamp(Number(fitted.tier)||1,1,5);
    const head=`Expected weapon grade: ${want.name} (${want.roman})`;
    if(have>=band)return `<div class="gearAdvice ok">${head} · your ${this.escapeHtml(fitted.name)} is ready</div>`;
    return `<div class="gearAdvice warn">${head} · your ${this.escapeHtml(fitted.name)} is ${band-have} grade${band-have>1?'s':''} below, so any fight will be long</div>`
  }
  jobType(m){
    const map={fighters:'combat',combat_recovery:'recovery',asteroids:'asteroids',asteroid_delivery:'delivery',station_delivery:'delivery',penthouse_delivery:'delivery',
      remote_delivery:'delivery',remote_pickup:'delivery',remote_data:'recovery',wreck_scan:'recovery',recon_sweep:'intrusion',crash_rescue:'recovery',secure_terminal_intrusion:'infiltration',deep_core:'assault',dune_armour_clearance:'assault',ice_field_armour:'assault',bunker_raid:'assault',groundside_pickup:'delivery',crystal_consignment:'delivery',survey_run:'delivery',vent_survey:'delivery',crater_cores:'delivery',crash_recovery:'recovery',relay_repair:'delivery',lattice_survey:'infiltration',convoy_escort:'combat',customs_run:'infiltration',cargo_spill:'recovery',nest_clearance:'assault',factory_strike:'assault',wreck_recovery:'recovery',station_defence:'combat',taco_run:'delivery',specimen_recovery:'recovery'};
    return map[m?.templateId]||(m?.kind==='procedural'?'combat':'delivery')
  }
  jobTypeInfo(type){
    const svg=d=>`<svg class="jobIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    return ({
      combat:{label:'COMBAT',icon:svg('M12 3V8M12 16V21M3 12H8M16 12H21M12 7A5 5 0 1 0 12.01 7')},
      recovery:{label:'RECOVERY',icon:svg('M12 3V11M8 7L12 11L16 7M6 14H18L16 20H8Z')},
      asteroids:{label:'ASTEROIDS',icon:svg('M7 5L15 4L20 9L19 16L13 20L6 18L3 11Z M9 10L12 9M13 14L15 13')},
      delivery:{label:'DELIVERY',icon:svg('M4 8L12 4L20 8V16L12 20L4 16Z M4 8L12 12L20 8M12 12V20')},
      infiltration:{label:'INFILTRATION',icon:svg('M4 5H20V15H4Z M8 19H16M12 15V19M9 10H15')},
      assault:{label:'ASSAULT',icon:svg('M3 19H21M6 19V14H18V19M9 14V10H15V14M12 10V4M12 4L16 6L12 7')}
    })[type]||{label:String(type||'').toUpperCase(),icon:''}
  }
  renderMissions(){
    missionBoardEl.innerHTML='';
    {const strip=this.leadStrip();if(strip)missionBoardEl.appendChild(strip)}
    const toolbar=document.createElement('div');
    toolbar.className='contractBoardToolbar';
    // v307: one free board refresh after each run; further redraws cost a small
    // broker fee so the board can't be re-rolled endlessly for the best pay.
    const fee=this.boardRefreshFee(),afford=this.state.money>=fee;
    toolbar.innerHTML=`<button type="button"${afford?'':' disabled'}>Request new contracts${fee?` · CR ${fee.toLocaleString()}`:' · free'}${afford?'':' · not enough credits'}</button>`;
    toolbar.querySelector('button').addEventListener('click',()=>{
      const f=this.boardRefreshFee();if(this.state.money<f)return;
      this.state.money-=f;this.state.freeBoardRefresh=false;this.selectedMissionId=null;this.refreshContracts();this.renderHeader();this.save()
    });
    // Filter by job type (only the types on the current board, plus All).
    const types=[...new Set(this.missions.map(m=>this.jobType(m)))],filter=types.includes(this.boardFilter)?this.boardFilter:'all';
    const filters=document.createElement('div');filters.className='boardFilters';
    for(const t of ['all',...types]){
      const b=document.createElement('button');b.type='button';b.className=`boardFilter${t===filter?' active':''}`;
      b.innerHTML=t==='all'?'All':`${this.jobTypeInfo(t).icon}${this.jobTypeInfo(t).label}`;
      b.addEventListener('click',()=>{this.boardFilter=t;this.renderMissions()});filters.appendChild(b)
    }
    toolbar.appendChild(filters);
    missionBoardEl.appendChild(toolbar);
    const shown=this.missions.filter(m=>filter==='all'||this.jobType(m)===filter);

    if(!shown.some(m=>m.id===this.selectedMissionId))this.selectedMissionId=shown[0]?.id||null;
    const layout=document.createElement('div');layout.className='catalogLayout contractCatalog';
    const list=document.createElement('div');list.className='catalogList contractList';list.setAttribute('aria-label','Contracts');
    const detail=document.createElement('section');detail.className='catalogDetail contractDetail';

    // Contracts are a catalogue, not seven elastic rows squeezed into whatever
    // height happens to remain.  Give each job enough room to read and let the
    // existing cabinet/vector scrollbar do the navigation.
    list.style.display='block';
    list.style.overflowY='auto';
    list.style.overflowX='hidden';
    list.style.minHeight='0';

    for(const m of shown){
      const f=this.factions[m.faction],riskText=m.risk>=10?'Elite':(m.risk>=7?'Extreme':(m.risk>=5?'High':(m.risk>=3?'Moderate':'Routine')));
      const job=this.jobTypeInfo(this.jobType(m));
      const row=document.createElement('button');row.type='button';row.className=`catalogRow contractRow${m.id===this.selectedMissionId?' selected':''}`;
      row.style.minHeight='96px';row.style.height='auto';row.style.width='100%';
      row.innerHTML=`<span class="catalogRowTitle">${m.title}</span><span class="catalogRowSub">${f.name}</span><span class="catalogRowBlurb">${m.description}</span><span class="catalogRowFacts"><b class="jobTag">${job.icon}${job.label}</b>${m.priority?'<b class="priorityTag">PRIORITY</b>':''}<b>CR ${m.pay.toLocaleString()}</b><b>${m.xp} XP</b><b>${riskText} ${m.risk}</b></span>`;
      row.addEventListener('click',()=>{this.selectedMissionId=m.id;this.renderMissions()});list.appendChild(row)
    }

    const m=this.missions.find(x=>x.id===this.selectedMissionId);
    if(m){
      const f=this.factions[m.faction],riskText=m.risk>=10?'Elite':(m.risk>=7?'Extreme':(m.risk>=5?'High':(m.risk>=3?'Moderate':'Routine')));
      detail.innerHTML=`<div class="catalogDetailKicker">CONTRACT DETAILS · ${this.jobTypeInfo(this.jobType(m)).label}</div><h3>${m.title}</h3><div class="missionFaction">${f.name} · Rep ${f.rep} ${this.repLabel(f.rep)}</div><div class="catalogDetailDesc">${m.description}</div>${this.contactNoteHtml(m)}<div class="contractStats"><div><b>CR ${m.pay.toLocaleString()}</b><span>Pay</span></div><div><b>${m.xp}</b><span>XP</span></div><div><b>${riskText} ${m.risk}</b><span>Risk</span></div></div>${m.priority?`<div class="contractPriority">PRIORITY CONTRACT · ${f.name} standing bonus included</div>`:''}${this.gearAdviceHtml(m)}${this.worldHtml(m)}<div class="missionStatus">Available</div><button class="missionLaunch" type="button">Accept contract</button><div class="contractRoute"><h4>Route</h4><ol>${(m.stages||[]).map(x=>`<li>${this.escapeHtml(x)}</li>`).join('')}</ol></div>`;
      detail.querySelector('.missionLaunch').addEventListener('click',()=>this.prepareMission(m.id));
    }else detail.innerHTML='<div class="catalogEmptyDetail">No contract selected.</div>';
    const listHost=this.wrapCatalogScroller(list,'catalogScrollHost contractScrollHost');
    listHost.style.minHeight='0';listHost.style.overflow='hidden';
    list.style.height='100%';
    layout.append(listHost,detail);missionBoardEl.appendChild(layout);
    requestAnimationFrame(()=>this.contractScrollbar?.update?.())
  }
  // v430: one short line per network saying what standing unlocks next.
  // v1060: the contact file under each network row. Short summary, details on click.
  contactFileHtml(factionId,st=this.stats()){
    const k=globalThis.AgentXContactNotes?.known?.(factionId,{flags:this.state.mailFlags||{},byFaction:st.contracts?.byFaction||{}});
    if(!k||!k.facts.length)return '';
    const esc=t=>this.escapeHtml(String(t));
    return `<details class="netFile"><summary>Contact file · ${esc(k.who)} · ${k.facts.length} of ${k.total} noted</summary><ul>${k.facts.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></details>`
  }
  networkNextHtml(factionId){
    const C=globalThis.AgentXFactionContent,chain=C?.chains?.find(c=>c.faction===factionId);if(!chain)return '';
    const f=this.factions[factionId],rep=Number(f?.rep)||0,flags=this.state.mailFlags||{},lvl=this.levelForXP(),esc=t=>this.escapeHtml(String(t));
    if(rep<-55)return `<div class="netNext hostile">Hostile · its enforcers may intercept you on other jobs. Its own jobs repair standing.</div>`;
    const reward=this.items[chain.reward];
    if(flags[chain.steps[2].flag+'Done']){
      // v950: after the capstone, point at the favours and the epilogue (and its title).
      const e=(C.epilogues||[]).find(x=>x.faction===factionId);let tail='personal favours by mail';
      if(e&&flags[e.flag+'Done'])tail=`title earned · ${esc(e.titleReward)}`;
      else if(e&&flags[e.flag+'Offer'])tail='final mission waiting in Mail';
      else if(e)tail+=` · final mission at standing ${e.rep} and level ${e.level}, a few jobs on`;
      return `<div class="netNext done">Reward earned · ${esc(reward?.name||'')} · ${tail}</div>`
    }
    const i=chain.steps.findIndex(s=>!flags[s.flag+'Done']),step=chain.steps[i];
    let line;
    if(flags[step.flag+'Offer'])line=`Agent mission ${i+1} of 3 waiting in Mail`;
    else{
      const need=[];if(rep<step.rep)need.push(`standing ${step.rep}`);if(lvl<step.level)need.push(`level ${step.level}`);
      line=need.length?`Next: agent mission ${i+1} of 3 at ${need.join(' and ')}`:`Agent mission ${i+1} of 3 unlocked · arrives in Mail after your next contract`
    }
    const extra=rep<40?' · priority jobs at 40':'';
    return `<div class="netNext">${esc(line)}${extra}${i===2&&reward?` · reward ${esc(reward.name)}`:''}</div>`
  }
  // Networks + Operator on one page (Dave, v58): compact standing rows on the left,
  // the operator record (storylines, stats, achievements) on the right.
  renderFactions(){
    factionGridEl.innerHTML='';const st=this.stats(),esc=t=>this.escapeHtml(String(t)),n=v=>Number(v||0).toLocaleString();
    const nets=document.createElement('section');nets.className='netColumn';
    nets.innerHTML='<h3 class="opHeading">Networks</h3>'+Object.values(this.factions).map(f=>{const rep=clamp(f.rep,-100,100),jobs=st.contracts.byFaction[f.id]||0;
      return `<div class="netRow"><div class="netName">${this.networkLogoSvg(f.id,"netLogo")}<span>${esc(f.name)}</span></div><div class="repTrack"><span style="left:${(rep+100)/2}%"></span></div><div class="netMeta"><span>${rep>0?'+':''}${rep} · ${esc(this.repLabel(rep))}</span><span>${jobs} contract${jobs===1?'':'s'}</span></div>${this.networkNextHtml(f.id)}${this.contactFileHtml(f.id,st)}</div>`}).join('');
    const op=document.createElement('section');op.className='opColumn';
    const arcs=this.storyArcs(),main=arcs.reduce((a,x)=>a+x.done,0),mainT=arcs.reduce((a,x)=>a+x.total,0),k=st.kills;
    // v620: tonight's systems (agent missions, elite work, bounties, route events) on the record too.
    const chains=globalThis.AgentXFactionContent?.chains||[],fl=this.state.mailFlags||{},agent=chains.reduce((a,c)=>a+c.steps.filter(x=>fl[x.flag+'Done']).length,0),agentT=chains.reduce((a,c)=>a+c.steps.length,0);
    const rec=[['Contracts completed',n(st.contracts.done)],['Contracts failed',n(st.contracts.failed)],['Contracts abandoned',n(st.contracts.abandoned)],['Clean runs',n(st.cleanRuns)],
      ['Elite contracts',n(st.contracts.elite)],['Agent missions',`${agent} / ${agentT}`],
      ['Credits earned',`CR ${n(st.creditsEarned)}`],['Bounties earned',`CR ${n(st.bountyEarned)}`],['Insurance paid',`CR ${n(st.insurancePaid)}`],['Drones lost',n(st.dronesLost)],['Projectiles shot down',n(st.shotDown)],
      ['Fighters destroyed',n(k.fighters)],['Ground armour destroyed',n(this.armourKills())],['Walker knees broken',n(k.knees)],['Generators destroyed',n(k.generators)],
      ['Reactors destroyed',n(k.reactors)],['Aces destroyed',n(k.aces)],['Shield tenders destroyed',n(k.tenders)],['Ghost constructs destroyed',n((k.ghosts||0)+(k.jammers||0))],['Minelayers destroyed',n(k.minelayers)],['Mines shot',n(st.minesShot)],['Convoys seen through',n(st.convoysSafe)],['Clean customs runs',n(st.customsClean)],['Cargo cases delivered',n(st.spillPods)],['Field ambushes survived',n(st.asteroidAmbushes)],['Quiet lattice surveys',n(st.latticeQuiet)],['Stranded crews located',n(st.landBeacons)],['Moons destroyed',n(k.moons)],['Route encounters survived',n(st.routeEncounters)],['Diversions answered',n(st.diversionsInvestigated)],
      ['Black contracts',`${n(st.blackDone)}${this.state.mailFlags?.blackThreat?` · threat ${this.state.mailFlags.blackThreat}`:''}`],
      ['Veteran bonus',this.veteranBonus()>0?`+${Math.round(this.veteranBonus()*100)}% pay`:'from level 21']];
    const got=this.state.achievements||{},ach=this.achievementDefs();
    op.innerHTML=`<div class="opIdent"><h3 class="opHeading">Operator</h3><div class="opName">AGENT X${this.state.title?` · <b>${esc(this.state.title.toUpperCase())}</b>`:''}</div>
        <div class="opLine">Level ${this.levelForXP()} · ${n(this.state.xp)} XP · ${esc(this.state.drone)}</div></div>
      <div class="opBlock"><h4>Storylines <span>${main}/${mainT}</span></h4>${arcs.map(a=>`<div class="opArc${a.done>=a.total?' done':''}"><span class="opArcName">${this.networkLogoSvg(this.networkIdForName(a.name),"arcLogo")}<span>${esc(a.name)}</span></span><span class="opTicks">${'<i class="tick on"></i>'.repeat(a.done)}${'<i class="tick"></i>'.repeat(a.total-a.done)}<em>${a.done}/${a.total}</em></span></div>`).join('')}</div>
      <div class="opBlock"><h4>Record</h4><div class="opStats">${rec.map(([l,v])=>`<div><span>${l}</span><b>${v}</b></div>`).join('')}</div></div>
      <div class="opBlock"><h4>Achievements <span>${ach.filter(a=>got[a.id]!=null).length}/${ach.length}</span></h4><div class="opAch">${ach.map(a=>{const on=got[a.id]!=null;
        return `<div class="achBadge${on?' on':''}" title="${esc(a.text)}"><b>${esc(a.name)}</b><span>${on?esc(a.text):`${n(Math.min(a.v,a.goal))} / ${n(a.goal)}`}</span></div>`}).join('')}</div></div>`;
    {const titles=this.earnedTitles();if(titles.length>1){
      const row=document.createElement('div');row.className='opTitles';row.innerHTML='<span>Titles</span>'+titles.map(t=>`<button type="button" class="opTitle${t===this.state.title?' on':''}" data-title="${esc(t)}">${esc(t)}</button>`).join('');
      row.addEventListener('click',ev=>{const b=ev.target.closest('[data-title]');if(!b)return;this.state.title=b.dataset.title;this.state.titles=titles;this.save();this.renderHeader?.();this.renderFactions()});
      op.querySelector('.opIdent')?.appendChild(row)}}
    factionGridEl.append(nets,op)
  }
  itemIcon(id){
    const common='viewBox="0 0 48 48" aria-hidden="true" focusable="false"';
    const key=this.items[id]?.icon||id;
    const paths={
      shieldBooster:'<path d="M24 3 40 9v12c0 11-6 18-16 24C14 39 8 32 8 21V9Z"/><path d="M17 20h14v12H17Z"/><path d="M20 17v3M28 17v3M20 32v3M28 32v3"/><path d="M24 22v8M20 26h8"/><path d="M12 13h5M31 13h5"/>',
      // v3074 (Dave: graphics I don't like). A proper missile, nose up and right, fins at the tail and
      // a lock reticle ahead of it.
      homingMissile:'<g transform="rotate(-38 22 27)"><path d="M10 24h20l7 3-7 3H10Z"/><path d="M14 24l-5-6h4l5 6M14 30l-5 6h4l5-6"/><path d="M30 24v6"/><path d="M3 25h4M2 29h5" stroke-dasharray="2 2"/></g><circle cx="37" cy="11" r="5"/><path d="M37 3v4M37 15v4M29 11h4M41 11h4"/>',
      shieldExtender:'<path d="M24 3 40 9v12c0 11-6 18-16 24C14 39 8 32 8 21V9Z"/><path d="M24 13v16M16 21h16"/><path d="M8 10 3 8v12M40 10l5-2v12"/>',
      // v3074: the shield with a charge arrow running round a bolt.
      shieldRecharger:'<path d="M24 4 39 10v11c0 10-6 17-15 22C15 38 9 31 9 21V10Z"/><path d="M31.4 17.5A9 9 0 1 0 33 24"/><path d="M28 16.5l3.6 1 1-3.8"/><path d="M25 16l-4 8h5l-3 7"/>',
      laserCooler:'<path d="M8 14h32v20H8Z"/><path d="M14 20h20M14 28h20"/><path d="M16 9v5M24 7v7M32 9v5M16 34v5M24 34v7M32 34v5"/>',
      targetingComputer:'<circle cx="24" cy="24" r="13"/><circle cx="24" cy="24" r="4"/><path d="M24 4v8M24 36v8M4 24h8M36 24h8"/>',
      pulseLaser:'<path d="M4 20h18v8H4Z"/><path d="M22 22h8M22 26h8"/><path d="M32 22h12M32 26h12" stroke-dasharray="3 3"/><path d="M8 20v-5h8v5"/>',
      nanitePatch:'<path d="M24 3 40 9v12c0 11-6 18-16 24C14 39 8 32 8 21V9Z"/><circle cx="18" cy="20" r="2"/><circle cx="28" cy="18" r="2"/><circle cx="23" cy="28" r="2"/><path d="M18 20l10-2-5 10Z"/>',
      decoyFlare:'<circle cx="24" cy="12" r="5"/><path d="M24 17v24M24 41l-8-8M24 41l8-8"/><path d="M12 10l-6-3M36 10l6-3M14 18l-7 2M34 18l7 2"/>',
      overcharge:'<path d="M26 3 10 26h11l-4 19 19-27H25Z"/>',
      empBurst:'<circle cx="24" cy="24" r="5"/><circle cx="24" cy="24" r="12" stroke-dasharray="4 3"/><circle cx="24" cy="24" r="19" stroke-dasharray="3 5"/>',
      // v3074: a carrier missile low left breaking into four seekers fanning out ahead.
      clusterMissile:'<g transform="rotate(-38 16 32)"><path d="M6 29h14l5 3-5 3H6Z"/><path d="M9 29l-3-4h3l3 4M9 35l-3 4h3l3-4"/></g><path d="M25 22l6-12M27 24l12-8M28 27l14-2M28 30l12 6" stroke-dasharray="2 3"/><path d="M29 12l2-2 1 3M37 15l2 1-2 2M40 23l2 2-3 1M38 34l2 2-3 0"/>',
      flightStabilizer:'<path d="M6 24h36M24 6v36"/><path d="m10 17 14-8 14 8-14 5Z"/><path d="m12 31 12 8 12-8"/>'
    };
    const body=paths[key]||'<path d="M8 8h32v32H8Z"/><path d="M13 24h22"/>';
    return `<svg ${common}>${body}</svg>`
  }
  frameIcon(frame){
    // v3074 (Dave: graphics I don't like; picked from an audition). The frame from above with its
    // hardpoints drawn on: a pod under the wings for each consumable, a square on the spine for each
    // internal. This replaced the 2/1 font lettering, which came out bold and filled.
    const c=clamp(frame?.consumables||1,1,5),i=clamp(frame?.internals||1,1,4);
    const xs=({1:[24],2:[13.5,34.5],3:[13.5,24,34.5],4:[10.5,17.5,30.5,37.5],5:[10.5,17.5,24,30.5,37.5]})[c];
    const pods=xs.map(x=>{const y=+(32-5*(1-Math.abs(x-24)/18)).toFixed(1);return `<path d="M${x-1.5} ${y}v6h3v-6"/>`}).join('');
    const spine=Array.from({length:i},(_,k)=>`<path d="M22.5 ${12+k*3.8}h3v3h-3Z"/>`).join('');
    return `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 6 42 32l-18-5-18 5Z"/><path d="M24 6v6"/>${pods}${spine}</svg>`
  }
  marketProducts(){const order={frame:0,weapon:1,consumable:2,internal:3};return [...Object.values(this.frames).filter(f=>f.id!=='AX-1'&&!f.unique).map(f=>({...f,productType:'frame'})),...this.shop.map(it=>({...it,productType:it.slot}))].sort((a,b)=>a.tier-b.tier+(a.tier===b.tier?((order[a.productType]??9)-(order[b.productType]??9)||a.price-b.price):0))}
  // v2310 (Dave: the market was awkward). One filter row (kind tabs with counts, and
  // "Available" or "Everything"), short two-line rows grouped under grade headers,
  // and the detail panel leads with what the item does and ends with the purchase box.
  // Picking a row swaps only the detail, so the list keeps its scroll position.
  marketKindName(p){return p.productType==='frame'?'Frame':({consumable:'Consumable',weapon:'Weapon',internal:'Internal'}[p.slot]||'Gear')}
  marketTierOpensAt(tier){return ({2:2,3:5,4:9,5:14})[tier]||1}
  marketVisible(p,kind=this.marketKindView){
    if(kind!=='all'&&p.productType!==kind)return false;
    if(this.marketTierView==='all')return true;
    const a=this.productAccess(p);return !!(a.ok||a.order||a.owned)
  }
  renderShop(){
    const oldList=shopGridEl.querySelector('.marketList'),keepScroll=oldList?oldList.scrollTop:0;
    shopGridEl.innerHTML='';
    if(this.marketTierView!=='all')this.marketTierView='accessible';
    if(!this.marketKindView)this.marketKindView='all';
    const all=this.marketProducts();
    const kinds=[['all','All'],['frame','Frames'],['weapon','Weapons'],['consumable','Consumables'],['internal','Internals']];
    const access=this.marketAccessTier(),boost=this.favourTierBoost(),ai=this.tierInfo(access);
    const shelfIn=access>=3?this.shelfChangesIn():0,ord=this.state.marketOrder,ordP=ord?(this.frames[ord.id]||this.items[ord.id]):null,ordN=this.orderWait();
    const status=[`Market access <b>${ai.name} (${ai.roman})</b>`];
    if(boost)status.push(`favour lifts you ${boost} grade${boost===1?'':'s'}`);
    if(shelfIn)status.push(`shelf changes in ${shelfIn} contract${shelfIn===1?'':'s'}`);
    if(ordP)status.push(`<b>${ordP.name}</b> on order, arrives in ${ordN} contract${ordN===1?'':'s'}`);
    const toolbar=document.createElement('div');toolbar.className='marketToolbar';
    toolbar.innerHTML=`<div class="marketBar"><div class="marketFilterRow kindFilters">${kinds.map(([v,l])=>{const n=all.filter(p=>this.marketVisible(p,v)).length;return `<button type="button" data-market-kind="${v}" class="${this.marketKindView===v?'active':''}">${l} <span class="marketCount">${n}</span></button>`}).join('')}</div><div class="marketFilterRow marketShow">${[['accessible','Available'],['all','Everything']].map(([v,l])=>`<button type="button" data-market-tier="${v}" class="${this.marketTierView===v?'active':''}">${l}</button>`).join('')}</div></div><div class="marketAccessSummary">${status.join(' · ')}</div>`;
    toolbar.querySelectorAll('[data-market-tier]').forEach(btn=>btn.addEventListener('click',()=>{this.marketTierView=btn.dataset.marketTier;this.renderShop()}));
    toolbar.querySelectorAll('[data-market-kind]').forEach(btn=>btn.addEventListener('click',()=>{this.marketKindView=btn.dataset.marketKind;this.renderShop()}));
    shopGridEl.appendChild(toolbar);

    const products=all.filter(p=>this.marketVisible(p));
    if(!products.length){const empty=document.createElement('div');empty.className='marketEmpty';empty.textContent=this.marketTierView==='all'?'Nothing of this kind is sold.':'Nothing of this kind is open to you yet. Choose Everything to see what is coming.';shopGridEl.appendChild(empty);return}
    if(!products.some(p=>p.id===this.selectedMarketProductId))this.selectedMarketProductId=products[0].id;

    const layout=document.createElement('div');layout.className='catalogLayout marketCatalog';
    const list=document.createElement('div');list.className='catalogList marketList';list.setAttribute('aria-label','Market products');
    const detail=document.createElement('section');detail.className='catalogDetail marketDetail';
    const rows=[];let lastTier=0;
    for(const p of products){
      if(p.tier!==lastTier){lastTier=p.tier;const t=this.tierInfo(p.tier),h=document.createElement('div');h.className=`marketGroup ${this.tierClass(p.tier)}`;
        h.innerHTML=`<span>${t.name} (${t.roman})</span>${p.tier>access?`<em>opens around level ${this.marketTierOpensAt(p.tier)}</em>`:''}`;list.appendChild(h)}
      const a=this.productAccess(p),isFrame=p.productType==='frame',price=this.marketPrice(p),discounted=price<p.price,stores=isFrame?0:(this.state.inventory[p.id]||0);
      const offered=!a.ok&&a.order&&this.openOfferFor(p.id),active=isFrame&&this.state.drone===p.id;
      const tag=active?'Flying':(a.owned||isFrame&&this.state.ownedFrames.includes(p.id)?'Owned':(a.ok?(a.shelf?'On the shelf':'In stock'):(a.onOrder?'On order':(offered?'Offered in mail':(a.order?'Order':'Locked')))));
      const tagClass=a.ok||a.owned?'':(a.order?'order':'bad');
      const row=document.createElement('button');row.type='button';row.dataset.id=p.id;
      row.className=`catalogRow marketRow ${this.tierClass(p.tier)}${a.ok||a.order||a.owned?'':' locked'}${p.id===this.selectedMarketProductId?' selected':''}`;
      row.innerHTML=`<span class="marketRowTop"><span class="catalogRowTitle">${p.name}</span><b class="marketRowPrice${discounted?' discount':''}">CR ${price.toLocaleString()}${p.slot==='consumable'?' each':''}</b></span><span class="marketRowBottom"><span>${this.marketKindName(p)}${stores?` · ${stores} in stores`:''}</span><b class="${tagClass}">${tag}</b></span>`;
      row.addEventListener('click',()=>pick(p.id));rows.push(row);list.appendChild(row)
    }
    const pick=(id,focus=false)=>{
      this.selectedMarketProductId=id;
      for(const r of rows){const on=r.dataset.id===id;r.classList.toggle('selected',on);if(on){if(focus)r.focus();r.scrollIntoView({block:'nearest'})}}
      this.renderMarketDetail(detail,products.find(x=>x.id===id))
    };
    list.addEventListener('keydown',ev=>{
      if(ev.key!=='ArrowDown'&&ev.key!=='ArrowUp')return;ev.preventDefault();
      const i=rows.findIndex(r=>r.dataset.id===this.selectedMarketProductId),j=clamp(i+(ev.key==='ArrowDown'?1:-1),0,rows.length-1);
      pick(rows[j].dataset.id,true)
    });
    this.renderMarketDetail(detail,products.find(x=>x.id===this.selectedMarketProductId));
    layout.append(this.wrapCatalogScroller(list,'catalogScrollHost marketScrollHost'),detail);shopGridEl.appendChild(layout);
    if(keepScroll)list.scrollTop=keepScroll
  }
  renderMarketDetail(detail,p){
    if(!p){detail.innerHTML='';return}
    const access=this.productAccess(p),isFrame=p.productType==='frame',owned=isFrame?this.state.ownedFrames.includes(p.id):(this.state.inventory[p.id]||0),active=isFrame&&this.state.drone===p.id;
    const tier=this.tierInfo(p.tier),icon=isFrame?this.frameIcon(p):this.itemIcon(p.id),meta=isFrame?`Frame · ${tier.name} (${tier.roman})`:(p.kind||`${this.marketKindName(p)} · ${tier.name} (${tier.roman})`);
    const specs=isFrame?`<div class="frameSpecs"><span>${p.shields} shields</span><span>${p.consumables} consumable</span><span>${p.internals} internal</span></div><div class="frameBonus">${p.bonusText}</div>`:'';
    const faction=p.faction?`<div class="factionAccess">${p.factionName} · rep ${p.repReq}</div>`:'';
    const compare=!isFrame&&p.slot==='weapon'?this.weaponCompareHtml(p):'';
    const price=this.marketPrice(p),discounted=price<p.price,money=this.state.money;
    const have=isFrame?(active?'You are flying this frame':(owned?'You own this frame. Select it in the Drone bay':'')):(p.slot==='consumable'?`In stores: ${owned} charge${owned===1?'':'s'}. Packs of ${this.packSize(p)} per slot`:(owned?`In stores: ${owned}`:''));
    detail.className=`catalogDetail marketDetail ${this.tierClass(p.tier)}${access.ok||access.order||access.owned?'':' locked'}`;
    detail.innerHTML=`<div class="shopItemHead"><div class="itemIconFrame"><div class="shopItemIcon">${icon}</div></div><div><h3>${p.name}</h3><div class="missionFaction">${meta}</div></div></div><div class="catalogDetailDesc">${p.note}</div><div class="marketBuyBox"><div class="marketBuyHead"><div class="shopPrice">CR ${price.toLocaleString()}${p.slot==='consumable'?' each':''}${discounted?` <span class="mailDiscount">mail discount, was CR ${p.price.toLocaleString()}</span>`:''}</div><div class="shopAccess ${access.ok||access.owned?'':(access.order?'order':'bad')}">${access.reason}</div></div>${have?`<div class="shopOwned">${have}</div>`:''}<div class="marketBuyRow"><button class="marketBuyPrimary" type="button" ${(!access.ok||active||owned&&isFrame||money<price)?'disabled':''}>${isFrame?`Buy frame · CR ${price.toLocaleString()}`:`Buy one · CR ${price.toLocaleString()}`}</button></div><div class="marketWallet">You have CR ${money.toLocaleString()}</div></div>${specs||faction||compare?`<div class="marketSpecs">${specs}${faction}${compare}</div>`:''}`;
    const buyBtn=detail.querySelector('.marketBuyPrimary'),buyRow=detail.querySelector('.marketBuyRow'),note=t=>{const d=document.createElement('div');d.className='shopShort';d.textContent=t;buyRow.after(d)};
    if(!isFrame&&p.slot==='consumable'){
      const pack=this.packSize(p)||Number(p.pack)||1,unit=Number(p.price)||0,one=price+unit*(pack-1),five=price+unit*(pack*5-1);
      buyBtn.textContent=`Buy pack of ${pack} · CR ${one.toLocaleString()}`;buyBtn.disabled=!access.ok||money<one;
      const b5=document.createElement('button');b5.type='button';b5.className='marketBuySecondary';b5.disabled=!access.ok||money<five;
      b5.textContent=`Buy 5 packs · CR ${five.toLocaleString()}`;buyRow.appendChild(b5);
      buyBtn.addEventListener('click',()=>this.buyItem(p.id,pack));b5.addEventListener('click',()=>this.buyItem(p.id,pack*5));
      if(access.ok&&money<one)note(`Not enough credits. You need CR ${(one-money).toLocaleString()} more`);
    }else if(access.order&&!(isFrame&&owned)){
      // Not on the shelf: order it, or see the contact offer for it.
      const n=this.orderWait(),other=this.state.marketOrder&&!access.onOrder?(this.frames[this.state.marketOrder.id]||this.items[this.state.marketOrder.id]):null;
      buyBtn.disabled=!!access.onOrder||!!other||money<price||this.equipmentLocked();
      buyBtn.textContent=access.onOrder?`On order · arrives in ${n} contract${n===1?'':'s'}`:`Order · CR ${price.toLocaleString()} · arrives in 2 contracts`;
      buyBtn.addEventListener('click',()=>this.placeOrder(p.id));if(access.onOrder)buyBtn.classList.add('onOrder');
      if(access.onOrder){const c=document.createElement('button');c.type='button';c.className='marketBuySecondary';c.textContent='Cancel order · full refund';c.addEventListener('click',()=>this.cancelOrder());buyRow.appendChild(c)}
      else if(other)note(`One order at a time. ${other.name} is on order`);
      else if(money<price)note(`Not enough credits. You need CR ${(price-money).toLocaleString()} more`);
      const offer=this.openOfferFor(p.id);
      if(offer){const b=document.createElement('button');b.type='button';b.className='marketBuySecondary';b.textContent=`Offered in mail · CR ${Number(offer.reward.price).toLocaleString()} · open mail`;b.addEventListener('click',()=>this.setPanel('mail',{mailId:offer.id}));buyRow.appendChild(b)}
    }else{
      buyBtn.addEventListener('click',()=>isFrame?this.buyFrame(p.id):this.buyItem(p.id));
      if(access.ok&&!active&&!(owned&&isFrame)&&money<price)note(`Not enough credits. You need CR ${(price-money).toLocaleString()} more`);
    }
  }
  // Pure stat calculation for the drone bay (and hover comparisons): no state change.
  droneStats({weapon=null,internals=null}={}){
    const frame=this.activeFrame(),w=this.items[weapon||this.state.weaponLoadout]||this.items.laser1;
    const ints=(internals||this.state.internalLoadout.slice(0,this.internalSlotCount())).map(id=>this.items[id]).filter(Boolean);
    const sum=k=>ints.reduce((n,it)=>n+(Number(it[k])||0),0),prod=k=>ints.reduce((n,it)=>n*(Number(it[k])||1),1);
    return {
      shields:frame.shields+sum('shieldBonus'),
      regen:Math.max(1.2,8*(Number(frame.regenMult)||1)*prod('regenMult')),regenDelay:this.hasSkill('quickRegen')?2:4,
      damage:Number(w.damage)||1,burst:4+(Number(frame.burstBonus)||0)+sum('burstBonus'),
      aim:(Number(frame.aimMult)||1)*prod('aimMult'),
      bolt:(this.hasSkill('pointDefence')?1.5:1)*(Number(frame.boltTolMult)||1)*prod('aimMult'),
      lock:.48*(this.hasSkill('fastLock')?.5:1)*(Number(frame.lockMult)||1)
    }
  }
  statRows(st){
    const pct=v=>`${v>=1?'+':''}${Math.round((v-1)*100)}%`;
    return [
      ['shields','SHIELDS',st.shields,String(st.shields),true],
      ['damage','DAMAGE / PULSE',st.damage,String(st.damage),true],
      ['burst','PULSES / BURST',st.burst,String(st.burst),true],
      ['regen','SHIELD REBUILD',-st.regen,`${st.regen.toFixed(1)} s each · starts ${st.regenDelay} s`,true],
      ['aim','HIT TOLERANCE',st.aim,pct(st.aim),true],
      ['bolt','PROJECTILE TOLERANCE',st.bolt,pct(st.bolt),true],
      ['lock','LOCK TIME',-st.lock,`${st.lock.toFixed(2)} s`,true]
    ]
  }
  renderWorkshop(){
    if(!workshopGridEl)return;this.normalizeLoadout();workshopGridEl.innerHTML='';
    const locked=this.equipmentLocked(),cap=this.activeSlotCount(),internalCap=this.internalSlotCount(),frame=this.activeFrame();
    const leftColumn=document.createElement('div');leftColumn.className='workshopColumn workshopColumnLeft';
    const rightColumn=document.createElement('div');rightColumn.className='workshopColumn workshopColumnRight';
    workshopGridEl.append(leftColumn,rightColumn);
    if(this.pendingMission&&!this.currentMission){
      const m=this.pendingMission,card=document.createElement('article');card.className='workshopCard workshopMission';
      card.innerHTML=`<h3>Contract prepared</h3><div class="missionFaction">${this.missionClientName(m)} · ${m.title}</div><div class="missionDesc">${m.description}</div><div class="stageLine">${m.stages.join(' → ')}</div><div class="missionMeta"><span>Pay <b>CR ${m.pay.toLocaleString()}</b></span><span>XP <b>${m.xp}</b></span><span>Risk <b>${m.risk}</b></span></div><div class="workshopActions"><button type="button" data-cancel>Cancel contract</button></div>`;
      card.querySelector('[data-cancel]').addEventListener('click',()=>{const back=m.private?'mail':'missions';this.pendingMission=null;this.render();this.setPanel(back)});leftColumn.appendChild(card);
    }
    // ---- Drone card: frame, live stats, slots ----
    const drone=document.createElement('article');drone.className=`workshopCard bayDrone ${this.tierClass(frame.tier)}`;
    const ownedFrames=this.state.ownedFrames.map(id=>this.frames[id]).filter(Boolean).sort((a,b)=>a.tier-b.tier||a.price-b.price);
    const stats=this.droneStats();
    drone.innerHTML=`<div class="bayHead"><div><h3>${frame.name}</h3><div class="missionFaction">${locked?'DEPLOYED · BAY LOCKED':'AT BASE · READY FOR FITTING'}</div></div>${ownedFrames.length>1?`<button type="button" class="frameMenuBtn ${this.frameMenuOpen?'open':''}" data-frame-menu ${locked?'disabled':''} aria-expanded="${this.frameMenuOpen?'true':'false'}">FRAMES ${ownedFrames.length}<svg class="chev" viewBox="0 0 12 7" aria-hidden="true"><path d="M1 1 L6 6 L11 1"/></svg></button>`:''}</div>
      ${this.frameMenuOpen&&!locked&&ownedFrames.length>1?`<div class="frameMenu">${ownedFrames.map(f=>`<button type="button" data-frame-select="${f.id}" class="frameRow ${this.tierClass(f.tier)} ${f.id===frame.id?'active':''}"><span>${f.name}</span><small>${f.bonusText||''}</small></button>`).join('')}</div>`:''}
      <div class="frameTrait">${frame.bonusText}</div>
      <div class="bayStats">${this.statRows(stats).map(([k,label,,text])=>`<div class="bayStat" data-stat="${k}"><span>${label}</span><b>${text}</b><i></i></div>`).join('')}</div>
      <div class="baySlotHead">WEAPON</div><div class="baySlots weaponSlot"></div>
      <div class="baySlotHead">CONSUMABLES <span>${cap>1?`MMB fires slot 1 · keys 1 to ${cap}`:'MMB or key 1 fires it'}</span></div><div class="baySlots consumableSlots"></div>
      <div class="baySlotHead">INTERNALS</div><div class="baySlots internalSlots"></div>
      <div class="bayRestock"></div>`;
    // v3036 (Dave: with a lot of frames it becomes awkward): one FRAMES button opens a list of the
    // owned frames (code, name, trait), however many there are. Picking one closes it.
    drone.querySelector('[data-frame-menu]')?.addEventListener('click',()=>{this.frameMenuOpen=!this.frameMenuOpen;this.render()});
    drone.querySelectorAll('[data-frame-select]').forEach(b=>b.addEventListener('click',()=>{this.frameMenuOpen=false;if(b.classList.contains('active'))this.render();else this.selectFrame(b.dataset.frameSelect)}));
    const slotBtn=(cls,key,item,label,sub,onClick,extra='')=>{
      const b=document.createElement('button');b.type='button';b.className=`baySlot ${cls}${item?' '+this.tierClass(item.tier):' empty'}${!onClick&&!locked?' static':''}`;b.disabled=locked;if(!onClick)b.tabIndex=-1;
      b.innerHTML=`<span class="baySlotKey">${key}</span><span class="baySlotIcon">${this.itemIcon(item?.id||null)}</span><span class="baySlotName">${label}</span><span class="baySlotSub">${sub}</span>${extra}`;
      if(onClick)b.addEventListener('click',onClick);return b
    };
    const wId=locked?this.activeWeapon:(this.state.weaponLoadout||'laser1'),wItem=this.items[wId]||this.items.laser1;
    drone.querySelector('.weaponSlot').appendChild(slotBtn('weapon','W',wItem,wItem.name,`${wItem.damage} dmg / pulse${wItem.free?'':' · click to unfit'}`,!wItem.free&&!locked?()=>this.unloadSlot(0,'weapon'):null));
    const cWrap=drone.querySelector('.consumableSlots');
    for(let i=0;i<cap;i++){
      const id=(locked?this.activeLoadout:this.state.loadout)[i],item=id?this.items[id]:null;
      const n=locked?this.slotCharges(i):(this.state.loadoutCharges[i]||0),pack=this.packSize(item);
      const pips=item?`<span class="packPips">${Array.from({length:pack},(_,k)=>`<i class="${k<n?'on':''}"></i>`).join('')}</span>`:'';
      cWrap.appendChild(slotBtn('consumable',i===0?'MMB':String(i+1),item,item?item.name:'EMPTY',item?`${n}/${pack} charges${n<pack?' · restock':''}`:'fit from stock',item&&!locked?()=>this.unloadSlot(i,'consumable'):null,pips));
    }
    const iWrap=drone.querySelector('.internalSlots');
    for(let i=0;i<internalCap;i++){
      const id=(locked?this.activeInternalLoadout:this.state.internalLoadout)[i],item=id?this.items[id]:null;
      iWrap.appendChild(slotBtn('internal',`I${i+1}`,item,item?item.name:'EMPTY',item?item.note:'fit from stock',item&&!locked?()=>this.unloadSlot(i,'internal'):null));
    }
    const rs=drone.querySelector('.bayRestock');
    if(!locked){
      const plan=this.restockPlan(),buys=plan.plan.reduce((n,p)=>n+p.buy,0),blocked=plan.plan.reduce((n,p)=>n+p.blocked,0);
      const msg=!plan.plan.length?'All packs full.':(buys?`Launch will buy ${buys} charge${buys===1?'':'s'} · CR ${plan.cost.toLocaleString()}${this.hasSkill('quartermaster')?' (15% off)':''}`:'Stock covers every pack.');
      rs.innerHTML=`<label class="restockToggle"><input type="checkbox" ${this.state.autoRestock?'checked':''}> AUTO-RESTOCK BEFORE LAUNCH</label><span class="restockNote ${this.state.autoRestock?'':'off'}">${this.state.autoRestock?msg:'Off · packs launch as they are.'}${blocked?` · ${blocked} not on sale to you`:''}</span>`;
      rs.querySelector('input').addEventListener('change',e=>{this.state.autoRestock=e.target.checked;this.save();this.renderWorkshop()});
    }
    rightColumn.appendChild(drone);
    // ---- Inventory: stacked, grouped, sorted best first ----
    const inv=document.createElement('article');inv.className='workshopCard bayInventory';
    const groups=[['weapon','WEAPONS'],['consumable','CONSUMABLES · stock in charges'],['internal','INTERNALS']];
    const stockTotal=Object.entries(this.state.inventory||{}).filter(([id,n])=>n>0&&this.items[id]).length;
    inv.innerHTML=`<div class="inventoryHeader"><div><h3>Stores</h3><div class="missionFaction">${locked?'LOCKED WHILE DEPLOYED':'CLICK TO FIT · POINT AT AN ITEM TO COMPARE'}</div></div><div class="inventoryCount">${stockTotal} LINE${stockTotal===1?'':'S'}</div></div>${groups.map(([g,l])=>`<div class="bayGroupHead">${l}</div><div class="bayGroup" data-group="${g}"></div>`).join('')}`;
    const statEls=[...drone.querySelectorAll('.bayStat')];
    const clearCompare=()=>statEls.forEach(el=>{el.classList.remove('up','down');el.querySelector('i').textContent=''});
    const compare=item=>{
      clearCompare();let alt=null;
      if(item.slot==='weapon')alt=this.droneStats({weapon:item.id});
      else if(item.slot==='internal'){
        const ints=this.state.internalLoadout.slice(0,internalCap),free=ints.indexOf(null);
        if(free<0)return;ints[free]=item.id;alt=this.droneStats({internals:ints})
      }else return;
      const now=this.statRows(stats),next=this.statRows(alt);
      next.forEach(([k,,v,text],i)=>{const d=v-now[i][2];if(Math.abs(d)<1e-6)return;const el=statEls[i];el.classList.add(d>0?'up':'down');el.querySelector('i').textContent=`→ ${text}`})
    };
    for(const [g] of groups){
      const host=inv.querySelector(`[data-group="${g}"]`);
      const items=Object.values(this.items).filter(it=>it.slot===g&&!it.free&&(this.state.inventory[it.id]||0)>0).sort((a,b)=>b.tier-a.tier||a.name.localeCompare(b.name));
      if(!items.length){host.innerHTML=`<div class="bayEmpty">${g==='weapon'?'Mk I pulse laser is always fitted. Better emitters are sold in the market.':'Nothing in stores.'}</div>`;continue}
      for(const it of items){
        const n=this.state.inventory[it.id]||0,b=document.createElement('button');b.type='button';b.className=`bayItem ${this.tierClass(it.tier)}`;
        const fitted=g==='consumable'?this.state.loadout.slice(0,cap).includes(it.id):false;
        b.disabled=locked;
        b.innerHTML=`<span class="bayItemIcon">${this.itemIcon(it.id)}</span><span class="bayItemName">${it.name}</span><span class="bayItemCount">×${n}</span><span class="bayItemNote">${it.note}</span><span class="bayItemAct">${g==='consumable'?(fitted?'TOP UP PACK':`FIT PACK OF ${this.packSize(it)}`):(g==='weapon'?'FIT WEAPON':'FIT')}</span>`;
        b.addEventListener('click',()=>this.tryEquip(it.id));
        b.addEventListener('pointerenter',()=>compare(it));b.addEventListener('pointerleave',clearCompare);
        // v2810: a sell line under each spare item. The first click asks, the second sells.
        const wrap=document.createElement('div');wrap.className='bayItemWrap';wrap.dataset.item=it.id;wrap.appendChild(b);
        if(!it.unique){
          const price=this.sellPrice(it),sell=document.createElement('button');sell.type='button';sell.className='baySell';sell.disabled=locked;
          const idle=`SELL ONE · CR ${price.toLocaleString()}`;sell.textContent=idle;let armed=false,timer=null;
          sell.addEventListener('click',()=>{
            if(!armed){armed=true;sell.classList.add('armed');sell.textContent=`CLICK AGAIN TO SELL · CR ${price.toLocaleString()}`;clearTimeout(timer);timer=setTimeout(()=>{armed=false;sell.classList.remove('armed');sell.textContent=idle},3000);return}
            clearTimeout(timer);this.sellItem(it.id)});
          wrap.appendChild(sell)
        }
        host.appendChild(wrap)
      }
    }
    leftColumn.appendChild(inv);
    if(this.pendingMission&&!this.currentMission){
      const launchDock=document.createElement('div');launchDock.className='workshopLaunchDock';
      launchDock.innerHTML='<button type="button" class="workshopLaunchPrimary" data-workshop-launch>LAUNCH MISSION</button>';
      launchDock.querySelector('[data-workshop-launch]').addEventListener('click',()=>this.launchMission(this.pendingMission.id));workshopGridEl.appendChild(launchDock)
    }
  }
  skillIcon(kind){
    const common='viewBox="0 0 32 32" aria-hidden="true"';
    const paths={
      wrench:'<path d="M20 4a7 7 0 0 0-7 9L4 22l6 6 9-9a7 7 0 0 0 9-7l-5 3-4-4 3-5a7 7 0 0 0-2-2Z"/><path d="M7 22l3 3"/>',
      power:'<path d="M18 2 7 18h8l-2 12 12-17h-8Z"/>',
      coil:'<path d="M4 9h5c5 0 5 14 10 14h9"/><path d="M4 23h5c5 0 5-14 10-14h9"/><path d="M8 5v22M24 5v22"/>',
      burst:'<path d="M3 8h16M3 16h22M3 24h16"/><path d="m20 5 7 3-7 3M26 13l4 3-4 3M20 21l7 3-7 3"/>',
      shield:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="M10 12h12"/>',
      repair:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="M16 10v11M10.5 15.5h11"/>',
      repairFast:'<path d="M16 4a11 11 0 1 1-8 3"/><path d="M4 4v7h7"/><path d="M16 10v12M10 16h12"/>',
      bus:'<path d="M6 6h20v20H6Z"/><path d="M10 2v4M16 2v4M22 2v4M10 26v4M16 26v4M22 26v4M2 10h4M2 16h4M2 22h4M26 10h4M26 16h4M26 22h4"/>',
      rack:'<path d="M5 8h22v18H5Z"/><path d="M5 14h22M16 17v7M12.5 20.5h7"/><path d="M10 5h12"/>',
      plug:'<path d="M10 3v8M22 3v8M7 10h18v5a9 9 0 0 1-18 0Z"/><path d="M16 24v6"/>',
      drone:'<path d="M4 22 16 6l12 16-12-5Z"/><path d="M8 22h16M16 17v10"/>',
      dronePlus:'<path d="M3 22 14 7l11 15-11-5Z"/><path d="M7 22h14M14 17v10M25 6v8M21 10h8"/>',
      briefcase:'<path d="M4 10h24v17H4Z"/><path d="M11 10V6h10v4M4 17h24M13 17v3h6v-3"/>',
      insurance:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="M11 16h10M16 10v12"/>',
      down:'<path d="M6 8h20M8 14h16M11 20h10"/><path d="m12 24 4 4 4-4"/>',
      cover:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="m10 16 4 4 8-9"/>',
      handshake:'<path d="m3 13 7-6 6 4 6-2 7 6"/><path d="m7 17 7 7c2 2 4 1 5-1l2 1c2 1 4-1 3-3l2-1c2-1 1-4-1-5l-7-5"/><path d="m10 7-6 10"/>',
      credits:'<circle cx="16" cy="16" r="11"/><path d="M21 11c-2-2-8-2-8 1 0 4 8 2 8 6 0 3-6 4-10 1M16 7v18"/>',
      starCoin:'<circle cx="16" cy="16" r="12"/><path d="m16 8 2.2 5 5.5.5-4.2 3.6 1.3 5.4-4.8-2.9-4.8 2.9 1.3-5.4-4.2-3.6 5.5-.5Z"/>',
      rep:'<path d="M5 25h22M7 21l6-6 4 3 8-10"/><path d="M20 8h5v5"/>',
      network:'<circle cx="6" cy="16" r="3"/><circle cx="16" cy="7" r="3"/><circle cx="26" cy="16" r="3"/><circle cx="16" cy="25" r="3"/><path d="m8 14 6-5M18 9l6 5M24 18l-6 5M14 23l-6-5"/>',
      dossier:'<path d="M7 4h18v24H7Z"/><path d="M11 9h10M11 14h7M11 23l3-3 3 3 5-6"/>',
      priority:'<path d="M6 5h20v22H6Z"/><path d="M10 10h12M10 15h8"/><path d="m20 20 2 4 4 .5-3 2.5"/>',
      agent:'<circle cx="16" cy="9" r="5"/><path d="M7 28c1-8 4-12 9-12s8 4 9 12M4 28h24"/>',
      joystick:'<circle cx="16" cy="7" r="3"/><path d="M16 10v11M8 27h16M11 21h10l3 6H8Z"/>',
      turn:'<path d="M5 23c3-10 9-15 19-14"/><path d="m20 5 5 4-4 5"/><circle cx="8" cy="23" r="2"/>',
      threat:'<path d="M16 3 29 25H3Z"/><path d="M16 10v8M16 22v1"/>',
      ace:'<path d="m16 3 3.4 8.2 8.9.7-6.8 5.8 2.1 8.7-7.6-4.6-7.6 4.6 2.1-8.7-6.8-5.8 8.9-.7Z"/>',
      crosshair:'<circle cx="16" cy="16" r="8"/><path d="M16 2v8M16 22v8M2 16h8M22 16h8"/>',
      trigger:'<path d="M4 16h16M4 11h12M4 21h12"/><path d="m22 10 7 6-7 6"/>',
      skull:'<path d="M8 20c-3-2-4-5-4-8a12 12 0 0 1 24 0c0 3-1 6-4 8v5H8Z"/><circle cx="12" cy="13" r="2.5"/><circle cx="20" cy="13" r="2.5"/><path d="M13 25v-3M19 25v-3"/>',
      streak:'<path d="M4 26 11 16l5 5 12-15"/><path d="M22 6h6v6"/><path d="M4 30h24"/>',
      fireball:'<circle cx="19" cy="13" r="6"/><path d="M14 17 4 27M15 21l-6 8M11 14 3 19"/><path d="m18 8 3 5-3 5"/>',
      regen:'<path d="M16 4a11 11 0 1 1-8 3"/><path d="M4 4v7h7"/><path d="M16 10v12M10 16h12"/>',
      laststand:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="M16 9v9M16 22v1"/>',
      lock:'<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="3"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/><path d="m8 8 3 3M24 8l-3 3"/>',
      crate:'<path d="M4 10h24v17H4Z"/><path d="M4 10 9 4h14l5 6M12 16h8M16 10v17"/>',
      chain:'<path d="M5 25 17 13"/><path d="m13 13h4v4"/><path d="M19 13 27 5"/><path d="m23 5h4v4"/><circle cx="18" cy="12" r="3"/>',
      policy:'<path d="M16 3 27 7v8c0 7-4 11-11 14C9 26 5 22 5 15V7Z"/><path d="m10 16 4 4 8-8"/>',
      cycle:'<path d="M7 10a11 11 0 0 1 18-2"/><path d="m25 3 1 7-7-1"/><path d="M25 22a11 11 0 0 1-18 2"/><path d="m7 29-1-7 7 1"/>'
    };
    return `<svg ${common}>${paths[kind]||paths.wrench}</svg>`
  }
  renderPerks(){
    const avail=this.skillPointsAvailable(),total=this.skillPointsTotal(),spent=this.skillPointsSpent(),locked=this.equipmentLocked();
    const notice=this.state.skillRefundNotice?`<div class="skillNotice"><span>THE SKILL TREE HAS BEEN REBUILT. YOUR POINTS HAVE BEEN REFUNDED: SPEND THEM AGAIN BELOW.</span><button type="button" data-dismiss-notice>OK</button></div>`:'';
    perkGridEl.innerHTML=`${notice}<div class="skillTreeStatus"><span>SKILL POINTS <b>${avail}</b> / ${total}</span><span>SPENT <b>${spent}</b></span><button type="button" data-respec ${locked||!this.state.skills.length||this.state.money<this.respecCost()?'disabled':''}>RESET SKILLS · CR ${this.respecCost().toLocaleString()}</button></div><div class="skillColumns"></div>`;
    perkGridEl.querySelector('[data-dismiss-notice]')?.addEventListener('click',()=>{this.state.skillRefundNotice=false;this.save();this.renderPerks()});
    perkGridEl.querySelector('[data-respec]')?.addEventListener('click',()=>this.respecSkills());
    const host=perkGridEl.querySelector('.skillColumns');
    for(const col of this.skillColumns){
      const c=document.createElement('section');c.className=`skillColumn col-${col.id}`;
      c.innerHTML=`<div class="skillColumnHead"><h3>${col.name}</h3><span>${col.blurb}</span></div>`;
      for(const card of this.skillCards.filter(k=>k.col===col.id).sort((a,b)=>a.row-b.row)){
        const rank=this.skillRank(card.id),max=card.ranks.length,next=this.nextSkillRank(card.id),can=this.skillCanBuy(card.id)&&!locked;
        const el=document.createElement('article');el.className=`skillCard${rank?' owned':''}${rank===max?' maxed':''}${can?' available':''}`;
        el.innerHTML=`<div class="skillCardHead"><span class="skillCardIcon">${this.skillIcon(card.icon)}</span><b>${card.name}</b><span class="rankPips">${card.ranks.map((r,i)=>`<i class="${i<rank?'on':''}"></i>`).join('')}</span></div>
          ${card.ranks.map((r,i)=>`<p class="${i<rank?'have':''}">${max>1?`<em>R${i+1}</em> `:''}${r.text}</p>`).join('')}
          <button type="button" ${can?'':'disabled'}>${rank===max?'LEARNED':(can?`LEARN · ${next.cost} SP`:(locked?'LOCKED WHILE DEPLOYED':`NEEDS ${next.cost} SP`))}</button>`;
        el.querySelector('button').addEventListener('click',()=>this.purchaseSkill(card.id));
        c.appendChild(el)
      }
      host.appendChild(c)
    }
  }
  renderProgressionSandbox(){
    const host=document.getElementById('progressionSandbox');if(!host)return;
    const lvl=this.levelForXP(),normal=this.normalMarketTier(),access=this.marketAccessTier(),reps=Object.values(this.factions);
    host.innerHTML=`<div class="sandboxSummary"><span>LEVEL <b>${lvl}</b></span><span>XP <b>${this.state.xp.toLocaleString()}</b></span><span>MARKET <b>${this.tierInfo(access).name.toUpperCase()}</b></span><span>RISK CEILING <b>${this.maxContractRisk()}</b></span></div>
      <div class="sandboxRow"><label>Level <input type="range" min="1" max="20" step="1" value="${clamp(lvl,1,20)}" data-sandbox-level><output data-sandbox-level-value>${lvl}</output></label><button type="button" data-sandbox-level-apply>Set level</button></div>
      <div class="sandboxRow"><label>XP <input type="number" min="0" step="100" value="${Math.round(this.state.xp)}" data-sandbox-xp></label><button type="button" data-sandbox-xp-apply>Apply XP</button></div>
      <div class="sandboxRow"><label>Credits <input type="number" min="0" step="1000" value="${Math.round(this.state.money)}" data-sandbox-money></label><button type="button" data-sandbox-money-apply>Apply credits</button></div>
      <div class="sandboxPresets"><span>JUMP TO TEST BAND</span>${[[1,'Surplus',12000],[3,'Licensed',40000],[6,'Military',140000],[10,'Experimental',480000],[15,'Partition',1600000]].map(([l,n,c])=>`<button type="button" data-sandbox-preset="${l}" data-cash="${c}">${n}</button>`).join('')}</div>
      <div class="sandboxRepGrid">${reps.map(f=>`<label><span>${f.name}</span><input type="range" min="-100" max="100" step="5" value="${f.rep}" data-sandbox-rep="${f.id}"><output>${f.rep>0?'+':''}${f.rep}</output></label>`).join('')}</div>
      <div class="sandboxNote">TEMPORARY TEST CONTROLS · normal market band ${this.tierInfo(normal).name}; favour/skills currently lift access by ${this.favourTierBoost()} tier${this.favourTierBoost()===1?'':'s'}.</div>`;
    const levelSlider=host.querySelector('[data-sandbox-level]'),levelOut=host.querySelector('[data-sandbox-level-value]');
    levelSlider.addEventListener('input',()=>levelOut.textContent=levelSlider.value);
    const refresh=()=>{this.generateContractBoard();this.normalizeLoadout();this.save();this.render()};
    host.querySelector('[data-sandbox-level-apply]').addEventListener('click',()=>{this.state.xp=this.xpForLevel(levelSlider.value);refresh()});
    host.querySelector('[data-sandbox-xp-apply]').addEventListener('click',()=>{this.state.xp=Math.max(0,Number(host.querySelector('[data-sandbox-xp]').value)||0);refresh()});
    host.querySelector('[data-sandbox-money-apply]').addEventListener('click',()=>{this.state.money=Math.max(0,Math.round(Number(host.querySelector('[data-sandbox-money]').value)||0));this.save();this.render()});
    host.querySelectorAll('[data-sandbox-preset]').forEach(b=>b.addEventListener('click',()=>{this.state.xp=this.xpForLevel(Number(b.dataset.sandboxPreset));this.state.money=Number(b.dataset.cash)||this.state.money;refresh()}));
    host.querySelectorAll('[data-sandbox-rep]').forEach(sl=>{const out=sl.parentElement.querySelector('output');sl.addEventListener('input',()=>out.textContent=`${Number(sl.value)>0?'+':''}${sl.value}`);sl.addEventListener('change',()=>{const f=this.factions[sl.dataset.sandboxRep];if(f)f.rep=Number(sl.value)||0;refresh()})})
  }
  render(){this.evaluateMailTriggers();this.renderHeader();this.renderMissions();this.renderFactions();this.renderMail();this.renderShop();this.renderWorkshop();this.renderPerks();this.renderProgressionSandbox();this.updateMailBadge()}
  // v470: refused actions always say why on screen (Dave). One notice line under the tabs.
  hubNotice(text,kind='warn'){
    if(typeof document==='undefined'||!text)return;
    let el=document.getElementById('hubNotice');
    if(!el){const tabs=document.getElementById('campaignTabs');if(!tabs)return;el=document.createElement('div');el.id='hubNotice';el.setAttribute('role','status');tabs.insertAdjacentElement('afterend',el)}
    el.className=`hubNotice ${kind}`;el.textContent=String(text);el.hidden=false;
    clearTimeout(this.hubNoticeTimer);this.hubNoticeTimer=setTimeout(()=>{el.hidden=true},4200)
  }
  equipRefusal(id){
    const item=this.items[id];if(!item)return 'That item is not in your stores.';
    if(this.equipmentLocked())return 'Your drone is deployed. Fitting is locked until it returns.';
    if(!(this.state.inventory[id]>0))return `No ${item.name} left in stores.`;
    if(item.slot==='internal'){const n=this.internalSlotCount();return `${n===1?'Your only internal slot is':`All ${n} internal slots are`} full. Click a fitted internal to remove it first.`}
    if(item.slot==='consumable'){const n=this.activeSlotCount();return `${n===1?'Your only consumable slot holds':`All ${n} consumable slots hold`} other items. Click a fitted slot to unload it first.`}
    return `${item.name} cannot be fitted right now.`
  }
  tryEquip(id){const ok=this.equipItem(id);if(!ok)this.hubNotice(this.equipRefusal(id));return ok}
  prepareMission(id){
    if(this.currentMission){this.hubNotice('A mission is in flight. Return to flight and finish or abandon it first.');return false}const m=this.missions.find(x=>x.id===id);if(!m||!m.implemented)return false;
    // v590: say so when this replaces a contract already prepared in the drone bay.
    const prev=this.pendingMission&&this.pendingMission.id!==m.id&&!this.pendingMission.devGroundTest?this.pendingMission:null;
    this.pendingMission=m;this.render();this.setPanel('workshop');
    if(prev)this.hubNotice(`Now preparing ${m.title}. ${prev.title} is back ${prev.storyContractId||prev.voxMailId?'in Mail':'on the board'}.`,'info');
    return true
  }
  // DEV ground tests (factory assault / dune trial) go through the normal workshop so
  // the tester picks a loadout (Dave), then launch straight into the scene: no
  // checkpoint transit, no rewards, gear returned afterwards.
  prepareDevGroundTest(kind){
    if(this.currentMission||this.pendingMission)return false;
    const factory=kind==='factory';
    this.pendingMission={id:`dev_ground_${kind}_${Date.now().toString(36)}`,devGroundTest:kind,implemented:true,private:false,clientName:'DEV test',
      title:factory?'Factory assault (test)':'Dune armour trial (test)',
      description:factory?'Mission 12 prototype. Six red generators, shield domes, bunker, long tunnel, reactor, escape.':'Dune field armour trial.',
      stages:factory?['Surface','Bunker','Tunnel','Reactor','Escape']:['Dunes'],pay:0,xp:0,risk:'DEV',difficulty:3};
    this.render();this.showHub('workshop');this.setPanel('workshop');return true
  }
  launchDevGroundTest(m){
    this.currentMission=m;this.pendingMission=null;this.currentStageIndex=0;this.deployLoadout();this.open=false;campaignShell.classList.remove('open');this.updateGearHud();
    level=Math.max(1,Number(m.difficulty)||1);audio.music.setMode('violent');audio.resetMissionVoices();
    reset({deferMissionStart:true});paused=false;document.body.classList.remove('paused','cheating');last=performance.now();
    if(typeof requestFlightPointerLock==='function')requestFlightPointerLock(true);
    if(m.devGroundTest==='factory')groundAssault.beginFactory();else groundAssault.begin();
    canvas.focus()
  }
  finishDevGroundTest(success,lost=false,abandoned=false){
    const m=this.currentMission;if(!m?.devGroundTest)return false;
    if(typeof groundAssault!=='undefined'&&groundAssault.active){groundAssault.reset();surfaceBunkerActive=false;entryBunkerWorldZ=Infinity}
    this.beginPostMissionVoiceHold();this.recoverUnusedLoadout(true);
    this.currentMission=null;this.pendingMission=null;this.currentStageIndex=0;this.returnRestock=null;this.restoreFrameLoadout();this.updateGearHud();this.save();
    if(!success)audio.playVoice('missionFailed',{once:true,priority:true});
    mode=success?'victory':'idle';paused=true;document.body.classList.add('paused');
    const note=success&&lost?'Reactor down, drone lost. As the story mission this is a success plus an insurance claim. DEV test: nothing charged, gear returned.':'DEV test. Rewards, reputation and equipment unchanged; unused gear returned.';
    this.showDebrief({success,heading:success?'DEV TEST COMPLETE':(abandoned?'DEV TEST ABANDONED':'DEV TEST ENDED'),title:m.title,pay:0,xp:0,liability:0,reason:note,returnPanel:'dev'});
    return true
  }
  // v3006 (Dave: it still went to the Free Traders depot). OSD contracts made before v3005,
  // waiting on the board or in a favour mail, still carry the depot route. Give them an OSD
  // destination when they launch, as a new contract would get (picket or Resolute at random).
  // v3043: the Helix orbital biolab stage that replaces a depot handoff on Helix work.
  helixIntakeModule(dep,cargoKind){
    return{type:'helix_biolab_approach',label:'Helix Orbital Biolab',difficulty:dep?.difficulty||1,navDistance:720,navX:48,navY:-12,labScale:34,planetRadius:290,
      revealRadius:220,hatchCaptureRadius:92,hatchStandOff:15.5,hatchOpenSeconds:.82,deliverySeconds:2.35,hatchCloseSeconds:.74,turnSeconds:1.78,clearDistance:58,
      message:'PROCEED TO HELIX ORBITAL BIOLAB',hud:'HELIX BIOLAB',markerLabel:'HELIX BIOLAB',deliveryVoice:cargoKind==='data'?'dataTransferComplete':'helixSampleDelivered'}
  }
  routeOldOsdDelivery(m){
    if(!m||!m.templateId||!Array.isArray(m.modules))return;
    const dep=m.modules.find(s=>s?.type==='free_traders_depot_terminal');if(!dep||dep.facility)return;
    // v3042: QuickBite contracts from before the hub go to the hub too.
    if(m.faction==='quickbite'){const dest='the QuickBite dispatch hub';dep.facility='quickbite';
      for(const s of m.modules)if(s?.type==='space_transit'&&/FREIGHT DEPOT/.test(String(s.hud||'')+String(s.message||'')))Object.assign(s,{message:'HEADING TO QUICKBITE DISPATCH',hud:'TO QUICKBITE HUB'});
      if(typeof m.description==='string')m.description=m.description.split(String(m.destination||'the Compact freight depot')).join(dest);m.destination=dest;return}
    if(m.faction==='jackals'){const dest='a quiet locker on a derelict freighter';dep.facility='jackals';
      for(const s of m.modules)if(s?.type==='space_transit'&&/FREIGHT DEPOT/.test(String(s.hud||'')+String(s.message||'')))Object.assign(s,{message:'HEADING TO THE DEAD DROP',hud:'TO DEAD DROP'});
      if(typeof m.description==='string')m.description=m.description.split(String(m.destination||'the Compact freight depot')).join(dest);m.destination=dest;return}
    if(m.faction==='helix'){const dest='the Helix orbital biolab',i=m.modules.indexOf(dep);m.modules[i]=this.helixIntakeModule(dep,dep.cargoKind);
      for(const s of m.modules)if(s?.type==='space_transit'&&/FREIGHT DEPOT/.test(String(s.hud||'')+String(s.message||'')))Object.assign(s,{message:'HEADING TO HELIX BIOLAB',hud:'TO HELIX BIOLAB'});
      if(typeof m.description==='string')m.description=m.description.split(String(m.destination||'the Compact freight depot')).join(dest);m.destination=dest;return}
    if(m.faction!=='security')return;
    const cruiser=Math.random()<.5,dest=cruiser?'the OSD battlecruiser Resolute':'the OSD picket fort';
    dep.facility=cruiser?'osdCruiser':'osd';
    for(const s of m.modules)if(s?.type==='space_transit'&&/FREIGHT DEPOT/.test(String(s.hud||'')+String(s.message||'')))Object.assign(s,cruiser?{message:'HEADING TO THE RESOLUTE',hud:'TO RESOLUTE'}:{message:'HEADING TO OSD PICKET',hud:'TO OSD PICKET'});
    if(typeof m.description==='string')m.description=m.description.split(String(m.destination||'the Compact freight depot')).join(dest);
    m.destination=dest
  }
  launchMission(id){
    const m=this.pendingMission?.id===id?this.pendingMission:this.missions.find(x=>x.id===id);if(!m||!m.implemented||this.currentMission)return;
    if(m.devGroundTest){this.launchDevGroundTest(m);return}
    this.routeOldOsdDelivery(m);
    this.missionHits=0;this.missionBounty=null;
    this.achievementsAtLaunch=new Set(Object.keys(this.state.achievements||{}));   // v1730: the debrief lists what this job earned
    this.currentMission=m;this.pendingMission=null;this.currentStageIndex=0;this.deployLoadout();this.open=false;campaignShell.classList.remove('open');this.updateGearHud();
    level=Math.max(1,Number(m.difficulty)||1);

    // Every contract and every composed stage enters through one shared checkpoint transit.
    audio.music.setMode(m.musicMode||(m.family==='food_delivery'?'calm':'violent'));
    audio.resetMissionVoices();
    reset({deferMissionStart:true});
    paused=false;document.body.classList.remove('paused');last=performance.now();
    // launchMission is entered from the player's launch click, so this is the
    // reliable browser user gesture for Pointer Lock. The lock is retained across
    // transit/autopilot but only direct flight consumes relative mouse movement.
    if(typeof requestFlightPointerLock==='function')requestFlightPointerLock(true);
    missionTransit.start(m);
  }
  // v2820 (Dave: a grade 5 reward for 100% standing with any network, and mail any that were
  // missed on startup). The first time a network reaches 100 its contact registers a grade 5
  // piece to you: a frame goes to the hangar, an item to the stores, with a letter in Mail.
  checkStandingRewards(){
    const R={
      security:{id:'OSD-5A',from:'Kudo Shang · Orbital Security Directorate',subject:'Registered to you: OSD-5 Aegis',body:[
        'X. Your record with the Directorate is now the best on file. That is not flattery. I checked.',
        'The OSD-5 Aegis is a command frame. We do not build many and we do not sell any. One is now registered to you. It is in your hangar.',
        'Thirteen shields and a fire-control suite that makes you a harder target. If you lose it, it comes back. The Directorate looks after its own.']},
      trade:{id:'compactCharter',from:'Corvella Pallis · Free Traders Compact',subject:'Babe. The Charter.',body:[
        'Sweetie, the whole Compact trusts you now. Do you know how rare that is? I have been in this business twenty years and they still check my receipts.',
        'So I had the Charter made out in your name. Fit it and every pack you carry is full again at each new stage of a job. Never run dry on my account.',
        'It is in your stores. It is not for sale, it is not for sharing, and if you lose it I will simply get you another. Kisses.']},
      jackals:{id:'jackalsCrown',from:'Cassian Erivan-Snade · Red Jackal Combine',subject:'A crown, for services rendered',body:[
        'X. The Combine does not hand out trust. It is earned slowly and lost quickly. You have earned all of it.',
        "The Jackal's Crown is the Ripper finished properly. Heavier shots, the same appetite for armour, a quicker cycle, and every hit leaps to the next fighter along. It is in your stores.",
        'It is registered to you and to nobody else. Should it be lost, it will find its way back. Discretion is assumed.']},
      helix:{id:'HLX-5C',from:'Navira Derris · Helix Industrial Group',subject:'Chimera: one unit, assigned to you',body:[
        'X. Your standing with Helix is now complete. I did not know that was possible either, so I have filed a note about it.',
        'The Helix-5 Chimera is an experimental frame with a field bus we cannot yet explain. Four internal bays and shields that rebuild a fifth faster. It is in your hangar.',
        'It is registered to you and will be recovered if your drone is destroyed. Please do not take it apart. We already tried.']},
      quickbite:{id:'expressLane',from:'Nyxo Malloc · QuickBite',subject:'YOU ARE EMPLOYEE OF FOREVER',body:[
        'X!!! QuickBite loves you one hundred per cent. Corporate made me measure it. It is one hundred.',
        'Here is the Express Lane. Extra consumable slot AND your packs get a charge every new stage, like a free refill but for explosions. It is in your stores.',
        'It is yours forever and cannot be sold, returned or eaten. If your drone explodes we send it back. That is our promise. Please rate us five stars.']}
    };
    const flags=this.state.mailFlags;flags.standingRewards=flags.standingRewards||{};let any=false;
    for(const[fid,r]of Object.entries(R)){
      const f=this.factions[fid];if(!f||(Number(f.rep)||0)<100||flags.standingRewards[fid])continue;
      const p=this.frames[r.id]||this.items[r.id];if(!p)continue;
      flags.standingRewards[fid]=true;this.grantHardware(r.id);any=true;
      this.enqueueMail({id:`standing100_${fid}`,from:r.from,subject:r.subject,category:'gift',priority:'high',
        body:[...r.body,`${p.name}: ${p.bonusText||p.note}`],actions:[{type:'panel',panel:'workshop',label:'OPEN DRONE BAY'}]});
    }
    if(any)this.save();return any
  }
  applyRep(factionId,delta){
    const f=this.factions[factionId];if(!f)return;
    const before=f.rep,oldLabel=this.repLabel(before);f.rep=clamp(f.rep+delta,-100,100);const newLabel=this.repLabel(f.rep);
    if(f.rep>=100)this.checkStandingRewards();
    if(oldLabel!==newLabel){
      const direction=f.rep>before?'improved':'dropped';
      this.enqueueMail({id:`rep_${f.id}_${this.state.completed}_${f.rep}_${Date.now().toString(36)}`,from:`${f.name} · Network Office`,subject:`Standing ${direction}: ${newLabel}`,category:'network',priority:'normal',body:[`Your standing with ${f.name} has ${direction}.`,`Current status: ${newLabel} (${f.rep>0?'+':''}${f.rep}).`,...[globalThis.AgentXContactNotes?.tierLine?.(f.id,newLabel,f.rep>before)].filter(Boolean)]})
    }
  }
  makeDevTemplatePreview(templateId,factionId,setting=null){
    const template=this.missionTemplate(templateId);if(!template)return null;
    const m=this.makeTemplateContract(template,999,{faction:factionId,setting});if(!m)return null;
    // A DEV preview is a real generated contract, but it is not put on the public
    // board or made pending until the tester explicitly accepts it.
    m.id=`dev_template_${template.id}_${Date.now().toString(36)}_${((Math.random()*0xffff)|0).toString(36)}`;
    m.devTemplateTest=true;
    return m
  }
  launchDevTemplateTest(templateId,factionId,options={}){
    if(this.currentMission||this.pendingMission)return false;
    const template=this.missionTemplate(templateId);if(!template)return false;
    let m=options?.mission||null;
    // Only accept a supplied preview if it still matches the selected template/faction.
    if(!m||m.templateId!==templateId||m.faction!==factionId)m=this.makeDevTemplatePreview(templateId,factionId);
    if(!m)return false;
    m.devTemplateTest=true;m.devForceFollowUp=!!options.forceFollowUp;
    this.pendingMission=m;
    this.launchMission(m.id);
    return true
  }
  finishDevTemplateTest(success,reason='',abandoned=false){
    const m=this.currentMission;if(m?.devGroundTest)return this.finishDevGroundTest(success,false,abandoned);if(!m?.devTemplateTest)return false;
    this.beginPostMissionVoiceHold();asteroidField.stop();
    if(success)this.queueContractMail(m,0);
    else this.queueContractFailureMail(m,abandoned?'abandoned':'failed',reason||'DEV template test ended.');
    this.recoverUnusedLoadout(true);
    this.currentMission=null;this.pendingMission=null;this.currentStageIndex=0;this.returnRestock=null;this.restoreFrameLoadout();this.updateGearHud();
    this.save();
    if(!success)audio.playVoice('missionFailed',{once:true,priority:true});
    mode=success?'victory':'idle';paused=true;document.body.classList.add('paused');
    this.showDebrief({success,heading:success?'DEV TEMPLATE TEST COMPLETE':(abandoned?'DEV TEMPLATE TEST ABANDONED':'DEV TEMPLATE TEST ENDED'),title:m.title,pay:0,xp:0,liability:0,reason:'DEV test. Campaign rewards, reputation, equipment and contract board unchanged.',returnPanel:'dev'});
    return true
  }
  // opts.droneLost: the objective was achieved but the drone was destroyed after it
  // (Dave: kill the reactor, die on the way out = success + an insurance bill).
  completeCurrentMission(opts={}){
    if(!this.currentMission)return false;const droneLost=!!opts.droneLost;
    if(this.currentMission.devGroundTest)return this.finishDevGroundTest(true,droneLost);
    if(this.currentMission.devTest&&typeof scenarioFlow!=='undefined')return scenarioFlow.finishDevelopmentMission(true);
    if(this.currentMission.devTemplateTest)return this.finishDevTemplateTest(true);
    if(this.currentMission.training)return this.finishTraining(true,'Exercise objectives completed.');
    this.beginPostMissionVoiceHold();routeDiversion?.reset?.();
    const lostFrameId=this.state.drone,lostFrameExcess=droneLost?this.frameReplacementExcess(lostFrameId):0;
    const lostConsumables=droneLost?this.activeLoadout.filter((id,i)=>id&&this.slotCharges(i)>0):[],lostInsured=droneLost?[...this.activeInternalLoadout.filter(Boolean),...(this.activeWeapon&&this.activeWeapon!=='laser1'?[this.activeWeapon]:[])]:[];
    const m=this.currentMission,faction=this.factions[m.faction]||null;
    const jackalSettlement=(m.family==='jackal_party_delivery'&&typeof jackalDelivery!=='undefined'&&jackalDelivery?.settlement)?jackalDelivery.settlement():null;
    const templateCivilian=this.templateCivilianSettlement(m),settlement=jackalSettlement||templateCivilian;
    const actualPay=settlement?Math.max(0,Math.round((m.pay*settlement.payMultiplier)/50)*50):m.pay;
    // Route encounter fought and survived: hazard pay on top of the contract fee.
    // v480: route-encounter hazard pay is replaced by bounties for the kills themselves.
    const hazardPay=0,bounty=this.bountySummary(),bountyCr=bounty?.cr||0,bountyXp=bounty?.xp||0;this.missionBounty=null;
    // Optional diversions investigated on the way (beacons, derelicts, civilians).
    const diversions=(m.diversions||[]).filter(d=>d.outcome!=='ignored'),diversionPay=diversions.reduce((n,d)=>n+(d.pay||0),0),diversionXp=diversions.reduce((n,d)=>n+(d.xp||0),0);
    for(const d of diversions)if(d.rep&&d.repFaction&&!d.repApplied&&this.factions[d.repFaction])this.applyRep(d.repFaction,d.rep);
    asteroidField.stop();
    const levelBefore=this.levelForXP();
    this.state.money+=actualPay+hazardPay+diversionPay+bountyCr;this.state.xp+=m.xp+diversionXp+bountyXp;this.state.completed++;
    {const st=this.stats();st.bountyEarned=(st.bountyEarned||0)+bountyCr;if(!m.private&&m.risk>=10)st.contracts.elite=(st.contracts.elite||0)+1;if(diversions.some(d=>d.main&&d.outcome==='surveyed'))st.latticeQuiet=(st.latticeQuiet||0)+1;
      // v1920: counted here, on success, so a drone lost later in the job does not count them.
      if(!m.blackContract&&diversions.some(d=>d.main&&d.outcome==='escorted'))st.convoysSafe=(st.convoysSafe||0)+1;
      if(diversions.some(d=>d.main&&d.kind==='customs'&&d.outcome==='clean'))st.customsClean=(st.customsClean||0)+1;
      for(const d of diversions)if(d.main&&d.kind==='spill'){st.spillPods=(st.spillPods||0)+(d.pods||0);if(d.podsTotal&&d.pods>=d.podsTotal*.9)st.spillTidy=(st.spillTidy||0)+1}
      if(m.ambushSurvived){st.asteroidAmbushes=(st.asteroidAmbushes||0)+1;st.routeEncounters=(st.routeEncounters||0)+1}st.diversionsInvestigated=(st.diversionsInvestigated||0)+diversions.filter(d=>!d.side&&!d.main&&d.outcome!=='ignored'&&d.outcome!=='fired'&&d.outcome!=='abandoned').length;   /* v1430: ignored ones and firing on a migration are not investigations */st.landBeacons=(st.landBeacons||0)+diversions.filter(d=>d.kind==='landBeacon').length;st.latticesPassed=(st.latticesPassed||0)+(m.diversions||[]).filter(d=>d.kind==='lattice'&&d.outcome==='ignored').length;st.cachesClaimed=(st.cachesClaimed||0)+diversions.filter(d=>d.kind==='cache'&&!d.side&&d.outcome!=='tracker').length;if(m.routeEncounter)st.routeEncounters=(st.routeEncounters||0)+1;if(m.templateId){const bt=st.contracts.byTemplate||(st.contracts.byTemplate={});bt[m.templateId]=(bt[m.templateId]||0)+1}if(m.favourFaction)st.favoursDone=(st.favoursDone||0)+1;st.contracts.done++;if(m.faction)st.contracts.byFaction[m.faction]=(st.contracts.byFaction[m.faction]||0)+1;st.creditsEarned+=actualPay+hazardPay+diversionPay+bountyCr;if(!this.missionHits&&!droneLost)st.cleanRuns++;if(droneLost)st.dronesLost++}this.queueSkillPointReminder();
    let repGain=0;
    if(faction){
      const normalRepGain=Math.max(1,Math.round(8*this.positiveRepMultiplier()));
      repGain=settlement?Math.max(0,Math.round(normalRepGain*settlement.repMultiplier)):normalRepGain;
      if(repGain){
        // Standing is independent per faction (Dave: "it's not EVE Online"): a job only
        // moves the client's standing, never its friends' or rivals'.
        this.applyRep(m.faction,repGain);
      }
      if(templateCivilian?.incidents>0)this.queueTemplateCivilianIncidentMail(m,templateCivilian,actualPay);
      else if(jackalSettlement?.incidents>0)this.queueJackalCivilianIncidentMail(m,jackalSettlement,actualPay);
      else this.queueContractMail(m,repGain);
      if(!settlement||settlement.allowGift){this.maybeQueueFactionGift(m);this.maybeQueueGearOffer(m)}
    }
    this.tickMarket();
    if(m.private)this.handleStoryCompletion(m);
    this.maybeQueueVoxFollowUp(m);
    this.pruneContactOffers();
    this.maybeQueueFavour(m);
    this.maybeQueueVoxWire();
    this.checkAchievements();
    if(droneLost){
      this.noteRecoveredFrame(lostFrameId);if(!this.frameAlwaysKept(lostFrameId)){this.state.ownedFrames=this.state.ownedFrames.filter(id=>id!==lostFrameId);if(!this.state.ownedFrames.includes('AX-1'))this.state.ownedFrames.unshift('AX-1');this.state.drone='AX-1'}
      this.clearActiveLoadout();this.currentMission=null;this.currentStageIndex=0;this.returnRestock=null;this.normalizeLoadout();this.updateGearHud();
      if(!m.private)this.replaceContract(m.id);
      this.evaluateMailTriggers();paused=true;document.body.classList.add('paused');
      this.state.pendingInsurance={title:m.title,reason:`Objective complete · CR ${actualPay.toLocaleString()} paid · drone destroyed`,destroyedFrameId:lostFrameId,frameExcess:lostFrameExcess,lostConsumables,insuredItems:this.keepUniqueHardware(lostInsured),returnPanel:m.private?'mail':'missions',resolved:{}};this.save();
      this.showInsuranceRecovery(this.state.pendingInsurance);return true
    }
    this.recoverUnusedLoadout(true);
    this.currentMission=null;this.currentStageIndex=0;this.returnRestock=null;this.restoreFrameLoadout(this.state.drone,true);this.updateGearHud();
    if(!m.private)this.replaceContract(m.id);
    this.evaluateMailTriggers();this.save();
    mode='victory';paused=true;document.body.classList.add('paused');
    const penalty=templateCivilian?.incidents>0
      ?(templateCivilian.assaults>0?`${templateCivilian.assaults} civilian traffic assault${templateCivilian.assaults===1?'':'s'} · settlement penalised`:`${templateCivilian.collisions} civilian traffic incident${templateCivilian.collisions===1?'':'s'} · settlement penalised`)
      :(jackalSettlement?.incidents>0?(jackalSettlement.incidents>=3?`${jackalSettlement.incidents} civilian incidents · Red Jackal refused payment`:`${jackalSettlement.incidents} civilian incident${jackalSettlement.incidents===1?'':'s'} · Red Jackal cut the settlement`):'');
    // v1730: the debrief shows a level-up, how far the next level is, and achievements earned.
    this.checkAchievements();
    const progress=this.debriefProgress(levelBefore);
    this.showDebrief({success:true,progress,title:m.title,pay:actualPay,hazardPay,hazardLabel:m.routeEncounter?.nav||'',bounty,diversions,standing:this.standingChanges([[m.faction,repGain],...diversions.filter(v=>v.rep&&v.repFaction).map(v=>[v.repFaction,v.rep])]),xp:m.xp+diversionXp+bountyXp,liability:0,reason:penalty,returnPanel:m.private?'mail':'missions'});
    return true;
  }
  failCurrentMission(reason='Mission failed'){
    if(!this.currentMission)return false;
    if(this.currentMission.devGroundTest)return this.finishDevGroundTest(false,true);
    if(this.currentMission.devTest&&typeof scenarioFlow!=='undefined')return scenarioFlow.finishDevelopmentMission(false,reason);
    if(this.currentMission.devTemplateTest)return this.finishDevTemplateTest(false,reason,false);
    if(this.currentMission.training)return this.finishTraining(false,reason||'Simulation ended.');
    this.beginPostMissionVoiceHold();this.queueSkillPointReminder();routeDiversion?.reset?.();
    const m=this.currentMission,destroyedFrameId=this.state.drone,frameExcess=this.frameReplacementExcess(destroyedFrameId);
    const lostConsumables=this.activeLoadout.filter((id,i)=>id&&this.slotCharges(i)>0).map((id,i)=>id),insuredItems=this.keepUniqueHardware([...this.activeInternalLoadout.filter(Boolean),...(this.activeWeapon&&this.activeWeapon!=='laser1'?[this.activeWeapon]:[])]);
    asteroidField.stop();this.state.failed++;{const st=this.stats();st.contracts.failed++;if(/destroy/i.test(reason))st.dronesLost++}const civilian=this.templateCivilianSettlement(m);if(this.factions[m.faction])this.applyRep(m.faction,-2-(civilian?.failureRepPenalty||0));this.queueContractFailureMail(m,'failed',reason);this.queueStoryRetryMail(m,'failed');
    // AX-1 is always supplied free. A destroyed premium frame must be claimed at
    // the same excess rate as permanent hardware or the operator falls back to AX-1.
    this.noteRecoveredFrame(destroyedFrameId);
    if(!this.frameAlwaysKept(destroyedFrameId)){
      this.state.ownedFrames=this.state.ownedFrames.filter(id=>id!==destroyedFrameId);
      if(!this.state.ownedFrames.includes('AX-1'))this.state.ownedFrames.unshift('AX-1');
      this.state.drone='AX-1';
    }
    this.clearActiveLoadout();
    this.currentMission=null;this.currentStageIndex=0;this.normalizeLoadout();this.updateGearHud();if(!m.private)this.replaceContract(m.id);this.save();
    audio.playVoice('missionFailed',{once:true,priority:true});paused=true;document.body.classList.add('paused');
    // Confirmed kills still pay when the drone is lost (not when a job is abandoned).
    const lostBounty=this.bountySummary();this.missionBounty=null;
    if(lostBounty){this.state.money+=lostBounty.cr;this.state.xp+=lostBounty.xp;this.stats().creditsEarned+=lostBounty.cr;this.stats().bountyEarned=(this.stats().bountyEarned||0)+lostBounty.cr;reason=`${reason} · bounties paid CR ${lostBounty.cr.toLocaleString()} (${lostBounty.text})`}
    this.state.pendingInsurance={title:m.title,reason,destroyedFrameId,frameExcess,lostConsumables,insuredItems,returnPanel:m.private?'mail':'missions',resolved:{}};this.save();
    this.showInsuranceRecovery(this.state.pendingInsurance);return true
  }
  abandonCurrentMission(reason='Contract abandoned'){
    if(!this.currentMission)return false;
    if(this.currentMission.devGroundTest)return this.finishDevGroundTest(false,false,true);
    if(this.currentMission.devTest&&typeof scenarioFlow!=='undefined')return scenarioFlow.finishDevelopmentMission(false,reason);
    if(this.currentMission.devTemplateTest)return this.finishDevTemplateTest(false,reason,true);
    if(this.currentMission.training)return this.finishTraining(false,'Simulator exited.');
    this.beginPostMissionVoiceHold();this.queueSkillPointReminder();routeDiversion?.reset?.();
    const m=this.currentMission;
    asteroidField.stop();
    this.state.failed++;this.stats().contracts.abandoned++;this.missionBounty=null;
    const civilian=this.templateCivilianSettlement(m);
    if(this.factions[m.faction])this.applyRep(m.faction,-2-(civilian?.failureRepPenalty||0));
    this.queueContractFailureMail(m,'abandoned',reason);this.queueStoryRetryMail(m,'abandoned');
    this.recoverUnusedLoadout(true);
    this.currentMission=null;this.currentStageIndex=0;this.returnRestock=null;this.restoreFrameLoadout(this.state.drone,true);this.updateGearHud();
    if(!m.private)this.replaceContract(m.id);
    this.save();
    audio.playVoice('missionFailed',{once:true,priority:true});
    paused=true;document.body.classList.add('paused');
    this.showDebrief({success:false,heading:'Mission abandoned',standing:this.standingChanges([[m.faction,-2-(civilian?.failureRepPenalty||0)]]),title:m.title,pay:0,xp:0,liability:0,reason:`${reason} · drone recovered`,returnPanel:m.private?'mail':'missions'});
    return true
  }
  showInsuranceRecovery(d){
    audio.music.setMode('calm');this.open=true;campaignShell.classList.add('open');campaignResumeBtn.style.display='none';this.updateGearHud();this.renderHeader();this.setPanel('debrief');
    const rate=this.insuranceExcessRate(),trainingDiscount=this.trainingInsuranceDiscount(),destroyedFrame=this.frames[d.destroyedFrameId]||this.frames['AX-1'];
    const claims=(d.insuredItems||[]).map((id,index)=>({index,type:'item',id,item:this.items[id],excess:this.insuredLiability(this.items[id]?.price||0),status:null})).filter(c=>c.item);
    if(!this.frameAlwaysKept(destroyedFrame.id))claims.unshift({index:-1,type:'frame',id:destroyedFrame.id,item:destroyedFrame,excess:d.frameExcess,status:null});
    // Claims already settled before a reload keep their outcome (no double charge).
    const done=(d.resolved&&typeof d.resolved==='object')?d.resolved:{};for(const c of claims)if(done[c.index])c.status=done[c.index];
    const lostNames=(d.lostConsumables||[]).map(id=>this.items[id]?.name||id);
    if(!d.recoveredUniques&&this.pendingRecoveredUniques?.length){d.recoveredUniques=this.pendingRecoveredUniques;this.save()}this.pendingRecoveredUniques=null;
    const claimRows=claims.length?claims.map(c=>`<div class="insuranceItem${c.status?' '+c.status:''}" data-claim="${c.index}"><div><b>${c.item.name}</b><span>${c.type==='frame'?'Frame':'Replacement'} CR ${c.item.price.toLocaleString()} · excess ${Math.round(rate*100)}%${trainingDiscount?' · training benefit -1%':''}</span></div><strong>CR ${c.excess.toLocaleString()}</strong><div class="insuranceActions">${c.status?`<span>${c.status==='recovered'?'RECOVERED':'DECLINED'}</span>`:`<button type="button" data-recover="${c.index}">Pay excess</button><button type="button" data-decline="${c.index}">Decline</button>`}</div></div>`).join(''):'<div class="insuranceNone">No premium frame or permanent fitted equipment was lost.</div>';
    debriefBoxEl.innerHTML=`<h2>Insurance / recovery</h2><div class="missionFaction">${d.title}</div><div class="missionStatus bad">${d.reason||'Drone destroyed'}</div>
      <div class="insuranceFrame"><span>Fallback AX-1 frame</span><b>ALWAYS AVAILABLE · CR 0</b></div>
      <div class="insuranceConsumables"><span>Consumables</span><b>${lostNames.length?`${lostNames.join(' · ')} · LOST`:'NONE FITTED'}</b></div>
      ${d.recoveredUniques?.length?`<div class="insuranceConsumables insuranceUniques"><span>Faction hardware</span><b>${d.recoveredUniques.map(n=>this.escapeHtml(n)).join(' · ')} · RECOVERED FREE · back in stores</b></div>`:''}
      <div class="insuranceHeading">FRAME / PERMANENT EQUIPMENT CLAIMS</div>${claimRows}
      <div class="debriefRow debriefTotal"><span>Current funds</span><span data-insurance-funds>CR ${this.state.money.toLocaleString()}</span></div>
      <div class="insuranceFooter"><span data-insurance-status>${claims.length?'Resolve each claim to continue.':'No claims to resolve.'}</span><button type="button" id="insuranceContinue" ${claims.length?'disabled':''}>${d.returnPanel==='mail'?'Return to mail':'Return to mission board'}</button></div>`;
    const fundsEl=debriefBoxEl.querySelector('[data-insurance-funds]'),statusEl=debriefBoxEl.querySelector('[data-insurance-status]'),continueBtn=debriefBoxEl.querySelector('#insuranceContinue');
    const refresh=()=>{
      fundsEl.textContent=`CR ${this.state.money.toLocaleString()}`;this.renderHeader();
      const unresolved=claims.filter(c=>!c.status).length;continueBtn.disabled=unresolved>0;
      statusEl.textContent=unresolved?`${unresolved} claim${unresolved===1?'':'s'} still to resolve.`:'Claim complete.'
    };
    const resolve=(index,recover)=>{
      const c=claims.find(x=>x.index===index);if(!c||c.status)return;
      const row=debriefBoxEl.querySelector(`[data-claim="${index}"]`);
      if(recover){
        if(this.state.money<c.excess){statusEl.textContent=`Not enough credits to recover ${c.item.name}.`;return}
        this.state.money-=c.excess;this.stats().insurancePaid+=c.excess;
        if(c.type==='frame'){if(!this.state.ownedFrames.includes(c.id))this.state.ownedFrames.push(c.id);this.state.drone=c.id}else this.state.inventory[c.id]=(this.state.inventory[c.id]||0)+1;
        c.status='recovered'
      }else c.status='declined';
      if(this.state.pendingInsurance){this.state.pendingInsurance.resolved=this.state.pendingInsurance.resolved||{};this.state.pendingInsurance.resolved[c.index]=c.status}
      row.classList.add(c.status);row.querySelector('.insuranceActions').innerHTML=`<span>${c.status==='recovered'?'RECOVERED':'DECLINED'}</span>`;this.normalizeLoadout();this.save();refresh()
    };
    debriefBoxEl.querySelectorAll('[data-recover]').forEach(b=>b.addEventListener('click',()=>resolve(Number(b.dataset.recover),true)));
    debriefBoxEl.querySelectorAll('[data-decline]').forEach(b=>b.addEventListener('click',()=>resolve(Number(b.dataset.decline),false)));
    continueBtn.addEventListener('click',()=>{delete this.state.pendingInsurance;this.restoreFrameLoadout(this.state.drone,true);this.save();this.closeMissionDebrief(d.returnPanel||'missions')});refresh()
  }
  // v540: the debrief says how standing moved, since standing now gates agent
  // missions, priority jobs and enforcers. Pairs of [factionId, delta], merged.
  standingChanges(pairs){
    const sum={};for(const [id,d] of pairs||[])if(id&&this.factions[id]&&d)sum[id]=(sum[id]||0)+d;
    return Object.entries(sum).map(([id,d])=>{const f=this.factions[id];return{name:f.name,delta:d,rep:f.rep,label:this.repLabel(f.rep)}})
  }
  // What a finished job changed about the operator: level gained, XP to the next level,
  // and achievements earned since launch.
  xpToNextLevel(){
    const level=this.levelForXP(),th=this.xpThresholds(),xp=Number(this.state.xp)||0;
    const nextAt=level<th.length?th[level]:th[th.length-1]+(level-th.length+1)*10000;
    return Math.max(0,nextAt-xp)
  }
  debriefProgress(levelBefore){
    const level=this.levelForXP(),th=this.xpThresholds(),xp=Number(this.state.xp)||0;
    const nextAt=level<th.length?th[level]:th[th.length-1]+(level-th.length+1)*10000;
    const had=this.achievementsAtLaunch||new Set(Object.keys(this.state.achievements||{})),got=this.state.achievements||{};
    return {level,gained:Math.max(0,level-levelBefore),toNext:Math.max(0,nextAt-xp),points:this.skillPointsAvailable(),
      achievements:this.achievementDefs().filter(a=>got[a.id]!==undefined&&!had.has(a.id)).map(a=>a.name)}
  }
  showDebrief(d){
    audio.music.setMode('calm');
    this.open=true;campaignShell.classList.add('open');campaignResumeBtn.style.display='none';this.updateGearHud();this.renderHeader();this.setPanel('debrief');
    if(d.training){
      debriefBoxEl.innerHTML=`<h2>${d.heading||(d.success?'SIMULATOR COMPLETE':'SIMULATION ENDED')}</h2>
        <div class="missionFaction">${d.title}</div>
        <div class="missionStatus ${d.success?'good':'bad'}">${d.reason||'Training session complete.'}</div>
        <div class="catalogDetailDesc">Simulator sessions do not affect credits, experience, reputation, equipment or contract history.</div>
        <div class="debriefReturnRow"><button id="debriefReturn" type="button">Return to mail</button></div>`;
      debriefBoxEl.querySelector('#debriefReturn').addEventListener('click',()=>this.closeMissionDebrief('mail'));return
    }
    debriefBoxEl.innerHTML=`<h2>${d.heading||(d.success?'Contract complete':'Drone lost')}</h2>
      <div class="missionFaction">${d.title}</div>
      ${d.reason?`<div class="missionStatus bad">${d.reason}</div>`:''}
      <div class="debriefRow"><span>Contract payment</span><span>CR ${d.pay.toLocaleString()}</span></div>
      ${d.bounty?`<div class="debriefRow"><span>Bounties · ${this.escapeHtml(d.bounty.text)}${d.hazardLabel?` · ${this.escapeHtml(d.hazardLabel)}`:''} · +${d.bounty.xp} XP</span><span>CR ${d.bounty.cr.toLocaleString()}</span></div>`:''}
      ${(d.diversions||[]).map(v=>`<div class="debriefRow"><span>${v.main?(v.label||'Survey'):'Diversion'} · ${this.escapeHtml(v.text)}${v.rep?` · standing ${v.rep>0?'+':''}${v.rep}`:''}${v.xp?` · ${v.xp>0?'+':''}${v.xp} XP`:''}</span><span>${v.pay?'CR '+v.pay.toLocaleString():'-'}</span></div>`).join('')}
      ${d.hazardPay>0?`<div class="debriefRow"><span>Hazard pay · ${this.escapeHtml(d.hazardLabel||'route encounter')}</span><span>CR ${d.hazardPay.toLocaleString()}</span></div>`:''}
      <div class="debriefRow"><span>Experience</span><span>${d.xp} XP</span></div>
      ${d.progress?.gained?`<div class="debriefRow debriefLevelUp"><span>LEVEL UP · Operator level ${d.progress.level}${d.progress.points>0?` · ${d.progress.points} skill point${d.progress.points===1?'':'s'} to spend`:''}</span><span>LEVEL ${d.progress.level}</span></div>`:''}
      ${d.progress?`<div class="debriefRow debriefNext"><span>Next level</span><span>${d.progress.toNext.toLocaleString()} XP to go</span></div>`:''}
      ${(d.progress?.achievements||[]).map(n=>`<div class="debriefRow debriefLevelUp"><span>Achievement · ${this.escapeHtml(n)}</span><span>EARNED</span></div>`).join('')}
      ${(d.standing||[]).map(v=>`<div class="debriefRow"><span>Standing · ${this.escapeHtml(v.name)}</span><span class="${v.delta>0?'standUp':'standDown'}">${v.delta>0?'+':''}${v.delta} · now ${v.rep} ${this.escapeHtml(v.label)}</span></div>`).join('')}
      <div class="debriefRow"><span>Drone liability</span><span>${d.liability?'- CR '+d.liability.toLocaleString():'CR 0'}</span></div>
      ${this.returnRestock?.spent>0?`<div class="debriefRow"><span>Consumables restocked</span><span>- CR ${this.returnRestock.spent.toLocaleString()}</span></div>`:''}
      ${this.returnRestock?.missing>0?`<div class="debriefRow"><span>Could not afford</span><span>${this.returnRestock.missing} charge${this.returnRestock.missing===1?'':'s'}</span></div>`:''}
      <div class="debriefRow debriefTotal"><span>Current funds</span><span>CR ${this.state.money.toLocaleString()}</span></div>
      <div class="debriefReturnRow"><button id="debriefReturn" type="button">${d.returnPanel==='mail'?'Return to mail':(d.returnPanel==='dev'?'Return to DEV':'Return to mission board')}</button></div>`;
    debriefBoxEl.querySelector('#debriefReturn').addEventListener('click',()=>this.closeMissionDebrief(d.returnPanel||'missions'));
  }
  // v640: saves live in this browser at this address only (a local copy and the GitHub
  // Pages copy do not share one), so the player can carry a campaign as a file.
  exportSave(){
    this.save();
    const build=(document.querySelector('.buildInfo')?.textContent||'').replace(/^Build\s*/,'');
    const data={game:'vector-space-agent-x',format:1,build,saved:new Date().toISOString(),state:this.state};
    const blob=new Blob([JSON.stringify(data)],{type:'application/json'}),url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=`vector-space-save-L${this.levelForXP()}-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    this.hubNotice('Campaign saved to a file. Keep it somewhere safe.','info')
  }
  // Returns {ok,reason} or {ok,state,summary}; nothing changes until applyImportedSave().
  readSaveFile(text){
    let data;try{data=JSON.parse(text)}catch(_){return{ok:false,reason:'That file is not a Vector Space save.'}}
    const st=data?.game==='vector-space-agent-x'?data.state:(data&&typeof data==='object'&&'xp' in data&&'money' in data&&'reputation' in data?data:null);
    if(!st||typeof st!=='object')return{ok:false,reason:'That file is not a Vector Space save.'};
    const lvl=this.levelForXP(Math.max(0,Number(st.xp)||0));
    return{ok:true,state:st,summary:`Level ${lvl} · CR ${Math.max(0,Math.round(Number(st.money)||0)).toLocaleString()} · ${Math.max(0,Number(st.completed)|0)} contract${(Number(st.completed)|0)===1?'':'s'}${data.saved?` · saved ${String(data.saved).slice(0,10)}`:''}`}
  }
  applyImportedSave(st){
    if(this.currentMission){this.hubNotice('A mission is in flight. Finish or abandon it before loading a save.');return false}
    try{localStorage.setItem(this.storageKey,JSON.stringify(st))}catch(_){this.hubNotice('This browser would not store the save.');return false}
    location.reload();return true
  }
  resetCampaign(){
    this.state=this.defaultState();
    for(const f of Object.values(this.factions))f.rep=this.state.reputation[f.id]||0;
    this.currentMission=null;this.pendingMission=null;this.clearActiveLoadout();this.currentStageIndex=0;this.updateGearHud();
    this.generateContractBoard();this.ensureWelcomeMail();this.state.mailFlags.introShown=false;this.save();this.render();this.setPanel('mail');
  }
}


