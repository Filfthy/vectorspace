'use strict';

// FACTION CONTACT LORE (v700)
//
// Getting to know the five network contacts. Each sends three short personal letters
// as the relationship deepens: one at standing 15 (before their agent missions open),
// one after agent mission 2, and one a few contracts after the capstone. Letters are
// character, not world history: nothing here settles an OPEN QUESTION in
// AGENT_X_WORLD_LORE.txt (sovereign politics, Partition War specifics, xeno origins,
// X's legal status). Voices follow AGENT_X_MISSION_AND_CONTACT_STYLE_GUIDE.txt.
// Corvella's third letter is the earned disclosure of her past as a pleasure bot.
//
// CampaignController.evaluateFactionLore() sends at most one letter per finished
// contract, so an older save at high standing is not flooded.
(function(){
  const L=(subject,body)=>({subject,body});
  const LETTERS={
    security:[
      L('Operator assessment',[
        'X. The Directorate keeps a file on every contractor who works OSD routes. Yours has become thick enough that I read it myself.',
        'Most contractors flinch. They take the easy work, abandon when the numbers turn, and explain afterwards. Your file contains very few explanations.',
        'I served twenty-six years before I took this desk. I do not write to contractors. Consider this a correction to that record.']),
      L('Regarding Crossroads',[
        'You should know why Crossroads mattered to me.',
        'I wrote the original blockade order. Eleven picket drones, a mined approach, no exceptions. It was the correct order at the time.',
        'When the blockade was lifted, the stand-down went out through three offices and reached the pickets in a form they would not accept. Machines built for war do not obey suggestions.',
        'My orders are short for a reason. Now you know it.']),
      L('Standing order',[
        'X. One message of this kind, and then I will not write like this again.',
        'My first commanding officer kept two words on her console. Finish it. She never explained them and I will not either.',
        'I keep a list of operators I would send first. It is a short list. Your name is on it. Stay on it.']),
      // v1150: a closing letter a few contracts after the epilogue (see due()).
      L('One more thing',[
        'X. I said I would not write like this again. I am breaking an order. It is my own, so it is allowed.',
        'Crossroads is quiet. The pickets have been recovered and stood down properly, in a form they would accept. I wrote the stand-down myself. It was short.',
        'That is all. Finish it.'])
    ],
    trade:[
      L('A little note from me',[
        'Sweetie, I never write to contractors when nothing is on fire. You are making me break all my rules.',
        'Before route coordination I was in hospitality. Very personal service. I was extremely good at it, babe, and I have never quite stopped.',
        'So if my mail gets a bit warm, that is just me being me. You do not have to write back. But you could.']),
      L('I kept something of yours',[
        'Babe, confession time. I keep the telemetry from your runs. All of it.',
        'I play the good bits back when the depot is quiet. That run through the beacon spoofers? Twelve times. Maybe fifteen.',
        'The engineers say it is a waste of storage. The engineers have no taste and very small drones.']),
      L('Something I do not tell people',[
        'Sweetie, you have done everything I ever asked, so you get the truth. Do not make a fuss.',
        'I was not born. I was built. Pleasure model, top of the range, very expensive and very good at making people feel wonderful.',
        'When the place that owned me went under, a Compact auditor found me in the inventory and could not bring herself to sell me for parts. She gave me a desk instead. Turns out routing freight is mostly making people feel wonderful too.',
        'So yes, babe. When I go weak at the knees over a big, muscly, heavily armed machine, I promise it is professional interest. Mostly.',
        'I like who I am now. I like that you are part of it. Now go and blow something up for me.']),
      L('A postcard, sort of',[
        'Sweetie, a little update, because you earned the right to know how the story ends.',
        'I took my first holiday. Three days on a resort station, as a guest. They kept trying to offer me a job. I kept saying no. Best three days of my life.',
        'I brought you a souvenir. It is a tiny model drone. It is not as big as yours. Nothing is, babe.'])
    ],
    jackals:[
      L('On the subject of taste',[
        'X. You may have noticed that I rarely ask for anything loud.',
        'Noise is what people use when they lack a plan. A fire draws a crowd. A missing ledger draws nothing at all, sometimes for years.',
        'I mention it only because your recent work has been admirably quiet. I collect quiet things. Paintings, mostly. Occasionally people.']),
      L('A family matter',[
        'My name has a hyphen in it, which you will have noticed and been too polite to ask about.',
        'The Erivans had money and no manners. The Snades had manners and no money. My grandparents arranged a marriage between the two, and neither family has forgiven the other since.',
        'I inherited the worst of both, which is to say I can afford to be rude very elegantly.']),
      L('An unusual admission',[
        'X. In my line of work nobody is a friend. People are assets, liabilities or furniture.',
        'I find I do not know which of those you are. It is a novel sensation, and I have decided to enjoy it.',
        'If anyone ever offers you a great deal of money to make me disappear, do tell me first. I would hate to be outbid.']),
      L('Postponed indefinitely',[
        'X. You will be pleased to hear that the Snade family reading has been postponed indefinitely. My aunt has taken up gardening, which she describes as revenge by other means.',
        'I have begun to suspect that I enjoy working with you. I mention it only in case it ever becomes useful to either of us.',
        'Should you ever need a quiet favour, you know which door to knock on. Knock softly.'])
    ],
    helix:[
      L('A question you did not ask',[
        'X. A colleague tells me contractors like to know who they are working for. I had not considered it. Here is the short version.',
        'I grew up on a mining moon. When I was fourteen a survey crew brought back a xeno tissue sample in a cooler meant for lunch. Everyone else was frightened. I asked if I could keep it.',
        'They said no. I have been asking the same question, more formally, ever since.']),
      L('About the nest',[
        'People at Helix think I do not mind destroying a nest. I mind. I simply mind quietly and take notes at the same time.',
        'A hive is one living body. When you go inside, it fights you the way your own blood fights an infection. That is not malice. It is just very good biology.',
        'I wanted you to know I understood what I was asking. Thank you for doing it anyway.']),
      L('Teodor',[
        'You never met Teodor. He ran the deep-core field lab before me and taught me most of what I know about hive chemistry.',
        'He retired to a station with no xenos for forty light minutes in any direction. He says it is wonderfully boring. I do not believe him.',
        'The lab you saved still has his handwriting on the walls. I checked. Thank you for keeping it.']),
      L('Teodor is back',[
        'Teodor came out of retirement after all. He has taken the office next to mine and has already rearranged it twice.',
        'He asked me who flew the station clearance. I told him. He said, and I am quoting, keep that one. I intend to.',
        'If you ever want to see a hive from the safe side of the glass, the biolab door will open for you.'])
    ],
    quickbite:[
      L('Hey',[
        'Dude, this is not a work email. Well, it is on the work system, but it is not about work.',
        'I just realised you are the only contractor who actually finishes my deliveries. Everyone else looks at the route and goes, nope.',
        'Also I have done night dispatch for six years and nobody has ever said thanks to me, so I am kind of modelling the behaviour I want to see. Thanks.']),
      L('I got promoted',[
        'Dude. I got promoted. Senior Dispatch Associate.',
        'It comes with no extra money, a new badge, and a meeting about meetings. On Tuesdays.',
        'Corporate says my routes have the best completion rate in the sector. That is you, dude. So basically you got me promoted. Sorry about the meetings.']),
      L('Real talk for a second',[
        'Okay, real talk for one second and then I go back to being normal.',
        'Everybody here treats the drone jobs like a joke. Rocks in the lane, bugs at the truck stop, whatever. But some of those mining crews really do not eat if the run does not happen.',
        'So yeah. Thanks for not treating it like a joke, even when I do. Anyway. Tacos.']),
      L('The plant',[
        'Dude. After the retreat, the vice president who clapped sent me a plant. An actual plant. In a pot.',
        'Nobody has ever given me a plant. I named it Contractor. It is doing really well. Honestly, so am I.',
        'Anyway. Thanks for everything. That is the work email. The not-work email is also thanks.'])
    ]
  };
  // When each letter becomes due. `chain` is the network's agent chain from faction-content.js.
  function due(i,{rep,flags,chain,completed}){
    if(i===0)return rep>=15;
    if(i===1)return !!flags[chain.steps[1].flag+'Done'];
    if(i===3){const e=`${chain.faction}Agent4`;return !!flags[e+'Done']&&completed>=(Number(flags[e+'CompletedAt'])||0)+3}
    const cap=chain.steps[2].flag;return !!flags[cap+'Done']&&completed>=(Number(flags[cap+'CompletedAt'])||0)+3
  }
  // v780: Mara Venn (VOX) writes at three story beats, one or two contracts after each
  // so her letter never lands on top of the story mail. Character only: the antagonist
  // stays unnamed and nothing here moves the plot (POSSIBLE GAME DIRECTION.txt).
  const MARA={from:'Mara Venn · Contractor Services, VOX',letters:[
    {after:'mara1',gap:1,...L('Why I called you',[
      'X. A short one, because you will want to know and nobody else at VOX will tell you.',
      'When the courier went down I had a list of forty contractors who could have taken the recovery. You were the only one who read the brief and did not ask for more money first.',
      'Private work from me will always feel different from the board. Fewer people know about it. Keep it that way.'])},
    {after:'cassian1',gap:1,...L("About Cassian's favour",[
      'I sent you to Cassian, so what he asked of you is partly on me.',
      'You shot Customs drones to deliver a case nobody was allowed to open. He will tell you that was nothing. It was not nothing, and I do not want you thinking I think it was.',
      'We needed what he knew. I would make the same call again. I just wanted you to hear me say it.'])},
    {after:'kudo3',gap:2,...L('After the factory',[
      'X. The factory is gone and the reports are filed. VOX is calling it a successful outcome, which is the phrase VOX uses for everything.',
      'I keep thinking about how long those machines waited out there, and how easy it was for somebody to wake them up. There will be other factories, and other people who go looking for them.',
      'When they do, I would like it to be you I call. That is not a contract. It is just true.'])},
    // v3078: after the Custodian hunt (custodian-hunt.js). The one echo left.
    {after:'custodian3',gap:2,...L('One more thing',[
      'X. The vault log says the key has not answered anything since you brought it in. That is true.',
      'Last night something answered on the same key anyway. Once, for two seconds, from nowhere VOX can place.',
      'It may be an echo going round an old relay. The committee says it is. I have stopped asking the committee things.',
      'I am not sending you anywhere. I just did not want to be the only one who knew.'])}
  ]};
  // v840: when standing with a network falls to Hostile (below -55), its contact writes
  // once, naming the enforcers that will now hunt X on other networks' routes. When it
  // is repaired to Neutral (-20 or better), they write once more.
  const STANDING={
    security:{hostile:L('You are flagged',['X. The Directorate has flagged you. Our interdiction units will treat you as a hostile contact on any route they patrol.','You did this to yourself. Directorate work is how you undo it. Nothing else counts.']),
      repaired:L('Flag lifted',['The flag on your file has been lifted. Do not make me put it back.'])},
    trade:{hostile:L('I am not talking to you',['Sweetie, I am very upset with you. So upset that I told the Compact hired guns exactly where you like to fly.','If you want me to stop being upset, babe, you know what to do. Do my jobs. Do them well. Maybe bring me something shiny.']),
      repaired:L('Fine, I forgive you',['Babe. I have decided to forgive you, mostly because you have been very good lately and partly because I missed you.','I have called the hired guns off. Do not make me call them back.'])},
    jackals:{hostile:L('A regrettable change of status',['X. Our arrangement has become uncomfortable. Certain associates of mine now consider you an inconvenience.','Inconveniences tend to meet people on quiet routes. I would take the busy ones for a while. Or do some work for us, and we can all forget this.']),
      repaired:L('Water under the bridge',['I am pleased to report that you are no longer an inconvenience. My associates have been informed. They were disappointed, but they are professionals.'])},
    helix:{hostile:L('Helix has restricted your access',['X. Helix security has classified you as a hostile operator. I was not consulted, and I would not have agreed.','Their security drones will intercept you on routes near Helix work. Helix contracts are the only thing that will change the classification. I would like that very much.']),
      repaired:L('Classification revised',['Helix security has revised your classification. I argued for it, which I am told is unusual for me. Welcome back.'])},
    quickbite:{hostile:L('Dude. What did you do',['Dude. Corporate flagged your account. Like, repo drones flagged. I did not even know we had repo drones.','If you do some QuickBite jobs they will probably unflag you. Probably. Corporate is weird.']),
      repaired:L('You are unflagged',['Good news, you are unflagged. Corporate says sorry. Corporate does not actually say sorry. I am saying it for them.'])}
  };
  // v890: after a capstone the contact occasionally sends a personal favour, one of
  // their own board jobs at a favour rate. These are the opening lines.
  const FAVOURS={
    security:['X. A job I would rather not post publicly. You are the operator I trust with it.','Directorate business. Off the board, paid properly. Do not make me regret the choice.'],
    trade:['Sweetie, I saved this one for you. The board does not deserve it.','Babe, a personal favour. I always pay my favourites extra.'],
    jackals:['X. A private matter, handled privately. The fee reflects that.','I find myself in need of your particular talents again. Discreetly, of course.'],
    helix:['X. I have a job that needs someone who will not panic. I thought of you.','A private Helix request. I asked for you specifically, which I am told is unusual for me.'],
    quickbite:['Dude, Corporate gave me a budget for trusted contractors. That is you. Here is a job.','This one is off the board and pays way more. Do not tell Dispatch.']
  };
  // v1490: first meetings. The first time X runs into something new on the route, the
  // contact best placed to comment sends a short note, in their own voice. Only from a
  // contact X has already worked for, at most one per finished contract, never on the
  // same contract as a lore letter. when(ctx): ctx = {flags, seen}
  const REACTIONS=[
    {id:'ghosts',faction:'security',when:c=>!!c.seen.ghost,letter:L('Lattice ordnance',[
      'X. Your last debrief lists ghost constructs. OSD calls them lattice ordnance. Nobody in my office calls them ghosts in writing.',
      'They were sown to deny lanes. Nobody stood them down, because nobody stands down a minefield. You clear it.',
      'They are not drones. They do not think about you. They wait, they gather, they fire. Shoot them when they are solid and do not waste missiles on empty air.',
      'If there is a jammer, it dies first. That is not advice.'])},
    {id:'migration',faction:'helix',when:c=>!!c.flags.metMigration,letter:L('Re: drifters',[
      'You were near a drifter migration. I have read the sensor log three times.',
      'Nobody knows where they are going. I would like to be the person who finds out. I would settle for funding the person who finds out.',
      'If you meet another herd, fly close and hold your fire. The escort leaves you alone. I have no idea why, which is my favourite kind of fact.'])},
    {id:'minefield',faction:'trade',when:c=>!!c.flags.metMinefield,letter:L('Those old mines, sweetie',[
      'Sweetie, I saw your route went through one of the old minefields. My stomach did a little flip.',
      'We lose a hauler to those things every season. Nobody ever swept the lanes properly after the war. Too expensive, apparently, which is a funny word for it when it is your crew.',
      'Shoot the ones on your line and fly through the gap. And come home, babe. I mean it.'])},
    {id:'volcanic',faction:'quickbite',when:c=>!!c.seen.world_volcanic,letter:L('the hot ones',[
      'Dude, you landed on one of the volcano worlds. We deliver there. I do not know why. Somebody orders soup on a planet that is already soup.',
      'Couriers say the ash gets in everything and the vents spit at you. One of them swears a cone sneezed on her.',
      'Anyway, if you see a QuickBite crate on fire down there, that is normal. Probably.'])},
    {id:'storm',faction:'jackals',when:c=>!!c.flags.metStorm,letter:L('On weather',[
      'I am told you flew through a storm on the plains. How very dramatic.',
      'I have always admired weather. It ruins everyone equally and never apologises, a quality one rarely finds in people.',
      'Do take care. Instruments lie less often than witnesses, but they do lie.'])},
    // v1580: more first meetings.
    {id:'ace',faction:'trade',when:c=>(c.stats.kills?.aces||0)>0,letter:L('A little bird told me',[
      'Sweetie, a little bird told me you shot down a named pirate. The haulers are talking about nothing else.',
      'Those aces have been robbing my convoys for years. They have names because they want people to be scared of them. Now people are scared of you instead. I find that very attractive in a contractor.',
      'Be careful, babe. Pirates hold grudges, and some of them have friends.'])},
    {id:'tender',faction:'helix',when:c=>(c.stats.kills?.tenders||0)>0,letter:L('Shield projection',[
      'Your debrief mentions a shield tender. Projected shielding at that range was meant to be impossible. Somebody built it during the war anyway, and then everybody forgot how.',
      'If you ever bring one down in a state I could study, I would pay for the pieces. I know that is unlikely. You tend to be thorough.',
      'Missiles get through the shield. You probably worked that out. I am mentioning it in case you had not.'])},
    {id:'hijacked',faction:'jackals',when:c=>!!c.seen.hijacked,letter:L('On borrowed loyalty',[
      'I understand you have met some of the military drones that criminals have been borrowing lately.',
      'Such a vulgar business. One cannot simply steal loyalty. It has to be cultivated, preferably over dinner.',
      'I am told they hesitate before they fire. So do most people who work for the wrong employer. Do aim for the hesitation.'])},
    {id:'groundCrew',faction:'quickbite',when:c=>(c.stats.landBeacons||0)>0,letter:L('you stopped for them?',[
      'Dude, Dispatch heard you stopped to relay a stranded ground crew. Nobody stops. I have the data. Nobody.',
      'One of them was a QuickBite customer, it turns out. Her order was four days late because she was stuck in a field. We refunded the delivery fee. That is the most generous thing corporate has ever done.',
      'Anyway. That was decent of you. Do not tell anyone I said decent.'])},
    // v1900: the first asteroid clearance that turned into a fight (asteroid-ambush.js).
    {id:'fieldAmbush',faction:'quickbite',when:c=>(c.stats.asteroidAmbushes||0)>0,letter:L('rocks with people in them',[
      'Dude. Your debrief says you got jumped while shooting rocks. Like, mid-rock.',
      'This happens to our couriers too. Turns out an asteroid field is a great place to hide if you are a pirate and do not mind being cold all the time.',
      'Corporate says clearance work is low risk. Corporate has never been inside an asteroid field. Corporate has barely been inside an office.',
      'Anyway, shoot the guys first, then the rocks. The rocks are not going anywhere. Well, they are, but slowly.'])},
    // v1960: the first minelayer met in a fight (minelayers.js).
    {id:'minelayer',faction:'security',when:c=>!!c.seen.minelayer,letter:L('Mined lanes',[
      'X. Your debrief lists a minelayer. Pirates are seeding lanes now. That is not piracy. That is area denial, and area denial is a military job.',
      'The mines are crude. They do not discriminate. Freighters, couriers, children on a pleasure cruise. Whoever comes close.',
      'Kill the layer first. Then clear what it left. I want those lanes clean.'])},
    // v1940: first convoy seen safely through, first core samples brought home.
    {id:'firstConvoy',faction:'trade',when:c=>(c.stats.convoysSafe||0)>0,letter:L('My hauler crews',[
      'Sweetie, one of my hauler captains came into the office today just to talk about you.',
      'She said a drone flew rings round her freighter for the whole crossing and the pirates never laid a finger on her. Then she asked if you were single. I told her you were busy. You are busy, babe. With me.',
      'Escort work is the best money I spend. Do not tell the accountants I said that.'])},
    {id:'firstCores',faction:'helix',when:c=>(c.stats.contracts?.byTemplate?.crater_cores||0)>0,letter:L('Your core samples',[
      'The cores you took are in the lab. I have been reading them like a book that someone dropped down a well.',
      'The top layers are what I expected. Three metres down there is a band of material that does not belong to that moon, or to anything near it. Something hit it, a very long time ago, from a long way off.',
      'I will want more cores. From more moons. You can probably guess why I find that exciting. If you cannot, I will explain at length.'])},
    // v2060: after the first Customs Run that is never scanned.
    {id:'firstCustoms',faction:'jackals',when:c=>(c.stats.customsClean||0)>0,letter:L('A quiet word about rings',[
      'X. The consignment arrived, and the Customs Authority has since filed a report stating that nothing whatever passed its picket that day. I have had the report framed.',
      'There is an art to standing where the light is not. Most people never learn it, because most people want to be seen. You, I think, would rather be paid.',
      'I shall send more of this work your way. Do not mention it to Kudo. He has strong feelings about lighthouses.'])},
    // v2100: after the first Cargo Spill job.
    {id:'firstSpill',faction:'trade',when:c=>(c.stats.contracts?.byTemplate?.cargo_spill||0)>0,letter:L('About those pods',[
      'Sweetie, the depot crew have been opening the pods you scooped up and calling out what is inside like it is a birthday.',
      'Shoes. Engine seals. A crate of very small ornamental fish, all alive, all furious. Somebody is going to be very happy to get their fish back.',
      'Haulers dump their cargo to stay alive, babe, and the scavengers know it. Every pod you beat them to is a pod I do not have to write off. Keep doing that.'])}
  ];
  globalThis.AgentXFactionLore={LETTERS,due,MARA,STANDING,FAVOURS,REACTIONS};
})();
