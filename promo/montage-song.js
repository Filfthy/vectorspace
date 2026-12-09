// The montage's music: Verdi, Messa da Requiem, Dies irae, the ICBSA disc (Teatro Reale dell'Opera
// di Roma, La voce del padrone, Wikimedia Commons, CC BY-SA 4.0), restored by promo/dies-irae/restore.py
// and trimmed to promo/montage-diesirae.ogg (1:57) so the first drum stroke falls at 1.62 s. Loud to
// 1:08 with the bass drum strokes, then the hushed "Quantus tremor" to the end. The title goes in the
// quiet before the first stroke: "Vector Space" on black with Sonia saying it (voice, at 0.4 s), and
// the first drum stroke (first, 1.62 s) cuts straight into the action. A one-second lead-in before
// the track (start -1) opens on the game's destruction static with its crackle and blip, clearing to
// the title. Frame files are numbered from the lead-in (frameOffset 30). After the last note (end)
// the video holds on empty space with "Out now" and where to play until videoEnd. The shot list and its cut times
// are in montage-scenes.js.
(()=>{
  window.PROMO_SONG={title:'Dies irae',montage:true,start:-1,frameOffset:30,first:1.62,voice:{src:'promo/vectorspace-title.mp3',at:.4},mp3:'promo/montage-diesirae.ogg',button:'PLAY THE VECTOR SPACE TRAILER',
    end:116.8,videoEnd:129.8,length:116.8,sections:[{name:'tutti',t:0},{name:'hush',t:67.93}],words:[]};
})();
