import { esc, icon } from '../core.js';

const games = {
  kiyi: {
    title: 'Kıyı Çizgisi', team: 'Poyraz', target: 10,
    goal: '10 kayayı geride bırak',
    controls: 'Tekneyi sürükle veya sağ ve sol oklarla dümeni çevir. Kayalardan uzak dur.',
    win: 'Koya vardın!', loss: 'Tekne karaya oturdu'
  },
  fener: {
    title: 'Gece Feneri', team: 'Mavi Saat', target: 5,
    goal: '5 tekneye yol göster',
    controls: 'Işığı sürükle veya sağ ve sol oklarla döndür. Her teknenin üzerinde halka dolana kadar bekle.',
    win: 'Tüm tekneler güvende!', loss: 'Tekneler sisi aşamadı'
  },
  ruzgari: {
    title: 'Rüzgârı Yakala', team: 'İmbat', target: 8,
    goal: '8 martı sürüsünü aş',
    controls: 'Uçurtmayı yükseltmek için ekrana ya da boşluk tuşuna basılı tut. Alçalmak için bırak. Martılara dikkat!',
    win: 'Rüzgâr seninle!', loss: 'Uçurtman düştü'
  }
};
const W=900,H=520, PI=Math.PI;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function playGame(slug,{team,edition}={}){
  const data=games[slug];
  if (!Object.hasOwn(games,slug)) return;
  document.querySelector('dialog.ada-play')?.close();
  const modal=document.createElement('dialog');
  modal.className='ada-play';
  modal.setAttribute('aria-labelledby','ap-title');
  modal.setAttribute('aria-describedby','ap-help');
  modal.innerHTML=`
    <div class="ap-head">
      <div><h2 id="ap-title">${data.title}</h2><p>${esc(team||data.team)} · ${esc(edition||'Jam Adası 2026')}</p></div>
      <div class="ap-controls">
        <button type="button" class="ap-pause" aria-label="Duraklat" hidden>${icon('pause',19)}</button>
        <button type="button" class="ap-close" aria-label="Oyunu kapat">${icon('x',22)}</button>
      </div>
    </div>
    <div class="ap-stage">
      <canvas width="900" height="520" tabindex="-1" aria-label="${data.title}" aria-describedby="ap-help"></canvas>
      <div class="ap-intro">
        <img src="assets/${slug}.webp" alt="">
        <h3 role="status">${data.goal}</h3>
        <button type="button" class="btn sun" autofocus>${icon('play',18)} Oyuna başla</button>
      </div>
    </div>
    <div class="ap-help">
      <div class="ap-rule">${icon('gamepad-2',26)}<p id="ap-help">${data.controls}</p></div>
      <div class="ap-score" aria-live="polite"><span></span><div class="ap-lives"></div></div>
    </div>`;
  const get=selector=>modal.querySelector(selector);
  const canvas=get('canvas'), intro=get('.ap-intro'), pause=get('.ap-pause'), start=get('.ap-intro button');
  const listeners=new AbortController();
  const on=(element,event,callback)=>element.addEventListener(event,callback,{signal:listeners.signal});
  let time=0, score=0, lives=3, last=0, frame=0, state='ready', game;
  const input={left:false,right:false,held:false,point:null,pointer:null};
  const release=()=>{input.held=false;input.left=false;input.right=false;input.point=null;input.pointer=null};
  function hud(){
    get('.ap-score span').textContent=score+' / '+data.target;
    const hearts=get('.ap-lives');
    hearts.setAttribute('aria-label',lives+' can');
    hearts.innerHTML=[0,1,2].map(i=>'<span class="'+(i<lives?'filled':'empty')+'">'+icon('heart',18)+'</span>').join('');
    hearts.querySelectorAll('.filled svg').forEach(svg=>svg.setAttribute('fill','currentColor'));
  }
  function point(win){
    if (state!=='running') return;
    if(win) score++; else lives--;
    hud();
    if (lives===0 || score===data.target) stop(lives===0?'lost':'won');
  }
  function loop(timestamp){
    if(state!=='running')return;
    const dt=last?clamp((timestamp-last)/1000,0,.05):0;
    last=timestamp;time+=dt;
    game(dt,time);
    if(state==='running')frame=requestAnimationFrame(loop);
  }
  function resume(){
    if(state==='running')return;
    if(state!=='paused'){
      time=0;score=0;lives=3;
      game=makeScene(canvas,slug,input,point);
      hud();
    }
    release();last=0;state='running';
    intro.hidden=true;pause.hidden=false;
    canvas.focus({preventScroll:true});
    frame=requestAnimationFrame(loop);
  }
  function stop(mode){
    if(state!=='running')return;
    state=mode;release();cancelAnimationFrame(frame);
    get('.ap-intro img').hidden=true;
    get('.ap-intro h3').textContent=mode==='paused'?'Oyun duraklatıldı':mode==='won'?data.win:data.loss;
    start.innerHTML=mode==='paused'?icon('play',18)+' Devam et':icon('rotate-ccw',18)+' Yeniden oyna';
    intro.hidden=false;pause.hidden=true;
    start.focus({preventScroll:true});
  }
  on(start,'click',resume);
  on(get('.ap-close'),'click',()=>modal.close());
  on(modal,'click',event=>{
    if(event.target!==modal)return;
    const bounds=modal.getBoundingClientRect();
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)modal.close();
  });
  on(pause,'click',()=>stop('paused'));
  on(window,'blur',()=>stop('paused'));
  on(document,'visibilitychange',()=>{if(document.hidden)stop('paused')});
  on(window,'hashchange',()=>modal.close());
  on(window,'pagehide',()=>modal.close());
  on(modal,'close',()=>{
    state='closed';cancelAnimationFrame(frame);listeners.abort();modal.remove();
  });
  function aim(event){
    if(state!=='running'||event.pointerId!==input.pointer)return;
    const rect=canvas.getBoundingClientRect();
    input.point={
      x:clamp((event.clientX-rect.left)/rect.width,0,1)*W,
      y:clamp((event.clientY-rect.top)/rect.height,0,1)*H
    };
  }
  on(canvas,'pointerdown',event=>{
    if(state!=='running'||!event.isPrimary)return;
    canvas.focus({preventScroll:true});
    input.pointer=event.pointerId;input.held=true;
    canvas.setPointerCapture(event.pointerId);aim(event);
  });
  on(canvas,'pointermove',aim);
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    on(canvas,event,e=>{if(input.pointer===e.pointerId){ input.held=false;input.pointer=null; }});
  }
  const bindings={ArrowLeft:'left', ArrowRight:'right', Space:'held',ArrowUp:'held'};
  on(modal,'keydown',e=>{
    if(state!=='running'||e.target.matches('button'))return;
    if(e.code==='KeyP'){stop('paused');return}
    if(bindings[e.code]){
      e.preventDefault();input.point=null;input[bindings[e.code]]=true;
    }
  });
  on(modal,'keyup',e=>{if(bindings[e.code])input[bindings[e.code]]=false});
  hud();document.body.append(modal);modal.showModal();
}

// A single coordinate space keeps collision geometry and pointer input consistent on phones.
function makeScene(canvas,slug,input,point){
  const g=canvas.getContext('2d');
  const {sin,cos,abs}=Math;
  const dark='#153c58', cream='#fff9db', coral='#df5339', gold='#ffd258';
  function path(points,fill,stroke,width=1){
    g.beginPath();
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    if(fill){g.closePath();g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
  }
  function line(points,stroke,width=2){path(points,null,stroke,width)}
  function dot(x,y,rx,ry,col){
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,PI*2);g.fillStyle=col;g.fill();
  }
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function ramp(y1,y2,...colors){
    const gradient=g.createLinearGradient(0,y1,0,y2);
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    return gradient;
  }
  function drift(x,y,angle,size,paint){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size);paint();g.restore();
  }
  let seed=37;
  function rnd(){seed=seed*48271%2147483647;return seed/2147483647}
  const marks=Array.from({length:230},()=>[rnd()*W,rnd()*H,rnd(),rnd()*6]);
  let px=450,py=H/2,velocity=0,bank=0,lastSpawn=-1,serial=0,flash=0;
  let objects=[], particles=[];
  const playerX=195;
  const direction=()=>Number(input.right)-Number(input.left);
  function burst(x,y,win){
    flash=win ? 0 : -.34;
    for(let i=0;i<20;i++)particles.push({x,y,vx:(rnd()-.5)*245,vy:-rnd()*185,t:.3+rnd()*.4,color:win?(i%2?cream:gold):coral});
    point(win);
  }
  function city(y,night){
    const hill=night?'#14264e':'#3e8c94';
    for(let i=0;i<2;i++){
      const p=[0,H];
      for(let x=0;x<=W;x+=10)p.push(x,y+sin(x/70+i*3)*12-cos(x/119+i)*17-29+i*21);
      path([...p,W,H],i?hill:night?'#364369':'#96c3b5');
    }
    marks.slice(0,72).forEach(([x,,v,phase])=>{
      const h=v*33+8,w=13+phase*3;
      const top=y-h-abs(sin(x/184))*22;
      rect(x,top,w,h+24,night?'#172340':'#f0d8a6');
      path([x-3,top,x+w*.42,top-11,x+w+4,top],night?'#301d3e':'#bb6041');
      rect(x+w*.25,top+5,4,7,night?gold:dark);
      if(v>.55)rect(x+w*.64,top+5,4,7,night?cream:dark);
    });
  }
  function paintBay(t){
    rect(0,0,W,H,ramp(0,H,'#077f9e','#06a5af','#55cca9'));
    for(let m=0;m<2;m++){
      g.save();
      if(m){g.translate(W,0);g.scale(-1,1)}
      const edge=[-20,-10];
      for(let y=-10;y<=H+10;y+=10){
        const offset=y-t*79+m*153;
        edge.push(42+17*sin(offset/89)+16*cos(offset/31)+7*sin(offset/6),y);
      }
      edge.push(-20,H+10);
      for(const [shift,col] of [[88,'#38d9bf64'],[57,'#89deb69e'],[25,'#f7fde7c4'],[16,'#e7ba74'],[5,'#a58952'],[0,'#43816a']]){
        g.save();g.translate(shift,0);path(edge,col);g.restore();
      }
      marks.slice(0,26).forEach(([x,y,k])=>{
        const h=(y+t*79+m*211)%640-66;
        const a=x/25,b=k*20+10;
        dot(a,h,b+5,b,'#265859');dot(a+2,h-3,b,b-3,'#4b8560');
        dot(a-2,h-7,b-3,b-8,'#84a254');dot(a-3,h-11,b*.56,b*.35,'#b2bb5a');
      });
      g.restore();
    }
    for(const [x,y,v,z] of marks){
      if(x<98||x>805)continue;
      const b=(y+t*79)%H;
      g.globalAlpha=.14+v*.26+.10*sin(z+t*2);
      line([x,b,x+7,b-2,x+10+v*14,b],cream,1+v*1.6);
    }
    g.globalAlpha=1;
  }
  function rock(x,y,t){
    drift(x,y,0,1,()=>{
      dot(3,6,53,35,'#075e758f');dot(0,0,50+sin(t*5)*2,34,'#dbf7d2');
      path([-43,5,-23,-22,6,-31,32,-23,42,8,26,28,-20,27], '#4d4c53');
      path([-43,5,-23,-22,6,-31,23,-8,-11,9,-17,23], '#b28061');
      path([-26,-18,6,-31,31,-22,19,-7,-11,-3], '#f1c88d');
      path([19,-7,34,-21,42,8,22,23,-9,21], '#815a4b');
      line([-46,5,-38,21,-16,33],cream,4);
      dot(32,24,12,8,'#886755');dot(30,21,8,4,'#dfae74');
    });
  }
  function skiff(x,t,v){
    drift(x,405,clamp(v/1700,-.34,.34),1.06,()=>{
      path([-15,12,-46,110,-15,83,3,109,39,92,12,7], '#deffea85');
      for(let i=0;i<23;i++){
        let a=(i*5+t*104)%87;
        dot((i%2?1:-1)*(16+a*.32+rnd()*4),13+a,4,2,'#fffbe0af');
      }
      dot(5,4,27,47,'#0b677a99');
      path([0,-53,22,-19,22,18,14,41,-14,41,-22,18,-22,-19],coral,cream,3);
      path([0,-41,17,-15,17,18,12,34,-12,34,-17,18,-17,-15], '#9c482e', '#752d25',2);
      for(let k=0;k<4;k++)line([-15,k*14-16,15,k*14-16],'#e7aa6a',4);
      path([0,-50,14,-25,-14,-25],'#fb9061');
      rect(-5,34,10,14,dark);
      dot(0,9,13,11,dark);dot(0,9,13,9,'#267e9b');
      line([-8,8,0,-7,9,7],gold,6);
      dot(-1,2,12,12,'#84392d');dot(-2,0,12,11,gold);
      dot(-2,1,8,7,'#b96533');dot(-3,-1,7,6,'#ffea76');
    });
  }
  function coast(dt,t){
    paintBay(t);
    const dx=input.point?clamp((input.point.x-px)*7,-400,400):direction()*390;
    velocity+=(dx-velocity)*Math.min(1,dt*12);
    px=clamp(px+dt*velocity,115,785);
    if(t-lastSpawn>1.56){
      // Alternating rocks enter on the current course, so hugging one shore always requires steering.
      const reef=[450,680,620,270,735,320,235];
      const x=serial%2 ? px : reef[serial/2%reef.length];
      objects.push({x,y:-40,v:154+serial*5});serial++;lastSpawn=t;
    }
    for(const o of objects){
      o.y+=o.v*dt;rock(o.x,o.y,t);
      if(!o.done&&Math.hypot((o.x-px)/59,(o.y-405)/68)<1){o.done=true;burst(o.x,o.y,false)}
      if(!o.done&&o.y>472){o.done=true;burst(o.x,o.y,true)}
    }
    objects=objects.filter(o=>o.y<H+65);
    skiff(px,t,velocity);
  }
  function night(t){
    const dusk=ramp(0,175,'#101d49','#534478','#f18f69');
    rect(0,0,W,H,dusk);
    const moon=g.createRadialGradient(680,65,11,680,65,63);
    moon.addColorStop(0,'#ffdf9750');moon.addColorStop(1,'#ffdf9700');
    dot(680,65,63,63,moon);
    g.save();
    dot(680,65,32,32,'#fff1b3');g.clip();
    dot(693,55,31,31,dusk);
    g.restore();
    for(const [x,y,k] of marks)if(y<120)dot(x,y,k*1.7,k*1.7,cream);
    city(171,true);
    rect(0,172,W,350,ramp(172,H,'#41527d','#14567a','#092c4a'));
    for(const [x,y,v,z] of marks){
      const b=172+(y%350),a=x+7*sin(t+z);
      line([a,b,a+6+v*18,b],v>.72?'#80b8d789':'#c8e1e224',v*2+1);
      if(v>.5)line([680+(x-450)*.13,b,690+(x-450)*.13,b], '#ffcc8470',v*3);
    }
  }
  function tower(){
    dot(450,523,112,34,'#182739');
    path([413,501,433,390,467,390,487,501],cream,dark,3);
    path([428,415,472,415,475,440,424,440],coral);
    path([421,462,479,462,484,486,416,486],coral);
    path([457,390,466,390,487,501,465,501],'#2334526e');
    rect(444,458,11,16,dark);rect(444,413,11,16,dark);
    rect(420,387,60,9,dark);rect(431,353,38,34,cream);
    rect(435,356,30,27,gold);rect(448,354,4,32,dark);
    path([422,353,450,330,478,353],coral,dark,3);
    const glow=g.createRadialGradient(450,370,5,450,370,48);
    glow.addColorStop(0,'#fffab7fa');glow.addColorStop(1,'#fff4ab00');dot(450,370,48,48,glow);
  }
  function lamp(dt,t){
    night(t);
    if(input.point)bank=Math.atan2(input.point.x-450,Math.max(2,370-input.point.y));
    else bank+=direction()*dt*1.9;
    bank=clamp(bank,-1.48,1.48);
    if(t-lastSpawn>2.75||!serial){
      const track=[225,293,265,207,310,245,284,210];
      objects.push({x:serial%2?925:-25,y:track[serial%8],speed:(serial%2?-1:1)*(123+serial*5),lit:0});
      serial++;lastSpawn=t;
    }
    const glow=g.createLinearGradient(450,370,450+sin(bank)*465,370-cos(bank)*465);
    glow.addColorStop(0,'#fffb98ed');glow.addColorStop(1,'#fff39b3b');
    g.beginPath();g.moveTo(450,370);g.arc(450,370,552,bank-PI/2-.155,bank-PI/2+.155);g.closePath();
    g.fillStyle=glow;g.fill();
    for(const boat of objects){
      boat.x+=boat.speed*dt;
      const a=boat.x,b=boat.y+3*sin(t*3);
      const rel=Math.atan2(a-450,370-b);
      if(!boat.done){
        if(abs(rel-bank)<.24)boat.lit+=dt;
        else boat.lit=Math.max(boat.lit-dt*.18,0);
        if(boat.lit>.5){boat.done=true;burst(a,b,true)}
        else if(a>940||a< -40){boat.done=true;burst(clamp(a,25,875),b,false)}
      }
      drift(a,b,sin(t*3)*.04,1,()=>{
        g.scale(Math.sign(boat.speed),1);
        dot(0,10,44,8,'#e1eeeb60');
        path([-34,-1,37,-1,22,12,-19,12],boat.done?'#68e0c4':'#fc9654',dark,2);
        rect(-20,-21,30,19,cream);rect(-24,-25,38,6,coral);rect(-14,-16,11,9,dark);
        rect(7,-37,3,28,dark);dot(8,-37,5,5,gold);
        if(!boat.done){
          g.beginPath();g.arc(0,-6,43,0,2*PI);g.strokeStyle='#deeffa6b';g.lineWidth=2;g.stroke();
          g.beginPath();g.arc(0,-6,43,-PI/2,-PI/2+boat.lit*PI*4);g.strokeStyle=gold;g.lineWidth=6;g.stroke();
        }
      });
    }
    objects=objects.filter(o=>o.x>=-40&&o.x<=940);tower();
  }
  function cloud(x,y,v){
    drift(x,y,0,v,()=>{
      for(const [dy,color] of [[0,'#fff1bd'],[5,'#ffd3a6'],[14,'#f4ae91']]){
        dot(0,5,76,13,color);dot(-23,-5+dy,31,23,color);
        dot(21,-13+dy,30,30,color);dot(54,dy*.4,23,15,color);
      }
    });
  }
  function flying(dt,t){
    rect(0,0,W,H,ramp(0,H,'#328891','#9acfbb','#ffcb9c','#ff9954'));
    dot(710,386,78,78,'#fff5bb63');dot(710,386,59,59,'#fff2b6');
    for(let i=0;i<12;i++){
      g.globalAlpha=.45+(i%5)*.12;
      cloud(((i*317-t*(14+i%5*4))%1200+1200)%1200-120,(i*113)%372+34,.55+(i%5)*.26);
    }
    g.globalAlpha=1;
    city(489,false);rect(0,489,W,31,'#298991');
    for(let i=0;i<30;i++)line([i*33,501+sin(i)*11,i*33+21,501+sin(i)*11], '#fff8bc99',2);
    velocity=clamp(velocity+(input.held?-460:370)*dt,-215,205);
    py+=velocity*dt;
    if(py<48||py>405){py=clamp(py,48,405);velocity=0}
    if(t-lastSpawn>1.88){
      const heights=[375,94,271,69,394,199,355,109,286,385,155];
      objects.push({x:970,y:heights[serial%heights.length],speed:220+serial*5});lastSpawn=t;serial++;
    }
    for(const f of objects){
      f.x-=f.speed*dt;
      for(let j=0;j<3;j++){
        const x=f.x+abs(j-1)*46,y=f.y+(j-1)*41+sin(t*3+j)*6;
        drift(x,y,0,.95,()=>{
          const flap=sin(t*8+j)*10;
          path([-7,0,-2,-6,7,-24+flap,16,-22+flap,3,-4,21,1,12,6,1,4,9,23-flap,0,15-flap,-5,5,-17,4],cream,dark,2);
          line([-19,2,-13,2],gold,3);
        });
        if(!f.done&&Math.hypot((x-playerX)/38,(y-py)/43)<1){f.done=true;burst(x,y,false)}
      }
      if(!f.done&&f.x<playerX-93){f.done=true;burst(playerX,py,true)}
    }
    objects=objects.filter(f=>f.x>-75);
    line([2,480,playerX-91,py+131,playerX,py+30],'#fff8dccc',2);
    drift(playerX,py,.26+velocity/620,1,()=>{
      const tail=[1,38];
      for(let j=1;j<32;j++){
        const x=-j*4,y=36+sin(t*5-j*.31)*j*.75+j;
        tail.push(x,y);
        if(j%8===0)path([x-5,y-9,x+3,y+6,x+6,y-7,x-6,y+8],j===16?coral:gold);
      }
      line(tail,cream,2);
      path([0,-34,29,-8,0,41,-29,-8],coral,cream,2.8);
      path([0,-33,0,-8,-29,-8],gold);path([0,41,0,-8,28,-8],'#a93337');
      line([0,-31,0,39],cream,2);line([-29,-8,29,-8],cream,2);
    });
  }
  const scene={kiyi:coast,fener:lamp,ruzgari:flying}[slug];
  g.lineJoin='round';g.lineCap='round';
  return (dt,t)=>{
    scene(dt,t);
    if(flash<0)rect(0,0,W,H,'rgba(227,65,33,'+(-flash*.6)+')');
    flash=Math.sign(flash)*Math.max(0,abs(flash)-dt);
    particles=particles.filter(p=>{
      p.t-=dt;p.vy+=dt*380;p.x+=p.vx*dt;p.y+=p.vy*dt;
      dot(p.x,p.y,2+4*Math.max(p.t,0),3,p.color);
      return p.t>0;
    });
  };
}
