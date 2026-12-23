// Shapes are authored at 800 x 800. Keep the face clear and make the
// silhouette readable when the finished avatar is only 32 pixels wide.
function createStudioOrnaments({TAU,clamp,disc,edges,squareRim,heart,faceWeight,berrySprig,sugarCane,cookieTrim,brightSnow,floatingHearts,confetti}){
  const tau=TAU;
  const frames=[
    ['plain','无框','None',0],
    ['candy','圣诞糖','Candy',52,sugarCane],
    ['cookie','糖霜饼干','Cookie',63,cookieTrim],
    ['pine','松枝彩灯','Pine lights',54,pine],
    ['gala','流金 2027','Gold 2027',38,gala],
    ['lantern','红灯笼','Lanterns',39,lanterns],
    ['aurora','冰雪极光','Aurora',45,aurora],
    ['sakura','樱花','Sakura',37,blossoms],
    ['wave','海盐浪花','Waves',46,waves],
    ['paws','猫爪','Paws',41,paws],
    ['pixel','像素心','Pixel love',40,arcade],
    ['daisy','雏菊格纹','Daisies',48,gingham],
  ];
  const effects=[
    ['none','无','None'],
    ['visible','大雪花','Snow',brightSnow],
    ['bold','特大雪花','Blizzard',brightSnow],
    ['fireworks','烟花','Fireworks',fireworks],
    ['hearts','飘心','Hearts',floatingHearts],
    ['confetti','彩纸','Confetti',confetti],
    ['petals','花瓣','Petals',petals],
    ['bubbles','泡泡','Bubbles',bubbles]
  ];
  const pins=[
    ['none','无','None'],
    ['hat','圣诞帽','Santa hat',santa],
    ['crown','小皇冠','Crown',crown],
    ['bow','蝴蝶结','Bow',bow]
  ];
  const index=list=>Object.fromEntries(list.map(row=>[row[0],row]));
  const border=index(frames),fx=index(effects),pin=index(pins);
  const phase=(n)=>n-Math.floor(n);
  const pulse=n=>.5+.5*Math.cos(tau*n);
  function at(c,x,y,r,a,fn){
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);fn();c.restore();
  }
  function paint(c,fill,edge,width){
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.lineJoin='round';c.stroke();}
  }
  function line(c,x,y,u,v,w,color){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineCap='round';paint(c,null,color,w);
  }
  function shape(c,d,fill,color,width){
    c.beginPath();c.moveTo(d[0],d[1]);
    for(let i=2;i<d.length;i+=2)c.lineTo(d[i],d[i+1]);
    c.closePath();paint(c,fill,color,width);
  }
  function oval(c,x,y,a,b,angle,fill,color,width){
    c.beginPath();c.ellipse(x,y,a,b,angle,0,tau);paint(c,fill,color,width);
  }
  function gradient(c,x,y,x2,y2,colors){
    const g=c.createLinearGradient(x,y,x2,y2);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  function gleam(c,x,y,r,color='#fffde3',a=0){
    at(c,x,y,r,a,()=>{
      c.beginPath();c.moveTo(0,-1);
      for(let i=0;i<4;i++){
        const dx=[1,0,-1,0][i],dy=[0,1,0,-1][i];
        c.quadraticCurveTo((dx+dy)*.13,(dy-dx)*.13,dx,dy);
      }
      paint(c,color);
    });
  }
  function corner(c,n,fn){
    for(let k=0;k<4;k+=n)at(c,400,400,1,k*tau/4,()=>{c.translate(-400,-400);fn(k);});
  }
  function pine(c,t){
    squareRim(c,26,59,'#103e41');squareRim(c,52,9,'#ffe191');
    const bulbs=['#ff4a53','#ffe462','#6cffff','#ff825f','#fff2ac'];
    edges(c,k=>{
      for(let i=0;i<22;i++){
        const x=39+i*34,tilt=.13*Math.sin(tau*(t+i/11));
        for(const side of [-1,1]){
          oval(c,x,26+side*12,30,10,.43*side+tilt,(i+k)%2?'#21805b':'#12644c');
          line(c,x-14,26+side*5,x+13,26+side*18,3,'#65b877');
        }
      }
      c.beginPath();c.moveTo(0,21);
      for(let i=0;i<4;i++)c.quadraticCurveTo(100+200*i,65,200+200*i,21);
      paint(c,null,'#093b2a',6);
      for(let i=0;i<8;i++){
        const q=8*k+i,x=i*92+78,y=30+8*Math.sin(tau*i/2+1);
        const light=pulse(t*2-q/4)**1.45;
        const ink=bulbs[q%5],r=13+light*10;
        disc(c,x,y,r+11,ink+'44');disc(c,x,y,r+4,'#0b4536');disc(c,x,y,r+1,ink);
        disc(c,x-3,y-4,4+7*light,'#fffce1');
        if(light>.54)gleam(c,x,y,37*(light-.35),'#fff');
      }
    });
    berrySprig(c,75,73,-.78+.06*Math.sin(tau*t*2));
    berrySprig(c,725,727,2.36+.06*Math.sin(tau*t*2));
  }
  // Gold numerals are paths, not a system font. A mirrored shine crosses
  // the double rule, with an enamel date plaque on the lower edge only.
  function gala(c,t){
    const dx=360*Math.sin(tau*t);
    const gold=gradient(c,dx-130,0,dx+1050,600,['#b37835','#ffde81','#fffbe6','#e59630','#fff1a3','#cd863b','#ffe699']);
    squareRim(c,19,41,'#202046');squareRim(c,7,10,gold);squareRim(c,29,8,gold);
    squareRim(c,39,6,'#fff2ba');
    edges(c,k=>{
      for(let i=0;i<13;i++){
        const v=pulse(2*t-i/13-k*.25)**5;
        gleam(c,100+i*50,19,8+v*18,v>.4?'#fff':'#ffc352');
      }
    });
    for(const [x,y,k] of [[58,56,0],[742,56,1],[53,747,1],[747,747,0]]){
      const v=pulse(t*2+k*.5);
      disc(c,x,y,33,'#181b39');gleam(c,x,y,49+v*13,'#ef9b34',.12);
      gleam(c,x,y,41+v*13,'#ffe474',.12);gleam(c,x,y,19+v*12);
      gleam(c,x+(x>400?-65:65),y,10+v*13,'#fff4b2');
    }
    c.beginPath();c.roundRect(252,700,296,95,34);paint(c,'#1a1c42',gold,10);
    const two=[-17,-16,-12,-24,10,-24,17,-17,17,-8,-17,16,-17,24,18,24];
    const zero=[-17,-14,-9,-24,9,-24,17,-14,17,14,9,24,-9,24,-17,14,-17,-14];
    const seven=[-17,-23,18,-23,-8,24];
    [two,zero,two,seven].forEach((d,i)=>{
      const x=311+i*59;c.beginPath();c.moveTo(x+d[0],748+d[1]);
      for(let j=2;j<d.length;j+=2)c.lineTo(x+d[j],748+d[j+1]);
      c.lineCap='round';paint(c,null,gold,14);
    });
    gleam(c,265,709,11+23*pulse(t*2));gleam(c,531,779,10+19*pulse(t*2+.5));
  }
  function lantern(c,x,y,s,angle){
    at(c,x,y,s,angle,()=>{
      line(c,0,0,0,20,5,'#ffdf7a');
      line(c,0,127,0,161,12,'#fec448');
      for(const dx of [-7,0,7])line(c,dx*.5,148,dx,173-Number(dx===0)*3,6,'#ffcc47');
      oval(c,0,76,57,54,0,'#ea2732','#84122e',8);
      oval(c,0,76,43,54,0,'#f8422e','#ffad3d',5);
      oval(c,0,76,20,54,0,'#ff6844','#ffd066',4);
      for(const yy of [17,123]){
        c.beginPath();c.roundRect(-25,yy,50,14,6);paint(c,'#ffe072','#a83125',4);
      }
      gleam(c,0,75,19,'#fff3a0');disc(c,-32,54,7,'#fff5c0');
    });
  }
  function lanterns(c,t){
    squareRim(c,19,42,'#9b1732');squareRim(c,18,28,'#e43033');squareRim(c,37,7,'#ffca56');
    edges(c,k=>{
      for(let i=0;i<9;i++){
        const x=80+80*i,v=pulse(2*t-i/9-k/2);
        shape(c,[x-15,19,x,6,x+15,19,x,32],v>.72?'#fff2a2':'#ff9e44');
        line(c,x+29,19,x+50,19,4,'#ffd36a');
      }
    });
    for(const side of [-1,1]){
      const tilt=side*.05+Math.sin(tau*t*2+side*.85)*.19;
      lantern(c,400+side*297,9,1.06,tilt);lantern(c,400+side*193,9,.65,tilt*.67);
      const x=400+side*338;
      at(c,x,744,1,0,()=>{
        c.beginPath();c.moveTo(-65,31);c.bezierCurveTo(-74,1,-54,-19,-30,-16);
        c.bezierCurveTo(-25,-57,40,-58,39,-16);c.bezierCurveTo(88,-18,88,43,58,43);
        c.lineTo(-55,43);c.closePath();paint(c,'#ffdc78','#b4351d',5);
        c.beginPath();c.arc(3,-8,19,.45,5.45);paint(c,null,'#f09926',6);
      });
    }
  }
  function crystal(c,x,y,size,angle){
    at(c,x,y,size,angle,()=>{
      for(let i=0;i<6;i++){
        c.rotate(tau/6);
        for(const [ink,w] of [['#467cca',.28],['#fff',.16]]){
          line(c,0,0,0,-.94,w,ink);line(c,-.23,-.73,0,-.49,w,ink);line(c,.23,-.73,0,-.49,w,ink);
        }
      }
      disc(c,0,0,.22,'#aeecff');disc(c,0,0,.11,'#fff');
    });
  }
  function aurora(c,t){
    const u=330*Math.cos(tau*t),v=330*Math.sin(tau*t);
    const g=gradient(c,u,v,800+u,800+v,['#96f7fc','#497cf4','#bc7cf6','#74fff1','#387adf','#cc8bff','#76edfc']);
    squareRim(c,22,49,g);squareRim(c,44,7,'#d6ffff');squareRim(c,5,7,'#ffffff9e');
    edges(c,k=>{
      for(let i=0;i<8;i++){
        const x=103+i*85;
        gleam(c,x,21,11+19*pulse(2*t+i/8+k/4)**2,'#f4fffe',.15);
      }
    });
    corner(c,2,()=>crystal(c,83,83,63,tau*t/6));
    corner(c,2,()=>{gleam(c,741,59,53,'#7bbdea');gleam(c,741,59,43,'#fff');});
  }
  function flower(c,x,y,r,angle,daisy=false){
    const pink='#bd4666',edge=daisy?'#457257':pink;
    at(c,x,y,r,angle,()=>{
      const count=daisy?8:5;
      for(let i=0;i<count;i++){
        c.rotate(tau/count);c.beginPath();
        if(daisy)c.ellipse(0,-.55,.24,.44,0,0,tau);
        else{
          c.moveTo(0,0);c.bezierCurveTo(-.21,-.11,-.61,-.78,-.15,-.97);
          c.lineTo(0,-.84);c.lineTo(.15,-.97);c.bezierCurveTo(.61,-.78,.21,-.11,0,0);
        }
        paint(c,daisy?'#fffef0':'#ffdfeb',edge,.055);
      }
      disc(c,0,0,daisy?.4:.35,daisy?'#ad612c':'#ff89a2');disc(c,0,0,.29,'#ffd259');
      disc(c,-.09,-.08,.095,'#fff5cd');
    });
  }
  function blossoms(c,t){
    squareRim(c,17,41,'#b54974');squareRim(c,20,34,'#ff99b7');squareRim(c,37,6,'#fff2f0');
    edges(c,k=>{
      for(let i=0;i<9;i++){
        const x=86+i*77,v=pulse(t*2+i/9+k/2);
        if(i%3)oval(c,x,20,22,8,.25-.6*v,'#ffebed');
        else flower(c,x,22,23+v*12,tau*t/5);
      }
    });
    corner(c,2,()=>{
      oval(c,139,59,38,15,-.55,'#7baf75','#fff7d3',5);
      oval(c,48,126,31,13,.53,'#94c880','#fff7d3',5);
      flower(c,81,79,69+.9*Math.sin(tau*t),-.12+tau*t/5);
      flower(c,148,35,35,.1-tau*t/5);
    });
    corner(c,2,()=>flower(c,747,54,49,.1-tau*t/5));
  }
  function starfish(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      c.beginPath();c.moveTo(0,-.94);
      for(let j=0;j<5;j++){
        c.bezierCurveTo(.14,-.98,.12,-.51,.23,-.32);
        c.quadraticCurveTo(.33,-.23,.89,-.29);c.rotate(tau/5);
      }
      c.closePath();paint(c,'#ff9142','#9d472d',.13);
      for(let j=0;j<5;j++){disc(c,0,-.48,.085,'#ffe6a2');c.rotate(tau/5);}
      disc(c,0,0,.13,'#ffc466');
    });
  }
  function waves(c,t){
    squareRim(c,22,50,'#1466ae');squareRim(c,29,36,'#26b2ca');
    edges(c,k=>{
      c.beginPath();c.moveTo(-1,-1);c.lineTo(801,-1);c.lineTo(715,85);c.lineTo(85,85);c.closePath();c.clip();
      for(const [y,d,ink] of [[51,12,'#f6fff8'],[42,12,'#8ae6da'],[28,10,'#139dc9'],[14,8,'#2357ad']]){
        c.beginPath();c.moveTo(-100,0);
        for(let i=-2;i<=7;i++){
          const x=(i+t)*800/6;
          c.lineTo(x,y);c.bezierCurveTo(x+43,y+d*2,x+104,y-d*2,x+800/6,y);
        }
        c.lineTo(1000,-1);c.closePath();paint(c,ink);
      }
      for(let i=0;i<13;i++){
        const x=25+i*63;disc(c,x,25+8*Math.cos(tau*(t-i/2)),3+4*pulse(t*2+i/6),'#defcff');
      }
    });
    corner(c,2,()=>starfish(c,69,72,62,.2+.23*Math.sin(tau*2*t)));
    corner(c,2,()=>{disc(c,748,55,27,'#efffff');disc(c,748,55,18,'#85eaf3');disc(c,741,48,7,'#fff');});
  }
  function paw(c,x,y,s,angle,ink){
    at(c,x,y,s,angle,()=>{
      c.beginPath();c.moveTo(0,.72);c.bezierCurveTo(-1.25,1.06,-.64,-.18,0,-.18);
      c.bezierCurveTo(.64,-.18,1.25,1.06,0,.72);paint(c,ink);
      for(const side of [-1,1]){
        oval(c,side*.74,-.12,.22,.3,side*.48,ink);
        oval(c,side*.28,-.61,.23,.31,side*.15,ink);
      }
    });
  }
  function paws(c,t){
    squareRim(c,20,45,'#714030');squareRim(c,21,34,'#ffda9b');squareRim(c,43,5,'#fff5dc');
    edges(c,k=>{
      for(let i=0;i<7;i++){
        const f=pulse(t*2-(i+7*k)/7)**3;
        const x=105+i*98,y=21+(i%2?-3:3);
        paw(c,x,y,16+9*f,1.4+(i%2?.3:-.3),f>.4?'#c84559':'#ae682f');
      }
    });
    for(const d of [-1,1]){
      at(c,400+d*338,62,1,d*(.15+.10*Math.sin(tau*t*2)),()=>{
        disc(c,0,0,62,'#744027');disc(c,0,0,55,'#fffae7');
        paw(c,0,0,46,d*.42,'#ff7a8b');
      });
      at(c,400+d*336,738,1,d*-.4,()=>{
        disc(c,0,0,51,'#744027');disc(c,0,0,45,'#fff3d6');
        paw(c,0,0,37,d*.1,'#b76a36');
      });
    }
  }
  function pixelHeart(c,x,y,s,ink){
    const d=[-4,-2,-3,-2,-3,-3,-1,-3,-1,-2,1,-2,1,-3,3,-3,3,-2,4,-2,4,1,3,1,3,2,2,2,2,3,1,3,1,4,-1,4,-1,3,-2,3,-2,2,-3,2,-3,1,-4,1];
    at(c,x,y,s,0,()=>{
      shape(c,d,ink,'#210e4f',1);
      c.fillStyle='#fffafa';c.fillRect(-2.65,-1.93,1.33,1.28);
    });
  }
  function arcade(c,t){
    squareRim(c,19,43,'#29104e');squareRim(c,5,9,'#ae92fe');squareRim(c,39,6,'#04f3ff');
    edges(c,k=>{
      for(let i=0;i<14;i++){
        const pass=pulse(t*2-i/14-k*.5)**5;
        c.fillStyle=pass>.35?'#ff77df':i%2?'#8060e0':'#c185fe';
        c.fillRect(62+49*i,13,34,16);
        if(pass>.65){c.fillStyle='#fff';c.fillRect(62+49*i,13,34,7);}
      }
    });
    corner(c,2,()=>pixelHeart(c,77,69,13+3*pulse(t*3),'#ff5792'));
    corner(c,2,()=>{
      c.fillStyle='#301156';c.fillRect(713,20,79,79);
      c.fillStyle='#5ceffc';c.fillRect(714,48,74,22);c.fillRect(740,23,22,74);
      c.fillStyle='#fbfdff';c.fillRect(740,48,22,22);
    });
  }
  function gingham(c,t){
    squareRim(c,24,53,'#40816c');squareRim(c,24,43,'#fdf7cf');squareRim(c,50,6,'#fffae6');
    edges(c,k=>{
      c.fillStyle='#4cb98da1';
      for(let i=0;i<16;i++)c.fillRect(7+i*50,3,25,42);
      c.fillRect(0,14,800,20);
      for(let i=0;i<26;i++)line(c,i*30+11,40,i*30+25,40,4,'#fffef3');
      for(let i=0;i<3;i++){
        const x=202+198*i;
        flower(c,x,27,29+5*pulse(i/3+2*t),tau*t/8,true);
      }
    });
    corner(c,1,k=>{
      const a=.25*Math.sin(tau*2*t+k);
      oval(c,129,68,38,17,-.55+a,'#368461','#fff7d5',6);
      flower(c,65,65,62,a,true);
    });
  }
  function fireworks(c,t){
    for(let i=0;i<7;i++){
      const p=phase(2*t+i/7),f=(p-.22)/.78,x=[114,633,188,679,105,587,390][i],y=[214,636,642,232,482,125,695][i];
      const color=['#ffe368','#ff82ad','#75f4ff','#ffc077'][i%4];
      if(f<0){
        const d=y+175*(1-p/.22);
        line(c,x,d,x,d+42,9,'#ffbc58');disc(c,x,d,8,'#fff6ce');continue;
      }
      const r=18+104*(1-(1-f)**3),a=f*f*52;
      at(c,x,y+a,1,i,()=>{
        c.globalAlpha=clamp((1-f)*2.4,0,1);
        if(f<.27)gleam(c,0,0,36*(1-f/.27),'#fff7bd');
        for(let arm=0;arm<12;arm++){
          c.rotate(tau/12);
          const q=r*(arm%2?.72:1),len=(1-f)*.37*q;
          line(c,0,-q+len,0,-q,15,'#70366590');
          line(c,0,-q+len,0,-q,11,color);disc(c,0,-q,5.8,'#ffffe6');
        }
      });
    }
  }
  function petals(c,t,s){
    for(let i=0;i<17;i++){
      const f=phase(t+i*.618),y=-99+1000*f;
      const x=400+(i%2?1:-1)*(234+84*Math.sin(tau*(f+i*.23))+28*Math.cos(tau*2*f));
      const size=27+9*(i%3);
      c.globalAlpha=.12+.88*faceWeight(x,y);
      at(c,x,y,size,(f*2+i)*tau/2,()=>{
        if(i%5===0)return flower(c,0,0,1.25,tau*f/5);
        c.scale(.55+.45*pulse(2*f+i*.7),1);
        c.beginPath();c.moveTo(0,1);c.bezierCurveTo(-.72,.63,-1.05,-.86,-.17,-1);
        c.lineTo(0,-.72);c.lineTo(.17,-1);c.bezierCurveTo(1.05,-.86,.72,.63,0,1);
        paint(c,gradient(c,0,-1,0,1,['#fff6f1','#ff94b3','#ff5e97']),'#b233687f',.1);
      });
    }
  }
  function bubbles(c,t){
    for(let i=0;i<14;i++){
      const p=phase(t+i*.618),x=400+(i%2?1:-1)*(234+81*Math.sin(tau*(p+i*.24)));
      const y=846-p*914,r=(i%3?35:62)*(1-.25*Math.sin(tau*(i+2*p)));
      const a=clamp(8*Math.min(p,1-p),0,1)*(.15+.85*faceWeight(x,y));
      c.globalAlpha=a;
      const g=c.createRadialGradient(x-r*.2,y-r*.28,1,x,y,r);
      g.addColorStop(0,'#baf7ff13');g.addColorStop(.62,'#a6eeff38');g.addColorStop(.88,'#6ad7f4a9');g.addColorStop(1,'#f9bcff');
      disc(c,x,y,r,g);paint(c,null,'#36649b99',9);paint(c,null,'#ddffff',6);
      oval(c,x-r*.37,y-r*.49,r*.26,r*.13,-.59,'#fff');disc(c,x+r*.43,y+r*.51,.12*r,'#ffebfb');
    }
  }
  // One accessory is composed in its own local coordinates. The cuff stays
  // near the hairline while the fabric and pom-pom move on different arcs.
  function santa(c,t,moving){
    const stroke='#682631',flutter=moving?Math.sin(tau*(2*t-.11)):0;
    const px=72+flutter*8,py=5+Math.cos(tau*2*t)*(moving?7:0);
    const cap=gradient(c,-54,-48,14,28,['#ff7161','#fa393b','#de1836','#b4142b']);
    c.beginPath();c.moveTo(-79,26);c.bezierCurveTo(-77,-14,-50,-53,-9,-53);
    c.bezierCurveTo(41,-56,px+6,py-32,px+5,py);
    c.quadraticCurveTo(px-16,py+14,42,-9);c.lineTo(60,26);c.closePath();paint(c,cap,stroke,5);
    c.beginPath();c.moveTo(36,-15);c.quadraticCurveTo(50,-12,56,15);c.lineTo(26,14);c.quadraticCurveTo(32,2,36,-15);
    paint(c,'#a31129');c.beginPath();c.moveTo(35,-17);c.quadraticCurveTo(46,-11,54,6);paint(c,null,stroke,4);
    c.beginPath();c.moveTo(-59,-8);c.quadraticCurveTo(-47,-35,-19,-40);c.lineCap='round';paint(c,null,'#ffafa0',6);
    for(let i=0;i<4;i++){
      const x=-49+i*20,y=-4-Math.sin(i*1.05)*9;
      line(c,x-3,y-3,x,y+1,3,'#ffe5b2');line(c,x,y+1,x+4,y-4,3,'#ffe5b2');
    }
    const fleece=gradient(c,0,7,0,47,['#fffdf0','#fff6de','#ffd4ba']);
    c.beginPath();c.moveTo(-87,23);c.quadraticCurveTo(-86,11,-66,11);
    c.quadraticCurveTo(-54,1,-34,6);c.quadraticCurveTo(-21,-2,-3,4);
    c.quadraticCurveTo(14,0,27,7);c.quadraticCurveTo(49,4,58,15);
    c.bezierCurveTo(78,18,70,53,48,45);c.quadraticCurveTo(34,49,17,41);
    c.quadraticCurveTo(0,45,-15,39);c.quadraticCurveTo(-31,45,-49,42);
    c.quadraticCurveTo(-65,51,-74,46);c.quadraticCurveTo(-95,45,-87,23);
    paint(c,fleece,stroke,5);line(c,-75,26,-65,21,6,'#fff');line(c,-27,14,-11,14,5,'#fff');
    at(c,px,py,1,.2*flutter,()=>{
      c.beginPath();c.moveTo(0,-16);c.bezierCurveTo(9,-22,17,-11,16,-6);
      c.quadraticCurveTo(23,6,14,10);c.quadraticCurveTo(8,24,-3,17);
      c.quadraticCurveTo(-17,20,-17,7);c.quadraticCurveTo(-23,-4,-14,-11);
      c.quadraticCurveTo(-9,-19,0,-16);paint(c,'#fff8e5',stroke,4);
      disc(c,-4,-7,5,'#fff');
    });
    at(c,30,22,.205,-.27,()=>berrySprig(c,0,0,0));
  }
  function crown(c,t,moving){
    const gold=gradient(c,0,-47,0,44,['#fff5a2','#ffce38','#f98a12','#fff27d']);
    shape(c,[-79,-23,-39,3,0,-43,39,3,79,-23,64,39,-64,39],gold,'#7b391b',6);
    for(const [x,y] of [[-79,-23],[0,-43],[79,-23]]){
      disc(c,x,y,12,'#7b391b');disc(c,x,y,7.5,'#ffdc45');disc(c,x-2,y-3,3,'#fff5cc');
    }
    c.beginPath();c.roundRect(-72,26,144,22,9);paint(c,'#ffdd62','#773720',5);
    line(c,-59,35,54,35,4,'#fff7b9');
    shape(c,[0,-16,18,3,0,23,-18,3],'#ff3873','#982a45',4);
    line(c,-4,3,1,-4,4,'#ffcec0');
    for(const sign of [-1,1]){
      disc(c,45*sign,10,9,'#8e4e2b');disc(c,45*sign,10,6,'#35d4c3');
      gleam(c,sign*64,-15,7+(moving?pulse(t*2+sign*.25)*10:5),'#fff');
    }
  }
  function bow(c,t,moving){
    for(const k of [1,-1]){
      c.save();c.scale(k,1);c.rotate(moving?.075*Math.sin(tau*t*2):0);
      shape(c,[4,2,35,-6,64,44,42,40,30,54],'#e23764','#882044',4);
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(18,-30,62,-60,75,-38);
      c.bezierCurveTo(90,-12,90,32,66,32);c.quadraticCurveTo(30,33,0,8);c.closePath();
      paint(c,gradient(c,0,-41,0,35,['#ff96aa','#ff4479','#d3235c']),'#802248',5);
      c.beginPath();c.moveTo(15,1);c.quadraticCurveTo(50,-15,58,-6);
      c.quadraticCurveTo(32,-6,37,13);c.lineTo(15,8);paint(c,'#bb1449');
      line(c,46,-24,56,-29,6,'#ffdce6');disc(c,66,3,5,'#ffc4dc');
      c.restore();
    }
    c.beginPath();c.roundRect(-19,-17,38,38,13);
    paint(c,'#ff80ad','#83214a',5);gleam(c,-3,-5,11,'#fff9e1');
  }
  function pinBox(p){
    const width=p.size*8;
    return {width,height:width*.58};
  }
  function placePin(p){
    // Keep the pivot reachable, but let the square canvas clip the artwork.
    // Rotating, resizing or enabling motion must never push it away from an edge.
    const angle=p.angle===360?360:((p.angle%360)+360)%360;
    return {...p,size:clamp(p.size,18,80),angle,x:clamp(p.x,0,800),y:clamp(p.y,0,800),
      flipX:!!p.flipX,flipY:!!p.flipY};
  }
  function flipPin(p,axis){
    // Mirror the current pose along the screen axes, even after a quarter turn.
    const angle=p.angle===0 || p.angle===360?p.angle:360-p.angle;
    return {...p,angle,[axis]:!p[axis]};
  }
  function drawPin(c,p,t){
    const ink=pin[p.id]?.[3];
    if(!ink)return;
    const swing=p.moving?Math.sin(tau*t*2):0;
    const sx=p.flipX?-1:1,sy=p.flipY?-1:1;
    const angle=p.angle%360+3.5*swing*sx*sy;
    at(c,p.x,p.y-swing*p.size*.34*sy,p.size*.04,angle*tau/360,()=>{
      c.scale(sx,sy);
      ink(c,t,p.moving);
    });
  }
  const drawFrame=(c,id,t)=>border[id]?.[4]?.(c,t);
  const drawEffect=(c,state,t)=>{
    const key=state.fx==='snow'?(state.snowStyle==='bold'?'bold':'visible'):state.fx;
    fx[key]?.[3]?.(c,t,state);
  };
  function effectIcon(c,key){
    c.save();c.scale(c.canvas.width/112,c.canvas.width/112);
    if(key==='none'){
      c.beginPath();c.arc(56,56,40,0,tau);paint(c,null,'#8396ae',7);line(c,28,84,84,28,7,'#8396ae');
    }else if(key==='visible')crystal(c,56,56,43,0);
    else if(key==='bold'){crystal(c,38,61,37,.5);crystal(c,82,28,23,.15);crystal(c,84,86,18,.1);}
    else if(key==='hearts')heart(c,55,59,41,-.18,'#ff527e');
    else if(key==='petals')flower(c,56,55,51,.14);
    else if(key==='bubbles'){
      for(const [x,y,r] of [[39,65,34],[80,26,19],[86,78,14]]){
        disc(c,x,y,r,'#a6e6ff');paint(c,null,'#4e97cc',5);disc(c,x-.28*r,y-.33*r,.24*r,'#ffffff');
      }
    }else if(key==='confetti'){
      shape(c,[11,99,30,38,74,76],'#ffc646','#e68925',5);line(c,28,60,46,83,10,'#f25464');
      gleam(c,77,28,25,'#ad60df');line(c,80,52,98,47,11,'#f8437d');line(c,46,29,39,13,9,'#14c5cf');
    }else if(key==='fireworks')at(c,56,57,1,.18,()=>{
      for(let i=0;i<10;i++){
        c.rotate(tau/10);const color=['#f76c32','#f5a50b','#be55c4','#ef4067'][i%4];
        line(c,0,-14,0,-34,9,color);disc(c,0,-47,5,color);
      }
    });
    c.restore();
  }
  return {frames,effects,pins,effectIcon,drawFrame,drawEffect,drawPin,pinBox,placePin,flipPin,trim:id=>border[id]?.[3]||0};
}
