"use strict";

// The canvas paints fibers. The SVG above it owns hit targets, labels and focus.
function spatialResearchScene(frame, width, height, nodes, edges) {
  const layer=document.createElement("canvas");
  layer.className="kg-fibers";layer.setAttribute("aria-hidden","true");frame.before(layer);
  const ctx=layer.getContext("2d");
  const tones=["#ffbd71","#a69cff","#78dbc3","#81baff","#ee94bb","#ff9467","#e4d28e"];
  const span=Math.min(width,height);
  const camera=span*2.15;
  const initial={yaw:-.21,pitch:.16};
  let yaw=initial.yaw,pitch=initial.pitch,cy,sy,cp,sp;
  function orient(y,p){
    yaw=y;pitch=Math.min(1.15,Math.max(-1.15,p));cy=Math.cos(yaw);sy=Math.sin(yaw);cp=Math.cos(pitch);sp=Math.sin(pitch);
  }
  orient(yaw,pitch);
  function project(x,y,z){
    const X=x-width/2,Y=y-height/2;
    const u=cy*X+sy*z,v=-sy*X+cy*z;
    const depth=sp*Y+cp*v,scale=camera/Math.max(camera*.45,camera-depth);
    return {x:width/2+u*scale,y:height/2+(cp*Y-sp*v)*scale,depth,scale};
  }
  function move(n,x,y){
    // Drag parallel to the screen at the picked node's original view depth.
    const q=n.screen,u=(x-width/2)/q.scale,v=(y-height/2)/q.scale;
    const Y=cp*v+sp*q.depth,Z=-sp*v+cp*q.depth;
    n.x=width/2+cy*u-sy*Z;n.y=height/2+Y;n.z=sy*u+cy*Z;
  }
  const depthBands=[.17,-.23,.09,-.18,.25,-.04,-.22];
  const wide=width>height;
  const hubs=nodes.filter(n=>n.kind==="family").map(n=>[n.x,n.y]);
  const offsets=wide?[[-.255,-.12],[-.025,-.245],[.24,-.155],[-.24,.135],[-.005,.035],[.245,.13],[.03,.245]]:
    [[-.20,-.255],[.16,-.25],[-.21,-.025],[.20,-.035],[-.18,.17],[.19,.19],[0,.32]];
  nodes.forEach((n,i)=>{
    const [ox,oy]=hubs[n.fi], [dx,dy]=offsets[n.fi];
    n.x=width*(.5+dx)+(n.x-ox)*.92;
    n.y=height*(.5+dy)+(n.y-oy)*.92;
    n.z=span*(depthBands[n.fi]+.09*Math.sin(i*2.399)+.052*Math.cos(i*.91));
    n.initialZ=n.z;
  });
  function update(){
    for(const n of nodes)n.screen=project(n.x,n.y,n.z);
  }
  function color(n){return tones[n.fi%tones.length];}
  function between(a,b,t){return a+(b-a)*t;}
  // A folded reference surface gives stereo-like depth cues during rotation.
  // Only the independently drawn edge bundles below describe library relations.
  const shell=[];
  for(let band=0;band<103;band++){
    const lat=-1.49+2.98*band/102, ring=[];
    for(let j=0;j<=132;j++){
      const lon=2*Math.PI*j/132;
      const phi=lat+.12*Math.cos(lat)*Math.sin(3*lon+2.8*lat)+.065*Math.sin(5*lon-5*lat)*Math.cos(lat);
      const c=Math.cos(phi),x=c*Math.cos(lon),z=c*Math.sin(lon),y=Math.sin(phi);
      const fold=Math.cos(20*phi+2*Math.sin(lon*3+phi)+1.7*Math.sin(lon*5-phi*2));
      const groove=.10*Math.exp(-Math.pow(z/.10,2))*Math.max(0,-y);
      const r=.95+.032*fold+.021*Math.sin(6*lon+3*phi)-groove;
      ring.push([width*(.5+.418*x*r),height*(.51+.385*(y*r+.095*x-.11*x*x)),span*.37*z*r,fold]);
    }
    shell.push(ring);
  }
  let surfaceYaw,surfacePitch,surfacePaths,shellVisible=true;
  function projectShell(){
    surfaceYaw=yaw;surfacePitch=pitch;
    surfacePaths=Array.from({length:20},()=>({lines:new Path2D(),dots:new Path2D()}));
    for(let row=0;row<shell.length;row++){
      const ring=shell[row];let last=null;
      for(let j=0;j<ring.length;j++){
        const [wx,wy,wz,fold]=ring[j],q=project(wx,wy,wz);
        const face=Math.max(.12,Math.min(1,.45+q.depth/span*1.45));
        if(last){
          const tier=Math.min(3,Math.floor((fold+1)*1.99));
          const bucket=surfacePaths[Math.min(4,Math.floor(face*5))*4+tier];
          bucket.lines.moveTo(last.x,last.y);bucket.lines.lineTo(q.x,q.y);
          if((row*17+j*23)%13<3){
            const s=(.45+.15*tier)*q.scale;bucket.dots.rect(q.x,q.y,s,s);
          }
        }
        last=q;
      }
    }
  }
  function paintShell(focus,isolated){
    if(isolated||!shellVisible)return;
    if(yaw!==surfaceYaw||pitch!==surfacePitch)projectShell();
    const inks=["#764324","#af6834","#db9147","#ffc37b"];
    surfacePaths.forEach(({lines,dots},i)=>{
      const tier=i%4,face=(Math.floor(i/4)+.5)/5;
      ctx.strokeStyle=inks[tier];ctx.globalAlpha=(focus?.22:.83)*face*(.32+.16*tier);
      ctx.lineWidth=.28+.14*tier;ctx.stroke(lines);
      ctx.globalAlpha=(focus?.18:.72)*face;ctx.fillStyle=tier>1?"#ffdf9c":"#ec9155";ctx.fill(dots);
    });
  }
  const strands=edges.map((e,i)=>{
    const count=e.info?7:11;
    return Array.from({length:count},(_,j)=>{
      const a=(j+.5)*2.399+i*1.27;
      return [Math.sin(a),Math.cos(a*1.13),Math.sin(a*.87),Math.cos(a*1.03),j/count];
    });
  });
  function render(zoom,cx,centerY,focus,isolated,active,pulse){
    if(!ctx)return;
    const w=frame.clientWidth,h=frame.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const pw=Math.round(w*dpr),ph=Math.round(h*dpr);
    if(layer.width!==pw||layer.height!==ph){layer.width=pw;layer.height=ph;}
    const unit=Math.min(pw/width,ph/height)*zoom;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pw,ph);
    ctx.setTransform(unit,0,0,unit,pw/2-cx*unit,ph/2-centerY*unit);
    ctx.globalCompositeOperation="lighter";
    paintShell(focus,isolated);ctx.globalAlpha=1;
    // Diffuse light marks the actual locations of the family hubs.
    for(const n of nodes){
      if(n.kind!=="family"||isolated)continue;
      const q=n.screen,r=span*.19*q.scale,c=color(n);
      const glow=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r);
      glow.addColorStop(0,c+"22");glow.addColorStop(.44,c+"0e");glow.addColorStop(1,c+"00");
      ctx.fillStyle=glow;ctx.fillRect(q.x-r,q.y-r,r*2,r*2);
    }
    for(const [i,e] of edges.entries()){
      const lit=focus&&(focus===e.a||focus===e.b);
      if(isolated&&active!==e.a&&active!==e.b)continue;
      const a=e.a.screen,b=e.b.screen;
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
      const bend=(.12+.13*Math.sin(i*3.1))*len*(i%2?1:-1);
      const spread=Math.min(23,3+len*.093);
      const first=project(between(e.a.x,e.b.x,.33),between(e.a.y,e.b.y,.33),between(e.a.z,e.b.z,.33)+span*.08*Math.sin(i*1.52));
      const last=project(between(e.a.x,e.b.x,.72),between(e.a.y,e.b.y,.72),between(e.a.z,e.b.z,.72)+span*.07*Math.cos(i*.71));
      ctx.strokeStyle=color(e.a);ctx.fillStyle=color(e.a);
      const intensity=(focus&&!lit?.24:1)*Math.min(1.2,(a.scale+b.scale)/2);
      for(const [u,v,s,t,k] of strands[i]){
        const x1=first.x+nx*(bend+spread*u)+dx*.05*v,y1=first.y+ny*(bend+spread*u)+dy*.05*v;
        const x2=last.x+nx*(bend*.44+spread*s)+dx*.06*t,y2=last.y+ny*(bend*.44+spread*s)+dy*.06*t;
        if(k===0)e.midpoint={x:(a.x+3*x1+3*x2+b.x)/8,y:(a.y+3*y1+3*y2+b.y)/8};
        ctx.globalAlpha=intensity*(k===0?(lit?.96:.57):.14+.12*k);
        ctx.lineWidth=k===0?(lit?1.6:1):.48;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.bezierCurveTo(x1,y1,x2,y2,b.x,b.y);ctx.stroke();
        if(k===0 && pulse>=0 && (e.a===active||e.b===active)){
          const f=e.a===active?pulse:1-pulse,g=1-f;
          const x=g**3*a.x+3*g*g*f*x1+3*g*f*f*x2+f**3*b.x;
          const y=g**3*a.y+3*g*g*f*y1+3*g*f*f*y2+f**3*b.y;
          ctx.save();ctx.globalAlpha=.96;ctx.fillStyle="#fff1d1";ctx.shadowColor=color(active);ctx.shadowBlur=8;
          ctx.beginPath();ctx.arc(x,y,2.2,0,Math.PI*2);ctx.fill();ctx.restore();
        }
        // Faint samples follow each curated relation, giving the bundle depth.
        ctx.globalAlpha=intensity*.47;
        for(let j=1;j<=5;j++){
          const f=(j+k*.65)/6,g=1-f;
          const x=g*g*g*a.x+3*g*g*f*x1+3*g*f*f*x2+f*f*f*b.x;
          const y=g*g*g*a.y+3*g*g*f*y1+3*g*f*f*y2+f*f*f*b.y;
          const size=(j%3===0?.8:.48)*(a.scale+b.scale)/2;
          ctx.fillRect(x+nx*v*1.9,y+ny*v*1.9,size,size);
        }
      }
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
  }
  return {project,move,update,render,color,orient,initial,get shellVisible(){return shellVisible;},set shellVisible(value){shellVisible=value;},get yaw(){return yaw;},get pitch(){return pitch;}};
}

