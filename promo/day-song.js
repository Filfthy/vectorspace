// "A day at the office": Grieg, Morning Mood (Peer Gynt Suite No. 1), the Musopen Symphony
// recording the game plays (public domain, via Wikimedia Commons), from the start.
// Sonia reads the contracts off the board, calm, over calm music, and each one turns into the
// fight it always was. The scenes and their times are in day-scenes.js (the times follow Sonia's
// lines: promo/day-voice/timing.json, made by promo/day-voice.py).
// Open with ?promo=day&play, or render with PROMO=day node promo/render-release.mjs.
(()=>{
  window.PROMO_SONG={title:'Morning Mood',montage:true,release:true,day:true,start:0,frameOffset:0,first:0,mp3:'music/calm/morningmood.ogg',button:'PLAY A DAY AT THE OFFICE',
    end:80,videoEnd:86,length:86,sections:[{name:'letters',t:0}],words:[]};
})();
