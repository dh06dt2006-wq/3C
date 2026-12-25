const palette={cue:'#f8f4e9',one:'#edc32b',two:'#d6423a'};
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function projectTablePoint(point,{width,height,yaw=0.12,pitch=.62,zoom=1}={}){
  const x=(point.x/100-.5)*2; const z=(point.y/100-.5)*2;
  const cos=Math.cos(yaw); const sin=Math.sin(yaw); const rotatedX=x*cos-z*sin; const rotatedZ=x*sin+z*cos;
  const depth=clamp(1-rotatedZ*.22,.55,1.45); const scale=Math.min(width,height)*.42*zoom*depth;
  return {x:width/2+rotatedX*scale,y:height*.52+(pitch*.32-rotatedZ*.12)*scale,depth};
}

export function createPerspectiveRenderer(canvas,{balls={}}={}){
  const context=canvas?.getContext?.('2d'); if(!context)return null;
  const view={yaw:.12,pitch:.62,zoom:1};
  const resize=()=>{const rect=canvas.getBoundingClientRect();const ratio=globalThis.devicePixelRatio||1;canvas.width=Math.max(1,Math.round(rect.width*ratio));canvas.height=Math.max(1,Math.round(rect.height*ratio));context.setTransform(ratio,0,0,ratio,0,0);return {width:rect.width,height:rect.height};};
  const render=(positions=balls,{route=[],contactPoint=null}={})=>{const {width,height}=resize();context.clearRect(0,0,width,height);context.fillStyle='#071b14';context.fillRect(0,0,width,height);const corners=[[7,8],[93,8],[93,92],[7,92]].map(point=>projectTablePoint({x:point[0],y:point[1]}, {...view,width,height}));context.fillStyle='#6b4728';context.beginPath();corners.forEach((point,index)=>index?context.lineTo(point.x,point.y):context.moveTo(point.x,point.y));context.closePath();context.fill();const inner=[[10,11],[90,11],[90,89],[10,89]].map(point=>projectTablePoint({x:point[0],y:point[1]}, {...view,width,height}));context.fillStyle='#12614b';context.beginPath();inner.forEach((point,index)=>index?context.lineTo(point.x,point.y):context.moveTo(point.x,point.y));context.closePath();context.fill();if(route.length>1){const projected=route.map(point=>projectTablePoint(point,{...view,width,height}));context.strokeStyle='#f1d99e';context.lineWidth=2;context.setLineDash([7,5]);context.beginPath();projected.forEach((point,index)=>index?context.lineTo(point.x,point.y):context.moveTo(point.x,point.y));context.stroke();context.setLineDash([]);}if(contactPoint){const contact=projectTablePoint(contactPoint,{...view,width,height});context.strokeStyle='#fff';context.fillStyle='#d5a64d';context.lineWidth=2;context.beginPath();context.arc(contact.x,contact.y,7,0,Math.PI*2);context.fill();context.stroke();}const entries=Object.entries(positions).filter(([,point])=>point).map(([id,point])=>({id,point:projectTablePoint(point,{...view,width,height})})).sort((a,b)=>a.point.depth-b.point.depth);for(const entry of entries){const radius=Math.max(7,Math.min(22,width*.038*entry.point.depth));const gradient=context.createRadialGradient(entry.point.x-radius*.35,entry.point.y-radius*.45,radius*.1,entry.point.x,entry.point.y,radius);gradient.addColorStop(0,'#ffffffcc');gradient.addColorStop(.18,palette[entry.id]||'#ffffff');gradient.addColorStop(1,'#00000099');context.fillStyle='#0008';context.beginPath();context.ellipse(entry.point.x+radius*.35,entry.point.y+radius*.65,radius*1.15,radius*.34,0,0,Math.PI*2);context.fill();context.fillStyle=gradient;context.beginPath();context.arc(entry.point.x,entry.point.y,radius,0,Math.PI*2);context.fill();}return entries;};
  return {view,render,resize};
}
