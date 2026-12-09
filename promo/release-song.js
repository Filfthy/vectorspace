// The release video's music: Holst, Mars, the Bringer of War, the United States Air Force Band
// recording the game plays (U.S. federal government public domain), cut to promo/release-mars.ogg:
//   0:00-1:16  the opening, from 4.02 s in: the ostinato building to the first full entrance
//              (46.41 here) and the brass hits after it
//   1:16-1:42  spliced on the first of the closing hammer chords (451.66 s in the full track)
//              to the last chord and its decay
// Video times: the hub and one job (0-46.41), the burst (46.41-76.21), a shot on each hammer
// chord (76.21-92.91), then the end card on the last chord (92.91) to the end. The scenes are in
// release-scenes.js. Open with ?promo=release&play, or render with promo/render-release.mjs.
(()=>{
  window.PROMO_SONG={title:'Mars',montage:true,release:true,start:0,frameOffset:0,first:0,mp3:'promo/release-mars.ogg',button:'PLAY THE VECTOR SPACE RELEASE TRAILER',
    end:92.91,videoEnd:102.1,length:102.1,sections:[{name:'job',t:0},{name:'burst',t:46.41},{name:'hammers',t:76.21}],words:[]};
})();
