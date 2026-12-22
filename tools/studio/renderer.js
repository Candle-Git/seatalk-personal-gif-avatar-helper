/* The preview, thumbnail and exports share one normalized square scene.
   Progress is cyclic on [0,1). No duplicate end frame or random jumps. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(x,hi));
  const random = (n) => {
    let x = n | 0;
    return () => {
      x = (Math.imul(x,1664525)+1013904223) >>> 0;
      return x / 4294967296;
    };
  };
  const canvas=(w,h=w)=>{
    const node=document.createElement('canvas');
    node.width=w;node.height=h;
    return node;
  };
  function readImage(img, sample=false) {
    const w=img.naturalWidth,h=img.naturalHeight;
    if(!w||!h||w*h>48000000||Math.max(w,h)>16384) throw Error('图片尺寸不合适，请使用 4800 万像素以内的图片。');
    const scale=Math.min(1,1600/Math.max(w,h));
    const layer=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    const ctx=layer.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,0,0,layer.width,layer.height);
    const data=ctx.getImageData(0,0,layer.width,layer.height).data;
    // Keep the visible bounds for effects composited onto the GIF backdrop.
    let x1=layer.width,y1=layer.height,x2=-1,y2=-1,empty=0;
    for(let y=0,i=3;y<layer.height;y++){
      for(let x=0;x<layer.width;x++,i+=4){
        if(data[i]<12){empty++;continue;}
        if(x<x1)x1=x;if(y<y1)y1=y;if(x>x2)x2=x;if(y>y2)y2=y;
      }
    }
    if(x2<0) throw Error('这张图片是透明的，请换一张带有可见内容的图片。');
    const hasTransparency=empty>layer.width*layer.height*.004;
    return { layer, sample, hasTransparency, bounds:hasTransparency ? [x1,y1,x2-x1+1,y2-y1+1] : [0,0,layer.width,layer.height] };
  }
  const trimSize=s=>s.border==='cookie'?63:s.border==='candy'?52:0;
  const isPng=s=>!s.source.motion && s.fx==='none';
  // A PNG's transparent margins are part of the original composition.
  const sourceBounds=s=>isPng(s) ? [0,0,s.source.layer.width,s.source.layer.height] : s.source.bounds;
  function geometry(s) {
    const [, , w,h]=sourceBounds(s);
    const trim=trimSize(s);
    const padded=isPng(s) && s.source.hasTransparency;
    if(s.source.motion || padded){
      // Fit the complete animation inside the trim. A single pan and zoom
      // applies to every frame. Transparent stamps also fit in full, and
      // can be positioned freely rather than filling the entire crop.
      const frame=800-2*trim,size=frame*s.zoom/100,longest=Math.max(w,h);
      const width=size*(w/longest),height=size*(h/longest);
      const maxX=padded?width*.42:Math.max(0,(width-frame)/2);
      const maxY=padded?height*.42:Math.max(0,(height-frame)/2);
      return {frame,width,height,x:clamp(s.x,-maxX,maxX),y:clamp(s.y,-maxY,maxY),anchor:0,maxX,maxY};
    }
    // Fit the whole square crop inside the decorative trim. Switching frames
    // does not zoom the picture behind the trim or mask its four corners.
    const frame=s.source.hasTransparency ? 0 : 800-2*trim;
    // Framed portraits reaching the bottom edge shouldn't float above it.
    const edge=s.source.hasTransparency && s.source.bounds[1]+h>=s.source.layer.height-2;
    const scale=(frame ? frame/Math.min(w,h) : (800-2*trim)*(edge ? .96 : .895)/Math.max(w,h))*s.zoom/100;
    const width=w*scale,height=h*scale;
    const maxX=frame ? Math.max(0,(width-frame)/2) : width*.42;
    const maxY=frame ? Math.max(0,(height-frame)/2) : height*.42;
    const anchor=edge?Math.max(0,400-trim-height/2)+1:0;
    return {frame,width,height,x:clamp(s.x,-maxX,maxX),y:clamp(s.y,-maxY,maxY),anchor,maxX,maxY};
  }
  function tint(hex,v) {
    const ns=hex.slice(1).match(/../g).map(n=>parseInt(n,16));
    return 'rgb('+ns.map(n=>Math.round(n+(v>0 ? (255-n) : n)*v)).join(',')+')';
  }
  function disc(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,TAU);
    if (color) {c.fillStyle=color;c.fill();}
  }
  function backdrop(c,hex) {
    const bg=c.createRadialGradient(346,268,20,414,392,575);
    bg.addColorStop(0,tint(hex,.23));
    bg.addColorStop(.67,hex);
    bg.addColorStop(1,tint(hex,-.4));
    c.fillStyle=bg;c.fillRect(0,0,800,800);
    const seed=random(95);
    for(let i=0;i<68;i++){
      const x=seed()*800,y=seed()*800;
      disc(c,x,y,seed()*2.15+1,'#fffbe848');
    }
    // Evergreen silhouettes below the subject give depth even in the square crop.
    for(let i=0;i<13;i++){
      const x=i*70-24;
      const h=185+Math.abs(x-400)*.56+seed()*125;
      c.save();
      c.translate(x,824);c.scale(h/220,h/220);
      c.fillStyle= i%2 ? '#041e272b':'#06162222';
      c.beginPath();
      c.moveTo(0,-220);
      for(const k of [1,-1]){
        const points=[[26,-150],[16,-155],[44,-100],[28,-106],[55,-52],[36,-56],[70,0]];
        for (const [a,b] of k>0?points:points.reverse()) c.lineTo(a*k,b);
      }
      c.closePath();c.fill();c.restore();
    }
  }
  function base(c,s,layer) {
    const side=c.canvas.width;
    c.save();c.scale(side/800,side/800);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    const geo=geometry(s);
    const {frame,width,height,x,y}=geo;
    if(s.source.motion){
      // The encoder expects opaque pixels. Clear the entire logical screen
      // before drawing so transparent frames never show the previous pose.
      c.fillStyle='#f5f8fc';c.fillRect(0,0,800,800);
    }else if(s.source.hasTransparency && !isPng(s))backdrop(c,'#135d47');
    c.drawImage(layer,...sourceBounds(s),400+x-width/2,400+geo.anchor+y-height/2,width,height);
    c.restore();
  }
  // All motion is periodic. Keep the central face area clear even when a
  // particle drifts across the image rather than staying at either side.
  function faceWeight(x,y){
    const z=clamp((Math.hypot((x-400)/222,(y-356)/177)-.83)/.63,0,1);
    return z*z*(3-2*z);
  }
  // At 45 CSS pixels, 18 drawing units are one screen pixel. Keep a few
  // readable, staggered flakes near the rim and let the centre breathe.
  const haloSnow = (() => {
    const r=random(5839);
    const pieces=[];
    for(let i=0;i<64;i++) {
      const near=i%5===0;
      const lane=(i*5)%9;
      const baseX=near ? (i%2 ? 660:140)+(r()-.5)*108 : (lane+.2+r()*.6)*800/9;
      pieces.push({near,x:baseX,phase:(i*.61803398875+r()*.068)%1,spin:r(),
        amp:25+r()*36,radius:near?36+9*r():i%3===0?14+5*r():7.5+6*r(),
        alpha:near?.98:.70+.30*r()});
    }
    return pieces;
  })();
  function brightSnow(c,t,s){
    const n=Math.round(15+3.5*(s.density??6));
    const weight=s.snowStyle==='bold'?1.36:1.03;
    for(let i=0;i<n;i++){
      const v=haloSnow[i],p=t+v.spin;
      const f=(t+v.phase)%1;
      const y=-76+952*f;
      const offset=trimSize(s);
      const x=offset+(v.x+v.amp*Math.sin(TAU*p)+9*Math.sin(TAU*(p*2+v.phase)))*(1-offset/400);
      const w=faceWeight(x,y);
      const opacity=(v.near?.018:.07)+(v.near?.982:.93)*w;
      const size=v.radius*(.6+.4*w)*weight;
      c.globalAlpha=v.alpha*opacity;
      if(v.near){
        c.save();c.translate(x,y);c.rotate(TAU*p/6);c.scale(size,size);
        c.lineCap='round';c.lineJoin='round';c.beginPath();
        for(let arm=0;arm<6;arm++){
          // Build vertex coordinates explicitly so Skia, WebKit and native
          // browser Canvas all preserve six separate branches.
          const a=arm*TAU/6,ux=Math.cos(a),uy=Math.sin(a);
          c.moveTo(0,0);c.lineTo(ux,uy);
          c.moveTo(.74*ux-.20*uy,.74*uy+.20*ux);
          c.lineTo(.53*ux,.53*uy);
          c.lineTo(.74*ux+.20*uy,.74*uy-.20*ux);
        }
        c.strokeStyle='#143e6240';c.lineWidth=.27;c.stroke();
        c.strokeStyle='#f9ffff';c.lineWidth=.16;c.stroke();
        disc(c,0,0,.25,'#fff');c.restore();
      } else {
        disc(c,x,y+1.5,size+1.8,'#12415d4c');
        disc(c,x,y,size,'#fff');
      }
    }
  }
  function heart(c,x,y,r,a,color){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
    c.beginPath();c.moveTo(0,.98);
    c.bezierCurveTo(-.2,.8,-1.08,.32,-1.08,-.34);
    c.bezierCurveTo(-1.08,-.96,-.36,-1.12,0,-.57);
    c.bezierCurveTo(.36,-1.12,1.08,-.96,1.08,-.34);
    c.bezierCurveTo(1.08,.32,.2,.8,0,.98);
    c.lineJoin='round';c.lineWidth=.32;c.strokeStyle='#68203891';c.stroke();
    c.lineWidth=.21;c.strokeStyle='#fff5df';c.stroke();c.fillStyle=color;c.fill();
    c.beginPath();c.moveTo(-.74,-.31);c.quadraticCurveTo(-.73,-.56,-.5,-.58);
    c.lineCap='round';c.lineWidth=.15;c.strokeStyle='#fffbf4';c.stroke();c.restore();
  }
  function floatingHearts(c,t,s){
    const n=5+Math.round((s.density??6)*.85), margin=trimSize(s);
    const palette=['#ff3862','#ff7896','#ff4a52','#ff98b3'];
    for(let i=0;i<n;i++){
      const p=(t+(i+.1*Math.sin(i*4))/n)%1, side=i%2?1:-1;
      const lane=102+((i*67)%115);
      const y=880-960*p;
      const x=400+side*(400-margin-(lane+40*Math.sin(TAU*(p+i*.17))+10*Math.sin(TAU*2*p))*(1-margin/400));
      const w=faceWeight(x,y);
      const expansion=.91+.09*Math.sin(TAU*(3*p+i*.16));
      const size=(i%3===1?29:43)*expansion*(.62+.38*w);
      c.globalAlpha=(.10+.90*w)*clamp(7*Math.min(p,1-p),0,1);
      heart(c,x,y,size,.28*Math.sin(TAU*(2*p+i*.22)),palette[i%4]);
    }
  }
  const ribbonSeeds=(()=>{
    const rnd=random(1239);
    return Array.from({length:48},(_,i)=>({
      x:((i*7)%13+.15+rnd()*.7)*800/13,phase:(i*.381966+rnd()*.12)%1,spin:rnd(),
      depth:.73+.39*rnd(),side:i%2?-1:1,turns:2+Math.floor(rnd()*3)
    }));
  })();
  function confetti(c,t,s){
    const colors=['#ff3861','#53ddf4','#ffc42e','#85ecac','#ff7ed4','#f9ed7b'];
    const n=12+Math.round(2.8*(s.density??6));
    for(let i=0;i<n;i++){
      const v=ribbonSeeds[i],f=(t+v.phase)%1;
      const y=920*f-60;
      const x=v.x+v.side*56*Math.sin(TAU*(f+v.spin));
      const w=faceWeight(x,y);
      c.globalAlpha=.035+.965*w;
      c.save();c.translate(x,y);
      c.rotate(TAU*(v.spin+v.side*f)+.37*Math.sin(TAU*3*f));
      const scale=v.depth*(.62+.38*w);
      c.scale(scale*(.34+.66*Math.abs(Math.cos(TAU*(v.turns*f+v.spin)))),scale);
      c.beginPath();c.moveTo(-15,-31);c.quadraticCurveTo(-7,-5,-16,24);
      c.lineTo(13,33);c.quadraticCurveTo(24,2,14,-25);c.closePath();
      c.strokeStyle='#23144273';c.lineJoin='round';c.lineWidth=8;c.stroke();
      c.strokeStyle='#fff4df';c.lineWidth=4;c.stroke();c.fillStyle=colors[i%colors.length];c.fill();
      c.restore();
    }
  }
  function squareRim(c,inset,width,color){
    c.strokeStyle=color;c.lineWidth=width;c.lineJoin='miter';
    c.strokeRect(inset,inset,800-2*inset,800-2*inset);
  }
  // Draw on a 0..800 coordinate system, rotating the current edge to the top.
  function edges(c,draw){
    for(let i=0;i<4;i++){
      c.save();c.translate(400,400);c.rotate(i*TAU/4);c.translate(-400,-400);
      draw(i);c.restore();
    }
  }
  function berrySprig(c,x,y,angle){
    c.save();c.translate(x,y);c.rotate(angle);c.lineJoin='round';c.lineCap='round';
    for(const k of [1,-1]){
      c.save();c.scale(k,1);
      c.beginPath();c.moveTo(-9,0);c.quadraticCurveTo(12,-41,48,-43);
      c.quadraticCurveTo(46,-20,92,-24);c.quadraticCurveTo(79,4,104,18);
      c.quadraticCurveTo(76,16,59,41);c.quadraticCurveTo(36,20,17,37);c.closePath();
      c.lineWidth=14;c.strokeStyle='#fff3dc';c.stroke();
      c.lineWidth=6;c.strokeStyle='#0a482e';c.stroke();
      c.fillStyle=k===1?'#10804b':'#23a467';c.fill();
      c.beginPath();c.moveTo(3,2);c.quadraticCurveTo(50,-5,85,13);
      c.lineWidth=4;c.strokeStyle='#98db8b';c.stroke();c.restore();
    }
    for(const [bx,by] of [[-22,4],[14,-9],[11,24]]){
      disc(c,bx,by,22,'#82132e');disc(c,bx,by-2,17.5,'#f32741');
      disc(c,bx-5,by-8,5,'#fff7e2');
    }
    c.restore();
  }
  function sugarCane(c,t){
    // The repeat length divides each side evenly, so the stripes flow
    // clockwise through the mitred corners and never jump at the loop.
    squareRim(c,27,57,'#fff4d9');
    const span=800/7;
    edges(c,()=>{
      c.beginPath();c.moveTo(-1,-1);c.lineTo(801,-1);c.lineTo(750,51);c.lineTo(50,51);c.closePath();c.clip();
      c.fillStyle='#fff9ee';c.fillRect(0,0,800,52);
      for(let i=-2;i<9;i++){
        const x=(i+t)*span;
        for(const [off,width,col] of [[0,51,'#e41335'],[63,10,'#ed3351']]){
          c.fillStyle=col;c.beginPath();c.moveTo(x+off,-2);c.lineTo(x+off+width,-2);
          c.lineTo(x+off+width-39,54);c.lineTo(x+off-39,54);c.fill();
        }
      }
      const lacquer=c.createLinearGradient(0,0,0,51);
      for(const [p,k] of [[0,'#7e142631'],[.23,'#fff2d850'],[.49,'#ffffff00'],[.73,'#e4aa6808'],[1,'#810c2c49']])lacquer.addColorStop(p,k);
      c.fillStyle=lacquer;c.fillRect(0,0,800,52);
    });
    squareRim(c,3,6,'#c61c36');
    squareRim(c,50,5,'#a91b32');
    squareRim(c,56,6,'#fff4db');
    squareRim(c,60,2,'#63332078');
    const wiggle=.065*Math.sin(TAU*2*t);
    berrySprig(c,77,77,-Math.PI/4+wiggle);
    berrySprig(c,723,723,Math.PI*.75+wiggle);
  }
  function gingerbread(c,x,y,angle){
    c.save();c.translate(x,y);c.rotate(angle);c.lineJoin='round';c.lineCap='round';
    // One baked silhouette and a continuous icing contour at chat size.
    const limb=(a,b,d,e)=>{c.moveTo(a,b);c.lineTo(d,e);};
    for(const [color,delta] of [['#783719',20],['#fff6dd',12],['#c57631',0]]){
      c.strokeStyle=color;c.lineWidth=34+delta;
      c.beginPath();limb(-51,2,-25,12);limb(-25,12,25,12);limb(25,12,50,-5);
      limb(-21,58,-3,20);limb(21,58,3,20);c.stroke();
      disc(c,0,-32,37+delta/2,color);
    }
    disc(c,-13,-36,5,'#512821');disc(c,13,-36,5,'#512821');
    c.beginPath();c.arc(0,-31,15,.16*Math.PI,.84*Math.PI);c.strokeStyle='#fff5e5';c.lineWidth=4.7;c.stroke();
    for(const k of [1,-1]){
      disc(c,22*k,-27,5.5,'#ff9985');
      c.strokeStyle='#fff2db';c.lineWidth=5;c.beginPath();limb(k*39,-8,k*45,12);limb(k*11,46,k*29,37);c.stroke();
    }
    disc(c,0,12,7,'#e62e3a');disc(c,0,31,6,'#16714b');c.restore();
  }
  function bakedEdge(c){
    squareRim(c,33,69,'#7a3519');
    squareRim(c,32,62,'#cf7631');
    squareRim(c,32,49,'#e6994d');
    const crumb=random(7522);
    edges(c,()=>{
      for(let i=0;i<100;i++)disc(c,crumb()*800,4+crumb()*55,1+crumb()*2.8,i%3?'#a6542180':'#ffdc8880');
      c.lineCap='round';c.lineJoin='round';
      for(const [y,stroke,weight] of [[54,'#90411e',19],[51,'#fff6da',15],[48,'#fffdf3',6]]){
        c.beginPath();c.moveTo(54,y);
        const span=692/10;
        for(let i=0;i<10;i++){
          const x=54+i*span;
          c.bezierCurveTo(x+13,y+19,x+span-13,y+19,x+span,y);
        }
        c.strokeStyle=stroke;c.lineWidth=weight;c.stroke();
      }
      for(let i=0;i<8;i++){
        const x=86+i*88;
        disc(c,x,25,8,'#ac5c2a');disc(c,x,23,6,'#fff2bf');
      }
    });
    squareRim(c,4,5,'#90431c');
    squareRim(c,9,3,'#fad085');
  }
  function cookieTrim(c,t){
    const palette=['#e93844','#168962','#ffc02b','#e8384f','#118965','#fff1c4'];
    edges(c,k=>{
      for(let i=0;i<7;i++){
        const pos=i+7*k;
        const pulse=Math.pow(.5+.5*Math.cos(TAU*(2*t-pos/7)),3);
        const x=118+i*94,y=30+4*pulse,r=12+8*pulse;
        disc(c,x,y+3,r+3,'#913f1d');disc(c,x,y,r+2,'#fff6dd');disc(c,x,y,r-1,palette[pos%palette.length]);
        disc(c,x-r*.27,y-r*.34,r*.23,'#fff9df');
      }
    });
    gingerbread(c,83,92,-.47+.15*Math.sin(TAU*2*t));
    gingerbread(c,718,704,.43-.15*Math.sin(TAU*2*t));
    for(const [x,y,k] of [[735,65,1],[64,735,-1]]){
      heart(c,x,y,39+8*Math.sin(TAU*(3*t+.1*k)),.32*k,'#ec3046');
    }
  }
  function foreground(c,phase,s) {
    if(s.fx==='none' && !trimSize(s))return;
    const t=s.fx==='none' ? .16 : phase-Math.floor(phase);
    c.save();c.scale(c.canvas.width/800,c.canvas.height/800);
    c.save();
    if(s.fx==='snow')brightSnow(c,t,s);
    if(s.fx==='hearts')floatingHearts(c,t,s);
    if(s.fx==='confetti')confetti(c,t,s);
    c.restore();
    if(s.border==='candy')sugarCane(c,t);
    if(s.border==='cookie')cookieTrim(c,t);
    c.restore();
  }
  function scene(s,side){
    const still=canvas(side);
    const png=isPng(s);
    const c=still.getContext('2d',{alpha:png});
    const frames=s.source.motion?.frames;
    let current=-1;
    function paint(index){
      base(c,s,frames?frames[index]:s.source.layer);
      if(s.border==='cookie'){
        c.save();c.scale(side/800,side/800);bakedEdge(c);c.restore();
      }
      current=index;
    }
    if(!frames)paint(0);
    return (target,phase,index=0)=>{
      if(frames && current!==index)paint(index);
      if(png)target.clearRect(0,0,side,side);
      target.drawImage(still,0,0);
      foreground(target,phase,s);
    };
  }
  localStudio.AvatarArt=Object.freeze({readImage,geometry,scene,canvas});
})();
