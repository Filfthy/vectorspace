'use strict';
// v3083 MORE GAMES, RATE AND SHARE (Dave: we need other games and please rate and share, as Oh Hell
// does it). The same catalogue, wording and share behaviour as the card games' bv-more.js, drawn in
// this game's own line style: a row on the title screen (More games, Rate it, Share) with a line
// asking for a rating and a share, and a More games panel built like About. Nothing appears in
// flight or at the end of a contract.
const AgentXMore={
  URL:'https://bug-victim.itch.io/vector-space',
  RATE_URL:'https://bug-victim.itch.io/vector-space/rate?source=game',
  TITLE:'Vector Space',
  SHARE_TEXT:'A free vector shooter you play in your browser. Fly contracts as Agent X in Vector Space.',
  GAMES:[
    {key:'oh-hell-extended',title:'Oh Hell! Extended',devices:'Mobile & desktop',image:'oh-hell-extended',
      description:'Bid your tricks, then win exactly that many. Play classic Oh Hell or add Suns, Moons, Dragons and Jokers, against up to four computer opponents.'},
    {key:'drakeharbour',title:'Drakeharbour Syndicates',devices:'Desktop',image:'drakeharbour',
      description:'Meld cards to found Charters, spend stamina in a busy guild town and complete quests for renown, against up to three computer rivals.'},
    {key:'nap-classic-card-game',title:'Nap!',devices:'Mobile & desktop',image:'nap',
      description:'The classic trick-taking game. Bid two tricks, three, four or all five, then play alone against the table, with up to four computer opponents.'},
    {key:'artifact',title:'Artifact',devices:'Mobile & desktop',image:'artifact',
      description:'Tactical space rummy. Collect planet cards and steer a probe to discover alien artifacts, playing against up to three computer opponents.'}
  ],
  modal:null,

  init(){
    const audio=document.getElementById('gateAudio');if(!audio||this.modal)return;
    const link=(cls,text)=>`<button class="gateToggle ${cls}" type="button">${text}</button>`;
    // v3084 (Dave: the row of small links was completely inadequate): a proper strip with the
    // games' own art in outlined frames, and full size outlined buttons to rate and share.
    const action=(cls,mark,text)=>`<button class="gateAction ${cls}" type="button"><span class="promptMark">${mark}</span><span>${text}</span></button>`;
    audio.insertAdjacentHTML('afterend',`<section id="gateShowcase" aria-label="Rate, share and more games">
      <div id="gateMoreNote">Enjoying Vector Space? Please rate it and share it with your friends</div>
      <div class="gateActions">
        ${action('rateGame','*','Rate Vector Space')}
        ${action('shareGame','&gt;&gt;','Share with friends')}
        ${action('copyGameLink','[ ]','Copy link')}
      </div>
      <div class="moreShareStatus" role="status" aria-live="polite"></div>
      <div class="showcaseHead"><span class="gateRule" aria-hidden="true"></span>
        <button class="gateToggle moreGamesOpen" type="button">More games by BugVictim</button>
        <span class="gateRule" aria-hidden="true"></span></div>
      <div class="showcaseGames">${this.GAMES.map(g=>`<a class="showcaseGame" href="https://bug-victim.itch.io/${g.key}" target="_blank" rel="noopener noreferrer" aria-label="Play ${g.title} on itch.io (opens a new tab)">
        <span class="showcaseFrame"><img src="img/more-games-${g.image}.webp" alt="" loading="lazy"></span>
        <span class="showcaseTitle">${g.title}</span></a>`).join('')}</div>
    </section>`);
    // v3084: the version, small in the bottom right corner (Dave). The copyright sits under the title.
    document.getElementById('gatePanel')?.insertAdjacentHTML('beforeend','<div id="gateMaker">v1.1</div>');
    const hint=document.getElementById('gateHint'),enter=document.getElementById('enterFullscreen');
    if(hint&&enter){enter.insertAdjacentElement('afterend',hint);hint.classList.add('underEnter')}
    const gate=document.getElementById('gatePanel');
    this.bindRow(gate);

    document.body.insertAdjacentHTML('beforeend',`<div id="moreModal" aria-modal="true" role="dialog" aria-labelledby="moreTitle">
      <div id="morePanel">
        <div id="moreScrollBody" class="cabinetScrollBody" tabindex="0">
          <h2 id="moreTitle">More games</h2>
          <p class="moreIntro">Other games by BugVictim, free to play on itch.io.</p>
          <div class="moreGames">${this.GAMES.map(g=>{
            const href=`href="https://bug-victim.itch.io/${g.key}" target="_blank" rel="noopener noreferrer"`;
            return `<article class="moreGame">
              <a class="morePicture" ${href} aria-label="Play ${g.title} on itch.io (opens a new tab)"><img src="img/more-games-${g.image}.webp" alt="${g.title} artwork" loading="lazy"></a>
              <h3>${g.title}</h3><span class="moreDevices">${g.devices}</span><p>${g.description}</p>
              <a class="morePlay" ${href}>Play on itch.io</a>
            </article>`}).join('')}</div>
        </div>
        <div id="moreFooter">
          <div class="moreFooterRow">
            ${link('rateGame','Rate Vector Space')}<span class="gateSep" aria-hidden="true">/</span>
            ${link('shareGame','Share')}<span class="gateSep" aria-hidden="true">/</span>
            ${link('copyGameLink','Copy link')}
            <span class="moreShareStatus" role="status" aria-live="polite"></span>
          </div>
          <button id="moreClose" type="button">Close</button>
        </div>
        <input class="moreShareLink" type="url" readonly aria-label="Game link to copy" hidden>
      </div>
    </div>`);
    this.modal=document.getElementById('moreModal');
    this.bindRow(this.modal);
    this.modal.addEventListener('click',e=>{if(e.target===this.modal)this.close()});
    document.getElementById('moreClose').addEventListener('click',()=>this.close());
    document.addEventListener('keydown',e=>{if(e.code==='Escape'&&this.isOpen()){e.preventDefault();this.close()}});
  },
  bindRow(root){
    root.addEventListener('click',e=>{
      const b=e.target.closest('.moreGamesOpen,.rateGame,.shareGame,.copyGameLink');if(!b)return;
      e.preventDefault();e.stopPropagation();
      const box=b.closest('#moreModal')||b.closest('#gatePanel');
      if(b.classList.contains('moreGamesOpen'))this.open();
      else if(b.classList.contains('rateGame'))window.open(this.RATE_URL,'_blank','noopener');
      else if(b.classList.contains('shareGame'))this.share(box);
      else this.copyLink(box)
    })
  },
  isOpen(){return !!this.modal?.classList.contains('open')},
  open(){
    try{options.close()}catch(_){}
    try{aboutModal.classList.remove('open')}catch(_){}
    this.modal.classList.add('open');document.getElementById('moreClose').focus({preventScroll:true})
  },
  close(){this.modal?.classList.remove('open')},
  status(box,text){const s=box.querySelector('.moreShareStatus');if(s)s.textContent=text},
  async share(box){
    this.status(box,'');
    if(navigator.share){
      try{await navigator.share({title:this.TITLE,text:this.SHARE_TEXT,url:this.URL});return}
      catch(e){if(e.name==='AbortError')return}
    }
    await this.copyLink(box)
  },
  async copyLink(box){
    try{await navigator.clipboard.writeText(this.URL);this.status(box,'Link copied. Share it with a friend!')}
    catch(_){
      const input=this.modal.querySelector('.moreShareLink');
      if(box===this.modal){input.value=this.URL;input.hidden=false;input.focus();input.select();this.status(box,'Copy the link below to share.')}
      else this.status(box,this.URL)
    }
  }
};
globalThis.AgentXMore=AgentXMore;
// the title panel's zoom fits its height, so measure again once the strip is in and the lettering and art have settled
const moreRefit=()=>{try{AgentXUiScale.apply()}catch(_){}};
addEventListener('load',()=>{moreRefit();setTimeout(moreRefit,600)});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>AgentXMore.init());else AgentXMore.init();
