// The sound bank: plain data for @lowtolerance/taf-audio. Nothing here needs
// the engine, so the game runs silently wherever it is missing.
const rows = 32;
function pattern(...lanes) {
  const cells = new Array(rows*8).fill(null);
  for (const [lane,notes] of lanes) for (const [row,note] of notes) cells[row*8+lane] = note;
  return cells;
}
const every = (step,note,from=0)=>Array.from({length:Math.ceil((rows-from)/step)},(_,i)=>[from+i*step,typeof note==='function' ? note(i) : note]);
const project = data=>new TextEncoder().encode(JSON.stringify(data));

// D minor, mostly silence. FM bells over a sub that breathes every two bars.
const deep = project({bpm:60,patterns:[
  pattern([3,[[0,38],[16,38]]],[4,[[4,74],[11,69],[24,77]]],[0,[[0,50],[16,53]]]),
  pattern([3,[[0,34],[16,34]]],[4,[[6,72],[14,65],[27,69]]],[0,[[0,46],[16,53]]]),
  pattern([3,[[0,41],[16,36]]],[4,[[2,76],[12,72],[20,67]]],[0,[[0,53],[16,48]]]),
  pattern([3,[[0,38],[16,37]]],[4,[[8,74],[9,73],[26,61]]],[0,[[0,50],[16,49]]]),
]});
// Hunted: a steady push of eighths with a heart under it.
const line = [38,38,41,38,43,38,41,36], turn = [34,34,38,34,41,34,36,37];
const hunt = project({bpm:132,patterns:[
  pattern([5,[...every(8,36),...every(8,36,3)]],[2,every(2,i=>line[i%8]+(i>7 ? 0 : 0))],[7,every(4,60,2)],[1,[[0,62],[12,65],[22,69]]]),
  pattern([5,[...every(8,36),...every(8,36,3)]],[2,every(2,i=>turn[i%8])],[7,every(4,60,2)],[6,[[28,60],[30,60]]],[1,[[0,58],[12,62],[22,61]]]),
]});

export const sounds = {
  deep:{module:deep,loop:true,gain:.5,fadeIn:2,fadeOut:1,room:.6},
  hunt:{module:hunt,loop:true,gain:.55,fadeIn:.4,fadeOut:1.6,room:.2},
  drone:{synth:{layers:[
    {wave:'sine',freq:49,attack:3,hold:4,decay:3,level:.7},
    {wave:'sine',freq:73.4,attack:4,hold:2,decay:4,level:.3,vibrato:.15,vibratoRate:.3},
    {wave:'noise',attack:3,hold:3,decay:4,level:.35,lowpass:170},
  ]},channel:'ambience',loop:true,gain:.5,fadeIn:2},
  ping:{synth:{layers:[
    {wave:'sine',freq:1174,to:1160,attack:.004,hold:.05,decay:1.3,level:.8},
    {wave:'sine',freq:2348,attack:.002,hold:.01,decay:.3,level:.2},
  ]},gain:.55,room:.9,echo:.45,priority:3},
  'echo.small':{synth:{wave:'sine',freq:1760,attack:.002,hold:.02,decay:.28},gain:.4,room:.8,echo:.3},
  'echo.soft':{synth:{wave:'triangle',freq:392,to:330,slide:.3,attack:.02,hold:.05,decay:.4},gain:.45,room:.7},
  'echo.bell':{synth:{wave:'fm',freq:587,ratio:3.5,index:2,attack:.002,hold:.02,decay:1.1},gain:.32,room:.8},
  thrust:{synth:{wave:'noise',attack:.02,hold:.05,decay:.24,lowpass:420,lowpassTo:90},gain:.6},
  scrape:{synth:{wave:'noise',attack:.02,hold:.1,decay:.22,lowpass:900,highpass:180},gain:.3},
  clang:{synth:{layers:[{wave:'fm',freq:104,ratio:1.41,index:9,hold:.02,decay:.9},{wave:'noise',decay:.12,lowpass:1800,level:.6}]},gain:.6,room:.7,priority:4},
  wake:{synth:{wave:'saw',freq:72,to:128,slide:.7,attack:.12,hold:.25,decay:.7,lowpass:520,vibrato:1.4,vibratoRate:9},gain:.55,room:.6,priority:3},
  warden:{synth:{layers:[{wave:'saw',freq:36,to:54,slide:2,attack:.6,hold:1,decay:1.6,lowpass:260},{wave:'sine',freq:41,to:31,slide:2,attack:.3,hold:1,decay:2}]},gain:.8,room:.9,duck:.4,priority:5},
  nose:{synth:{wave:'noise',attack:.5,hold:.5,decay:.8,lowpass:240,lowpassTo:700},gain:.6,duck:.35,priority:4},
  bite:{synth:{layers:[{wave:'noise',decay:.2,lowpass:3000},{wave:'square',freq:150,to:40,slide:.25,decay:.35}]},gain:.6,priority:5},
  buoy:{synth:{play:'T220 O5 L16 C P C P C',wave:'square',duty:.2,lowpass:2600},gain:.3,room:.5,priority:2},
  click:{synth:{wave:'square',freq:900,hold:.004,decay:.03,lowpass:3000},gain:.25},
  pickup:{synth:{play:'T200 O5 L16 D F A',wave:'triangle'},gain:.35,room:.4},
  tape:{synth:{layers:[{wave:'noise',attack:.02,hold:.5,decay:.4,lowpass:3600,highpass:900,level:.4},{wave:'sine',freq:440,to:660,slide:.4,attack:.1,hold:.2,decay:.4,level:.4}]},gain:.4,duck:.5},
  bell:{synth:{wave:'fm',freq:220,ratio:2.76,index:3,hold:.02,decay:2.4},gain:.45,room:.8,priority:3},
  alarm:{synth:{play:'T160 O4 L8 A P A',wave:'square',lowpass:1600},gain:.25},
  death:{synth:{layers:[{wave:'noise',attack:.01,hold:.5,decay:2.6,lowpass:1400,lowpassTo:60},{wave:'sine',freq:110,to:28,slide:2.4,hold:.6,decay:2.2}]},gain:.75,room:.9,duck:.1,priority:6},
};
