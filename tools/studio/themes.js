// Vector art for the square workshop. The only inputs are the local canvas
// and a normalized phase. Frames and foreground effects are independent.
function createStudioThemes({tau,at,paint,line,oval,gradient,gleam,disc,squareRim,edges,pulse,phase,clamp}){
  const paths=new Map();
  function ink(c,d,fill,edge,width){
    // All paths below are fixed artwork. Do not cache interpolated positions.
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const path=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(path);}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.lineJoin=c.lineCap='round';c.stroke(path);}
  }
  function mirror(c,draw){
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);draw(sign);c.restore();
    }
  }
  function box(c,x,y,w,h,r,color,edge,width){
    c.beginPath();c.roundRect(x,y,w,h,r);paint(c,color,edge,width);
  }

  // Sea. The small wave mark and lettering sit inside the lower frame.
  function seaMark(c,x,y,r){
    at(c,x,y,r/50,0,()=>{
      disc(c,0,0,50,'#02017c');c.clip();
      ink(c,'M-52-52H52V33C13 43 -8 14 -52 22Z','#4788f8');
      ink(c,'M-52-52H52V-2C22-6 5 21 -52 7Z','#00dff9');
      ink(c,'M-52-52H52V-14C-7-4 -12-29 -52-24Z','#00ae5e');
      ink(c,'M-52-52H52V-24C15-26 9-17-3-16C-24-19-32-26-52-24Z','#ff7600');
      ink(c,'M-52-52H52V-42C17-49-3-21-52-35Z','#ed272a');
    });
  }
  function seaWordmark(c){
    seaMark(c,-79,0,37);
    const navy='#060979';
    ink(c,'M-27 14Q-10 26 -3 15Q2 6 -15 1Q-32-4 -24-14Q-17-22-3-14',null,navy,11);
    ink(c,'M47 14C32 25 10 19 12-2C14-25 50-25 49 0H14',null,navy,11);
    oval(c,84,0,18,19.5,0,null,navy,11);
    line(c,103,-18,103,19,11,navy);
  }
  function seaFrame(c,t){
    const swell=Math.sin(t*tau),sky=gradient(c,0,0,640,820,['#123bb2','#007ffa','#00c3f9','#224ada']);
    squareRim(c,20,46,sky);squareRim(c,41,8,'#d3fdff');squareRim(c,6,6,'#91eaff');
    // Two bright currents pass one another along the upper and side edges.
    edges(c,k=>{
      if(k===2)return;
      for(let j=0;j<2;j++){
        const f=phase(t+j/2+k*.29),x=80+640*f;
        at(c,x,22,Math.sin(f*Math.PI),0,()=>{
          line(c,-69,0,31,0,11,'#7aefff');
          line(c,49,0,61,0,11,'#fff');
        });
      }
    });
    for(const s of [-1,1]){
      const x=400+s*344;
      gleam(c,x,56,38+13*pulse(2*t+s/4),'#1476d9');
      gleam(c,x,56,31+13*pulse(2*t+s/4),'#fff');
      gleam(c,x-s*53,36,9+8*pulse(t*2),'#abfbff');
    }
    c.beginPath();c.moveTo(-5,815);
    for(let i=-2;i<4;i++){
      const x=(i+t)*400,y=720;
      c.lineTo(x,y);c.bezierCurveTo(x+107,y-80,x+293,y+80,x+400,y);
    }
    c.lineTo(820,820);c.closePath();paint(c,'#0b7dee','#ddffff',13);
    at(c,400,800,1,0,()=>mirror(c,sign=>{
      const f=t+sign*.17,dy=12*Math.sin(tau*f);
      at(c,398+7*Math.sin(tau*f),dy,1,0,()=>{
        ink(c,'M33 45L-455 45V-24C-366-87-225-19-173-90C-121-164-218-183-240-143C-235-221-105-245-50-149Q-22-114 33-115Z',
          gradient(c,0,-202,0,3,['#72f1ff','#08b4fc','#1456ce']),'#e3fdff',12);
        ink(c,'M20 26H-396V-32C-258-30-123-26-98-104C-80-156-144-200-208-163C-158-224-53-161-52-108Q-43-51 16-83Z','#2682f2');
        ink(c,'M19 8H-346C-217-33-97-19-31-94Q-52-53 19-68Z','#0f43ad');
        ink(c,'M-213-171C-128-233-75-177-62-155Q-111-209-170-166Q-195-163-213-171Z','#f9ffff');
        ink(c,'M-312-56Q-258-79-190-54M-139-75Q-107-95-114-127',null,'#8cffff',8);
      });
      for(const [j,x,y,r] of [[0,132,-149,8],[1,175,-133,11],[2,246,-157,9],[3,92,-122,7]]){
        const q=2*f+j*.18;
        oval(c,x+9*Math.sin(tau*q),y-26*pulse(q),r*.8,r,sign*.45,'#d1ffff','#3588e3',3);
      }
    }));
    at(c,400,723+3*swell,1.22,0,()=>{
      box(c,-137,-52,274,105,52,'#fff','#133eab',6);
      seaWordmark(c);
    });
  }
  function reefFish(c,coral,t){
    const edge=coral?'#9f3e1e':'#123b8d',body=coral?'#ff9022':'#16c5ef';
    at(c,-18,0,1,.2*Math.sin(4*tau*t),()=>ink(c,'M5 0L-24-19Q-19-1-24 17Z',body,edge,5));
    ink(c,'M-23 0Q2-40 37 0Q4 41-23 0Z',body,edge,5);
    ink(c,'M2-15Q-7 0 2 15',null,'#fff8d0',8);disc(c,19,-2,4.3,edge);
  }
  function shoal(c,t){
    for(let i=0;i<6;i++){
      const sign=i%2?1:-1,p=phase(t+i*.167);
      const x=400+sign*(277+39*Math.sin(tau*(p*2+i/3))),y=810-820*p;
      at(c,x,y,i%3?.84:1.14,-1.12+.38*Math.sin(tau*p*2),()=>{
        c.globalAlpha=clamp(8*Math.min(p,1-p),0,1);
        reefFish(c,i%3===0,p);
        disc(c,54,-17,6,'#a7eeff');paint(c,null,'#138fe6',3);
        disc(c,69,-5,4,'#f7ffff');
      });
    }
  }

  // New Year. A vermilion paper-cut border, swaying gold cloud scrolls
  // and the lion's blinking eyes all share the same loop clock.
  function scroll(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      ink(c,'M-86 18C-108 15-98-28-63-18C-62-50-18-55-3-29C26-62 75-27 63-7Q91-12 101 20Z',
        '#ffb035','#861732',7);
      ink(c,'M-83 11C-99-4-68-22-61-7Q-53-39-23-31Q5-23-12-8C-26 4-49-11-31-17M-7 8Q15-40 45-22C61-8 37 12 32-3Q29-9 39-11M40 9Q75-10 87 12',
        null,'#fff4ad',7);
    });
  }
  function festival(c,t){
    const cherry='#ae1230',shine=gradient(c,0,0,742,800,['#ffcc50','#fff7b0','#e5891f','#fff0a2','#ffbd43']);
    squareRim(c,22,49,cherry);squareRim(c,21,29,'#f52e29');
    squareRim(c,8,5,shine);squareRim(c,42,9,shine);
    edges(c,k=>{
      for(let i=0;i<10;i++){
        const x=103+i*66,lit=pulse(2*t-(i+10*k)/10)**4;
        at(c,x,23,1,0,()=>{
          ink(c,'M-22 0L0-12L22 0L0 12Z',lit>.5?'#fff7b2':'#ff9226','#ffdf74',3);
          if(lit>.2)gleam(c,0,0,26*lit,'#fffce6');
        });
      }
    });
    for(const s of [-1,1]){
      const swing=.07*Math.sin(2*tau*t+s);
      scroll(c,400+s*311,47,.96,s*.07+swing);
      // Lion faces are inlaid into the bottom corners below the crop.
      at(c,400+s*286,714+3*Math.sin(2*tau*t+s),1.02,s*.06,()=>lion(c,t));
      scroll(c,400+s*321,774,.93,-s*.045+swing);
      scroll(c,400+s*366,737,.48,-s*.1+swing);
      for(const k of [0,1]){
        const x=400+s*(k?289:347),y=k?55:65;
        at(c,x,y,k?.64:1,swing*2,()=>{
          line(c,0,3,0,70,6,cherry);
          for(const dx of [-11,0,11])line(c,dx*.35,58,dx,110-Math.abs(dx),8,'#c91333');
          disc(c,0,42,18,'#a1162a');disc(c,0,42,13,'#ffe168');disc(c,0,42,6,cherry);
          line(c,-7,64,7,64,5,'#ffdb5b');
        });
      }
    }
    // Hand-lettered numerals keep the same widths in both locales.
    at(c,400,731,1,0,()=>{
      ink(c,'M-212 73Q-211 0-148-12Q-131-60-54-47Q0-88 54-47Q131-60 148-12Q211 0 212 73Z','#ac142e','#7d1023',15);
      ink(c,'M-212 73Q-211 0-148-12Q-131-60-54-47Q0-88 54-47Q131-60 148-12Q211 0 212 73Z','#e82722',shine,8);
      const two='M-21-12C-22-35 21-36 21-13Q21-1 4 8Q-17 18-21 31H22';
      const digits=[two,'M0-29C-31-29-31 31 0 31S31-29 0-29Z',two,'M-21-28H23Q-6-2-11 31'];
      digits.forEach((d,i)=>at(c,-97.5+i*65,5,1,0,()=>{
        ink(c,d,null,'#982024',22);ink(c,d,null,gradient(c,0,-28,0,34,['#fffcdc','#ffe678','#ffb72d']),15);
      }));
      for(const s of [-1,1])gleam(c,s*161,19,17+8*pulse(2*t+s/4),'#fff4a6');
    });
  }
  function lion(c,t){
    const red='#ef2526',dark='#6f172c',gold='#ffca37',cream='#fff8d7',coal='#2e1934';
    const blink=1-.9*pulse(t-.45)**100;
    ink(c,'M-39-38Q-80-57-73-3Q-79 39-31 45H31Q79 39 73-3Q80-57 39-38Q0-59-39-38Z',red,dark,5);
    mirror(c,s=>{
      at(c,61,-20,.98,.09*Math.sin(2*tau*t+s),()=>{
        ink(c,'M-5-8Q27-35 25-1Q24 18 0 17Z',gold,dark,5);
        oval(c,13,2,6,10,.52,red);
      });
      oval(c,38,5,30,28,-.16,cream,dark,4);
      oval(c,36,2,24,22,0,gold,red,4);
      at(c,34,2,1,0,()=>{
        c.scale(1,blink);
        disc(c,0,0,19,coal);disc(c,-6,-6,7,'#fff');disc(c,8,5,3,'#fffef7');
      });
      ink(c,'M13-22Q36-50 61-30Q73-19 64-12Q59-8 50-19Q36-31 23-15Z',cream,dark,4);
      ink(c,'M45 29Q60 18 68 28Q72 37 57 40L43 42Z',gold,dark,4);
    });
    disc(c,0,-33,20,dark);disc(c,0,-33,16,gold);disc(c,0,-33,11,'#11bca9');
    gleam(c,0,-34,8,'#fff9b0');
    box(c,-40,20,80,35,16,cream,dark,5);
    box(c,-30,27,60,20,9,dark);
    box(c,-20,39,40,6,3,'#ff7368');
    for(const dx of [-17,0,17])box(c,dx-6,26,12,10,3,'#fffdf3');
    mirror(c,()=>{
      ink(c,'M-1 14Q14 5 29 17Q43 24 52 17Q55 39 24 34L0 26Z',cream,dark,4);
    });
    oval(c,0,13,18,12,0,gold,dark,4);
    oval(c,0,11,9,5,0,'#fc5445');
  }
  function ingot(c){
    oval(c,0,-4,26,20,0,'#ffdd4b','#ae5313',5);
    ink(c,'M-47-19Q0 7 47-19L34 16Q29 29 0 29Q-29 29-34 16Z',
      gradient(c,0,-19,0,29,['#fff490','#ffb713','#ffdb4e']),'#a7481d',5);
    ink(c,'M-33-7Q0 10 33-7',null,'#fff7c0',5);
    gleam(c,-10,-14,12,'#ffffea');
  }
  function fortune(c,t){
    for(let i=0;i<10;i++){
      const f=phase(t+i*.3),x=400+(i%2?1:-1)*(265+43*Math.cos(tau*(f+i*.33))),y=-56+925*f;
      at(c,x,y,i%2?.83:1,.32*Math.sin(tau*f*2),()=>{
        if(i%3===0)ingot(c);
        else{
          c.scale(.43+.57*pulse(3*f),1);
          disc(c,0,0,27,'#ffad14');paint(c,null,'#a84018',5);
          disc(c,0,0,20,'#ffc72f');paint(c,null,'#fff093',4);
          box(c,-7,-7,14,14,2,'#c74417','#ffef8a',3);
        }
        gleam(c,24,-25,6+15*pulse(4*f),'#fff5af');
      });
    }
  }

  // Lamb. The scallops overlap to make a single continuous band of fleece.
  function clover(c){
    mirror(c,()=>{
      for(const sign of [-1,1]){
        c.save();c.scale(1,sign);
        ink(c,'M0 0C-4-15 4-44 21-36Q29-33 26-23C41-27 43-7 25-3Q14 1 0 0Z',
          '#59c868','#176851',4);
        line(c,7,-7,19,-17,3,'#ccf68c');c.restore();
      }
    });
    disc(c,0,0,6,'#ffe979');
  }
  function buttercup(c){
    for(let i=0;i<5;i++){
      c.rotate(tau/5);
      oval(c,0,-16,12,16,0,'#ffe37b','#b7652c',3);
    }
    disc(c,0,0,12,'#e78830');disc(c,0,0,8,'#ffc54c');disc(c,-4,-4,3,'#fffedc');
  }
  function fleece(c,t){
    squareRim(c,21,48,'#559686');
    edges(c,k=>{
      for(const layer of [0,1]){
        for(let i=0;i<11;i++){
          const x=40+72*i,y=12+5*Math.sin(tau*(t*2-i/11-k/4));
          disc(c,x,y,layer?46:51,layer?'#fff9dd':'#559686');
        }
      }
      for(let i=0;i<9;i++){
        const x=112+72*i;
        if(i%2===0)inkCurl(c,x,24,.58,.08*Math.sin(tau*2*t+i));
        else{
          oval(c,x+4,22,15,8,-.48,'#81c9a1');
          oval(c,x-12,16,10,6,.68,'#4c9880');
        }
      }
    });
    squareRim(c,6,10,'#378574');
    edges(c,k=>{
      const swish=.12*Math.sin(tau*(2*t+k*.25));
      at(c,67,60,1,swish,()=>{
        oval(c,35,-14,30,14,-.5,'#86cb75','#3f835a',5);
        oval(c,-20,31,29,14,-1.18,'#a8da78','#3f835a',5);
        at(c,2,2,1.43,.17,()=>buttercup(c));
        gleam(c,43,44,13+8*pulse(2*t+k*.25),'#ffb225');
      });
    });
    // Keep the lamb centred in the scalloped hem, clear of the portrait.
    at(c,400,721+3*Math.sin(2*tau*t),1.23,0,()=>{
      mirror(c,()=>{
        oval(c,103,21,24,11,-.64,'#a8da78','#3f835a',4);
        oval(c,116,29,19,9,.2,'#81c9a1','#3f835a',3);
      });
      lamb(c,t);
    });
  }
  function inkCurl(c,x,y,r,angle){
    at(c,x,y,r,angle,()=>{
      ink(c,'M-25 1C-13-37 33-21 21 8C14 28-18 17-8 0Q-4-6 3-1',null,'#d7a671',7);
    });
  }
  function lamb(c,t){
    const brown='#673d39',milk='#fffde9',apricot='#ffdaa8',wink=pulse(t-.57)**140;
    mirror(c,sign=>{
      at(c,50,-7,1,.18*Math.sin(tau*2*t+.4*sign),()=>{
        ink(c,'M-3-3Q39-13 40 15Q31 37 1 20Z',milk,brown,5);
        oval(c,21,11,13,6,.36,'#ff9d98');
      });
      oval(c,46,-17,24,24,.3,'#e9a763',brown,5);
      ink(c,'M31-29Q55-47 61-22C64-4 40-5 47-20',null,'#944f2b',4);
    });
    const puff='M-50-6Q-62-25-41-32Q-32-53-13-46Q5-61 20-44Q40-45 43-30Q63-23 53-4Q69 8 53 23Q53 38 34 39Q25 55 8 50Q-7 60-22 48Q-40 51-47 36Q-66 32-58 12Q-65 4-50-6Z';
    ink(c,puff,milk,brown,5);
    oval(c,0,9,45,34,0,apricot,brown,4);
    mirror(c,sign=>{
      oval(c,31,15,9,5,0,'#ff927c');
      oval(c,20,5,5.4,8*(1-wink*.8),0,'#442233');
      if(wink<.7)disc(c,18,2,1.8,'#fff');
    });
    ink(c,'M-6 12Q0 10 6 12L0 17Z',brown,brown,2);
    ink(c,'M-10 19Q-5 25 0 17Q5 25 10 19',null,brown,3);
    ink(c,'M-41-18Q-48-30-28-33Q-19-50 0-39Q19-52 30-30Q47-32 42-15Q33-4 20-13Q6 0-8-11Q-20-4-26-15Q-35-8-41-18Z',
      milk,brown,4);
    inkCurl(c,-2,-26,.48,.03);
    at(c,39,-24,.35,-.13,()=>buttercup(c));
  }
  function meadow(c,t){
    for(let i=0;i<10;i++){
      const f=phase(t+i*.29),x=400+(i%2?1:-1)*(261+42*Math.sin(tau*(f+i*.17))),y=884-967*f;
      at(c,x,y,.73+.24*pulse(f*2),tau*f+i,()=>{
        if(i%3===0)clover(c);else buttercup(c);
        gleam(c,42,-13,7+10*pulse(4*f),'#fffbd1');
      });
    }
  }

  function icon(c,id){
    if(id==='shoal')at(c,57,58,1.1,-.36,()=>reefFish(c,true,0));
    if(id==='fortune')at(c,56,54,1.03,-.2,()=>ingot(c));
    if(id==='meadow')at(c,56,56,1.21,.17,()=>clover(c));
  }
  return {icon,
    frames:[['sea','心 Sea 工作','Sea-rious Work',40,seaFrame],['festival','新年如意','New Year',42,festival],['fleece','小羊牧场','Lamb',39,fleece]],
    effects:[['shoal','鱼群','Fish',shoal],['fortune','元宝雨','Fortune',fortune],['meadow','幸运草','Clover',meadow]]};
}
