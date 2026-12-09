// The release video's story on the Moonlight Sonata, third movement (?promo=moonstory): the Oh Hell jukebox's
// orchestral Beethoven, the timpani take, edited to promo/montage-moonlight.ogg (the exposition,
// then the coda's last bars: see moonlight-song.js). Longer shots than the montage, with the game's
// own screens now and then:
//   0:00-0:19.5  the title over the first arpeggio, the contract board (the pointer picks the job,
//                Accept, LAUNCH MISSION), the launch, transit and descent
//   0:19.5       the armour patrol on the plains fought, the city street, the case lifted on the
//                tractor beam at the pickup (the second theme), xenos at the station, the case
//                lowered on the tractor beam at the pad, the debrief with the pay
//   0:59.6       the closing theme's hammered chords: the factory, the customs rings, then the
//                records uploaded at the depot, the forest run, the nest, the drone lost (deathAt)
//   1:37.25      the run from the nest, the hive torn apart on the last chords, the end card
// The scenes are release-scenes.js (MOON). Render with PROMO=moonstory node promo/render-release.mjs.
(()=>{
  window.PROMO_SONG={title:'Moonlight Sonata, third movement',montage:true,release:true,moon:true,start:0,frameOffset:0,first:0,
    mp3:'promo/montage-moonlight.ogg',button:'PLAY THE VECTOR SPACE RELEASE TRAILER',
    end:107.56,videoEnd:130,length:130,legalAt:120,deathAt:95.5,
    sections:[{name:'job',t:0},{name:'burst',t:59.56},{name:'hammers',t:97.25}],words:[]};
})();
