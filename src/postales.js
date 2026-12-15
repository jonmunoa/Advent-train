import {rng} from './sim.js';

// Solo se dibuja la postal seleccionada. No se guardan imágenes en localStorage.
export function dibujaPostal(canvas,{d,name},tiempo,estrellas,trazado){
  const g=canvas.getContext('2d'), r=rng(731*d);
  const [sky,horizon,forest]=[
    ['#102044','#f79573','#183053'],['#103052','#63cec4','#123d45'],
    ['#261f50','#da86a3','#262449'],['#123854','#ffc277','#154450']
  ][(d-1)%4];
  const paper='#fff2d6', gold='#ffcf70', ink='#14223b';
  const rect=(c,...a)=>{g.fillStyle=c;g.fillRect(...a)};
  const disc=(c,x,y,n)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,n,0,Math.PI*2);g.fill()};
  const path=(c,p)=>{g.fillStyle=c;g.fill(new Path2D(p))};
  const label=(c,x,y,font,t,w)=>{g.fillStyle=c;g.font=font;g.fillText(t,x,y,w)};
  const grad=g.createLinearGradient(0,0,0,375);
  grad.addColorStop(0,sky);grad.addColorStop(1,horizon);
  rect(paper,0,0,1080,720);
  g.save();
  g.beginPath();g.rect(20,20,1040,480);g.clip();
  rect(grad,20,20,1040,480);
  const moon=380+r()*335;
  disc(paper,moon,142,58);
  for(let i=0;i<130;i++)disc('#fff9',r()*1080,r()*315,1+r()*2);
  for(let i=0;i<9;i++){
    const x=i*141-40,y=175+r()*109;
    path(i%2?sky:forest,`M${x-222} 410 L${x} ${y} l220 ${410-y}Z`);
    path('#f7ece4',`M${x} ${y}l-62 62 47 -28 13 14 8 -20 55 31Z`);
  }
  rect(forest,0,350,1080,155);
  for(let i=0;i<64;i++){
    const x=r()*1080,y=265+r()*91;
    path(forest,`M${x} ${y}l-35 104h70Z`);
  }
  rect('#c8deed',0,436,1080,65);
  rect(ink,0,427,1080,12);
  g.save();g.translate(475+r()*240,420);
  for(let j=1;j<=4;j++){
    const x=-j*154;
    rect(j%2?'#a21d32':'#157065',x,-69,146,69);
    rect(paper,x-3,-75,152,8);
    for(let i=0;i<4;i++)rect(gold,x+9+34*i,-56,25,32);
    for(const k of [20,122])disc(ink,x+k,0,11);
  }
  for(let i=0;i<9;i++)disc('#fff5',153-36*i,-131-i*12,15+i*3);
  rect(ink,140,-112,25,64);rect(ink,132,-121,41,12);
  rect('#d93831',0,-64,192,60);rect('#ac172a',0,-105,84,86);
  rect(paper,-6,-110,96,10);rect(gold,14,-90,47,38);
  rect(gold,0,-29,192,6);disc(paper,192,-48,9);
  for(const x of [25,81,137,176]){disc(ink,x,-9,19);disc(gold,x,-9,7)}
  g.restore();
  for(const x of [15,93,971,1063]){
    const h=140+r()*160;
    for(let i=0;i<3;i++){
      const w=48+i*19;
      path(ink,`M${x} ${455-h+i*h*.25}l-${w} ${h*.57}h${2*w}Z`);
    }
  }
  label(paper,55,83,'bold 32px sans-serif','ADVIENTO EXPRESS',360);
  disc(paper,942,139,92);disc(ink,942,139,85);
  g.translate(882,75);g.strokeStyle=gold;g.lineWidth=4;g.lineJoin='round';
  g.stroke(new Path2D(trazado));
  g.textAlign='center';label(paper,60,117,'bold 21px monospace','DÍA '+d,96);
  g.restore();
  label(ink,48,589,'bold 61px Georgia, serif',name,970);
  label('#a21d32',50,663,'bold 37px monospace','RÉCORD  '+tiempo,610);
  g.textAlign='right';label('#a21d32',1020,666,'54px sans-serif',estrellas,300);
  g.textAlign='left';
}
