// Writes what core.js gives for a ride on the flat, for AppTest.sameAsApp: node speed.js > file, then SPEEDS=file
const VR=require('../../core.js');
for(const [r,b,c,k] of [[70,9,.32,.004],[58.5,7,.25,.003],[95,12,.45,.008]]){
  console.log('set',r,b,c,k);const s={v:0,d:0,odo:0};
  for(let i=0;i<3000;i++){const P=i<800?97:i<1400?250:i<1600?0:i<2200?150+80*Math.sin(i/40):40;
    if(i)VR.step(s,{P,grade:0,m:r+b,cda:c,crr:k},i*.2-(i-1)*.2);console.log(i*.2,P,s.v*3.6)}}
