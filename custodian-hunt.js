'use strict';
// v3078 THE CUSTODIAN HUNT (Dave: VOX post-story content; Custodian hunt; destroyed, one echo left).
// After Factory Moon, VOX closed the Custodian file. Mara's third letter says she wants it to be X
// she calls when the next factory wakes. A few jobs after that letter the Custodian key answers once,
// and Mara runs three private missions off the books:
//   1 Eleven Seconds   hijacked drones over a VOX relay, search the wrecks, upload the handshake
//   2 The Listening Hulk  ghost lattice, then a Partition signals hulk in a belt, pull its log,
//                      upload at a VOX comms centre
//   3 The Custodian    the command carrier that runs the key: escort, chase, board, pull the key,
//                      the carrier scuttles with its controller aboard, upload at the comms centre
// Step 3 earns the Custodian Key (campaign-content.js). Mara's fourth letter (faction-lore.js)
// follows two jobs later: the key answered once more, from nowhere VOX can place.
// Missions are registered into AgentXStoryContent like the faction chains. CampaignController
// calls evaluate() after each contract and complete() from handleStoryCompletion.
(function(){
  const FROM='Mara Venn · Contractor Services, VOX',LABEL='OPEN VOX CONTRACT';
  // Each step: the flag before it, jobs to wait after that, and the operator level needed.
  const GATES=[{after:'kudo3',gap:4,level:12,needLore:'maraLore3'},{after:'custodian1',gap:2,level:13},{after:'custodian2',gap:2,level:14}];

  const commsCentre=(upload)=>[
    {type:'station_approach',label:'VOX Comms Centre Approach',stationModel:'vox_comms',approachDistance:340,difficulty:4},
    {type:'security_checkpoint',label:'Perimeter Security',transferSeconds:3.25,difficulty:4},
    {type:'station_cleared_approach',label:'Close on Comms Centre',stationModel:'vox_comms',difficulty:4},
    {type:'station_entry',label:'Autopilot Docking',stationModel:'vox_comms',difficulty:4},
    {type:'station_secure_transfer',label:upload,stationModel:'vox_comms',transferSeconds:4.5,difficulty:4},
    {type:'station_departure',label:'Depart VOX Comms Centre',stationModel:'vox_comms',difficulty:4}
  ];

  const MISSIONS=[
    {title:'Eleven Seconds',risk:7,pay:46000,xp:2300,family:'station_defence_recovery',
      description:'The Custodian key answered once, for eleven seconds, through a VOX relay in the outer lanes. Now hijacked wartime drones are flying round the relay. Destroy them, search the wrecks for the one that carried the handshake and upload it through the relay terminal.',
      modules:[{type:'station_defence_recovery',label:'Defend the VOX Relay',stationModel:'relay',approachDistance:275,encounterChance:1,target:9,fighterHp:12,difficulty:5,profile:'hijacked',
        startMessage:'Defend the VOX relay',wreckageSearch:true,useCombatWrecks:true,stationAnchor:true,wreckageCount:6,inspectSeconds:1.7,markerGrowRange:110,captureRadius:26,
        searchPromptText:'Search the wrecks for control records',searchPromptVoice:'searchWrecksForControlRecords',missVoice:'nothingUsefulInThisOne',foundVoice:'controlRecordsRecovered',missText:'Nothing useful in this one',foundText:'Control records recovered',foundHud:'Control records recovered',foundHold:1.15,
        wreckageSearchFlow:{firstResultAlwaysMiss:true},wreckagePresentation:{searchingText:'SEARCHING WRECKAGE',searchingHold:.58,markerLabel:'WRECKAGE',contactsPrefix:'WRECKAGE CONTACTS'},
        externalDataTerminal:true,terminalCaptureRadius:30,terminalStandOff:13,transferSeconds:3.2}],
      stages:['Defend the Relay','Search the Wrecks','Upload the Handshake'],
      offerSubject:'It answered',
      offer:['X. VOX closed the Custodian file. This morning the Custodian key answered.',
        'One handshake, eleven seconds long, through a VOX relay in the outer lanes. Then the relay went quiet and drones that should not exist started flying round it.',
        'Somebody has put wartime drones over that relay under the old key. Destroy them and search the wrecks. One of them carried the handshake. Upload whatever you find through the relay\'s own terminal.',
        'The committee does not know I am sending you. Keep it that way.'],
      completeSubject:'Eleven seconds',
      complete:['The records decrypted. The handshake came from a Partition signals hulk adrift in an asteroid belt.',
        'It is a listening post. It has been listening since before the armistice, and every time the Custodian key spoke, it passed the message on.',
        'Whatever answered through it knows we heard. Expect company next time.'],
      failed:{subject:'The relay is still theirs',body:['The drones took your drone apart. They are still flying round my relay.','Go back. I need what is in those wrecks.']},
      abandoned:{subject:'You left the relay',body:['You pulled out with the drones still on station. They will not stay there forever, and neither will the records.','Go back while there is something to find.']}},

    {title:'The Listening Hulk',risk:8,pay:56000,xp:2700,family:'asteroid_wreck_recovery',
      description:'The signals hulk that relayed the Custodian key sits in an asteroid belt behind a ghost lattice. Break the lattice, cross the belt, destroy the guard drones, get inside the hulk and pull its listening log, then upload it at a VOX communications centre.',
      modules:[
        {type:'fighters',label:'Ghost Lattice',target:6,fighterHp:10,profile:'ghost',difficulty:5,hudTag:'GHOST LATTICE'},
        {type:'asteroid_wreck_recovery',label:'The Listening Hulk',difficulty:5,target:8,fighterHp:12,profile:'rogue',
          combatVoice:'rogueDronesDetected',ambushMessage:'Guard drones! Destroy them.',
          route:{navDistance:560,navX:-14,navY:6,ambushDelay:3.6,navCaptureRadius:68,startMessage:'Proceed to the listening hulk',resumeMessage:'Hulk located. Continue through the field',thinMessage:'Listening hulk ahead. Continue through the belt'},
          wreck:{asset:'leviathanTrueSeparation04',scale:22,spawnDistance:1050,spawnX:-6,spawnY:2,rot:[-.06,-.22,.09],revealDistance:700,
            gapLocal:[0,-.12,2.75],gapCaptureRadius:20,entryLocal:[0,-.15,-.18],entryAutopilotSpeed:16.5,entryAutopilotStop:1.55,
            blackBoxLocal:[0,-.13,-2.64],recorderStopLocal:[0,-.15,-2.10],recorderStopRadius:.65,transferSeconds:3.0,turnSeconds:1.75,interiorAutopilotSpeed:12.5,
            exitLocal:[0,-.15,.92],exitRevealRadius:54,exitCaptureRadius:3.5},
          returnTransit:{duration:3.3}},
        ...commsCentre('Upload the Listening Log')],
      stages:['Break the Lattice','Cross the Field','Destroy the Guards','Enter the Hulk','Pull the Listening Log','Proceed to Comms Centre','Perimeter Security','Autopilot Docking','Upload the Log','Depart'],
      offerSubject:'The listening hulk',
      offer:['X. The hulk sits in an asteroid belt, and somebody sowed a ghost lattice round it. Its jammers will stop your missiles locking, so kill them first.',
        'Past the lattice there are guard drones in the belt. Past the guards is the hulk.',
        'Inside it is a listening log. Every message the Custodian key ever sent through that hulk is on it, and where each one went.',
        'Pull the log and bring it to a VOX communications centre. I will be there when it opens.'],
      completeSubject:'We have a heading',
      complete:['The log is open. The key has never lived in one place. It lives on a ship.',
        'A Partition command carrier, still flying, still issuing orders under the Custodian key. The factory took its orders from it. The carrier you boarded for me last time was one of its supply runners.',
        'I know where it will be in four days. Rest your drone. You will want everything working.'],
      failed:{subject:'The log is still out there',body:['The belt kept your drone. The hulk still has the log.','Go back. We will not get a second heading like this one.']},
      abandoned:{subject:'You turned back',body:['You turned back with the log still aboard the hulk.','I understand. Go back anyway.']}},

    {title:'The Custodian',risk:9,pay:70000,xp:3200,family:'carrier_intercept',
      description:'The Custodian key runs on a Partition command carrier. Destroy its escort under fire from its turrets, chase it down, shoot out its vents and turrets, blow the stern hatch and board it. Pull the key from the controller behind the nav core terminal and get out before the carrier scuttles itself, then bring the key to a VOX communications centre.',
      modules:[
        {type:'carrier_intercept',label:'The Command Carrier',difficulty:5,
          target:10,fighterHp:14,profile:'rogue',combatVoiceSequence:['rogueDronesDetected','carrierContactDestroyEscort'],
          scale:28,spawnDistance:430,spawnX:-150,spawnY:-30,headingLocal:[1,0,.15],holdSpeed:8,holdTurnRate:.10,
          chaseSpeeds:[62,54,44,35],limpSpeed:12,chaseStartGap:150,boardingGap:55,limpCloseRate:30,escapeWarn:340,escapeRange:520,
          chaseHeightAbove:1.7,chaseHeightBelow:1.4,chaseHeightHatch:.9,chaseSway:.35,chaseCatchUpSpeed:110,
          turretHp:14,ventHp:9,hatchHp:9,turretRange:250,turretBoltCap:4,roundSpeed:28,roundError:1.15,turretFireMin:1.8,turretFireSpan:1.1,
          launchRange:360,hatchStageDistance:70,transferSeconds:5,scuttleSeconds:7},
        {type:'space_transit',label:'Proceed to Comms Centre',duration:3.4,message:'VOX COMMS CENTRE',voice:'proceedToVoxCommsCentre'},
        ...commsCentre('Upload the Custodian Key')],
      stages:['Destroy the Escort','Chase the Carrier','Knock Out Vents and Turrets','Blow the Stern Hatch','Board and Pull the Key','Escape the Scuttle Charge','Proceed to Comms Centre','Perimeter Security','Autopilot Docking','Upload the Key','Depart'],
      offerSubject:'The Custodian',
      offer:['X. This is the one I have wanted since the carrier.',
        'The command carrier is running the old corridor with a full escort. Its turrets are heavier than the last one\'s, and its escort is not old stock.',
        'You know the drill. Kill the escort, take out its vents and turrets, blow the hatch and go in. The controller sits behind the nav core terminal. Pull the key out of it.',
        'The moment the key leaves the controller, the carrier will scuttle itself with the controller aboard. Be gone before it does.',
        'Bring the key to a VOX communications centre. After that the Custodian is a name with nothing behind it.'],
      completeSubject:'The key is ours',
      complete:['The carrier is gone, and its controller with it. The key you pulled is in a sealed VOX vault, and it is not answering anything.',
        'VOX Stores have cut a copy of the key for your drone. You will find it registered to your account.',
        'Thank you, X. This time it is finished.'],
      failed:{subject:'The carrier is still flying',body:['The carrier and its escort tore your drone up. It is still flying the corridor.','It will not stay on that heading forever. Go back.']},
      abandoned:{subject:'It is getting away',body:['You broke off and the carrier is still running.','We will not find it twice. Go back.']}}
  ];

  const steps=MISSIONS.map((m,i)=>{
    const id=`vox_custodian_${i+1}`,flag=`custodian${i+1}`;
    const contract={
      id:`story_${id}`,storyContractId:id,storyFlag:flag,private:true,voxHunt:true,
      clientName:'Vector Operations Exchange',agentName:'Mara Venn',faction:null,
      title:m.title,kind:'story',family:m.family,risk:m.risk,minLevel:1,minRep:-100,
      pay:m.pay,xp:m.xp,difficulty:5,implemented:true,musicMode:'violent',description:m.description,modules:m.modules,stages:m.stages
    };
    globalThis.AgentXStoryContent?.register(id,{id:flag,campaign:{
      contract,
      offerMail:{id:`${id}_offer`,from:FROM,subject:m.offerSubject,category:'story',priority:'high',body:m.offer,action:{type:'story',contractId:id,label:LABEL}},
      completionMail:{id:`${id}_done`,from:FROM,subject:m.completeSubject,category:'story',priority:'normal',body:m.complete},
      devMailOption:{contractId:id,label:`Custodian ${i+1} · ${m.title}`}
    }},{from:FROM,label:LABEL,failed:m.failed,abandoned:m.abandoned});
    return {id,flag,...GATES[i],reward:i===2?'custodianKey':null}
  });

  globalThis.AgentXCustodianHunt={
    steps,arcName:'Mara Venn · The Custodian',
    step(id){return steps.find(s=>s.id===id)||null},
    // Offer the next step when it is due. One step at a time, in order.
    evaluate(c){
      const flags=c.state.mailFlags,completed=Number(c.state.completed)||0,lvl=c.levelForXP();
      for(const s of steps){
        if(flags[s.flag+'Done'])continue;
        if(flags[s.flag+'Offer'])return;
        if(!flags[s.after+'Done']||(s.needLore&&!flags[s.needLore]))return;
        if(completed<(Number(flags[s.after+'CompletedAt'])||0)+s.gap||lvl<s.level)return;
        const mail=c.storyOfferMail(s.id);if(mail){flags[s.flag+'Offer']=true;c.enqueueMail(mail)}
        return
      }
    },
    complete(c,m){
      const s=this.step(m.storyContractId),flags=c.state.mailFlags;if(!s||flags[s.flag+'Done'])return;
      flags[s.flag+'Done']=true;flags[s.flag+'CompletedAt']=c.state.completed;
      const authored=globalThis.AgentXStoryContent.completionMail(s.id);if(authored)c.enqueueMail(authored);
      if(s.reward&&!flags[s.flag+'Reward']){
        flags[s.flag+'Reward']=true;c.addStock(s.reward,1);
        const item=c.items[s.reward];if(item)c.enqueueMail({id:`reward_${s.reward}`,from:'VOX Stores · Contractor Services',subject:`Registered to your account: ${item.name}`,category:'gift',priority:'high',
          body:[`${item.name} has been registered to Agent X and placed in your stores.`,item.note,'Registered hardware is never sold and is always recovered if a drone is lost. Fit it in the Drone bay.']})
      }
      this.evaluate(c)
    }
  };
})();
