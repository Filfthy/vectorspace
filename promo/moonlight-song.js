// The montage cut to the Moonlight Sonata, third movement (?promo=moonlight): the Oh Hell jukebox's orchestral
// Beethoven, the timpani take (D:\CodeGen\Oh Hell\music\moonlight-timpani.mp3), edited to
// promo/montage-moonlight.ogg: the whole exposition, bars 1 to 65 (to 1:38.75, ending on its chord at
// 1:37.25), then straight into the coda at bar 196, so the last two chords fall at 1:47.56 and
// 1:48.31 and the hall rings out to 1:53.2. Crossfaded over 40 ms at the bar line.
// The title ("Vector Space", Sonia at 0.4 s) holds over the first arpeggio; the first chord (first,
// 2.62 s) cuts into the action. The cuts are on the score's own accents (the chords ending each
// opening arpeggio, the timpani strokes, the hammered chords of the closing theme) and on bar lines
// in the second theme. The shots are the montage's (montage-scenes.js), in a new order: cuts are
// [song time, index into the montage's shot list, optional overrides]. The drone is lost at deathAt,
// its static running to the exposition's last chord. The end card comes on the next-to-last chord.
(()=>{
  window.PROMO_SONG={title:'Moonlight Sonata, third movement',montage:true,start:-1,frameOffset:30,first:2.62,
    voice:{src:'promo/vectorspace-title.mp3',at:.4},mp3:'promo/montage-moonlight.ogg',button:'PLAY THE VECTOR SPACE TRAILER',
    end:107.56,videoEnd:113.17,length:107.56,sections:[{name:'tutti',t:0},{name:'hush',t:97.25}],words:[],
    deathAt:95.5,
    cuts:[
      [0,0],        // pirates (under the title until the first chord)
      [5.62,1],     // dune armour
      [8.62,3],     // xenos
      [10.12,5],    // hijacked drones
      [11.62,2],    // rocks
      [15.0,6],     // the swamp corridor
      [18.0,8],     // Taco Beacon pirates
      [19.5,9],     // ghosts, over the held chord
      [24.87,10],   // the penthouse traffic run (timpani)
      [27.87,11],   // Meridian Farm under attack (timpani)
      [31.25,28],   // the second theme: the forest corridor run
      [35.75,13],   // customs rings
      [40.25,29],   // low over canyon world plains
      [44.75,25],   // the Crossroads minefield
      [49.25,15],   // the factory assault (the timpani roll)
      [52.25,19],   // the case lowered on the tractor beam
      [55.62,20],   // the xeno queen
      [59.56,7],    // ice armour (the hammered chords)
      [61.25,14],   // rogues
      [62.75,17],   // the deep core trench
      [64.25,12],   // the hab relay under attack
      [65.56,21],   // rocks
      [67.25,22],   // the reactor
      [70.25,30,{warm:12}],   // the records uploaded at the depot terminal
      [74.94,16],   // an armour patrol on canyon world plains
      [77.94,18],   // the cargo spill
      [80.75,23],   // deep core pylons
      [83.75,26],   // the xeno nest
      [88.25,27],   // the lattice survey
      [91.25,24],   // ghosts, and the drone lost (deathAt)
      [97.25,31],   // out of the nest, the swarm turned hostile (the splice runs under it)
      [102.31,32]   // the hive torn apart, to the last chords
    ]};
})();
