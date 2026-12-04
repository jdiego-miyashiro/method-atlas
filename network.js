"use strict";

function createPaperGraph(paperList, trails, actions) {
  const {families, labels, methods} = window.ATLAS.knowledge;
  const bridges=window.ATLAS.knowledge.bridges||[];
  const evidenceFor=([id,name])=>methods.find(m=>m.name===name).links.find(e=>e.paper===id);
  let bridgeId=null;
  const byId = new Map(paperList.map(p => [p.id, p]));
  const membership = new Map(paperList.map(p => [p.id, []]));
  for (const m of methods) for (const e of m.links) membership.get(e.paper).push(m);
  const colors = ["#ffbd71", "#a69cff", "#78dbc3", "#81baff", "#ee94bb", "#ff9467", "#e4d28e"];
  const hue = m => colors[families.indexOf(m.family)];
  const short = id => labels[id] || byId.get(id).title;
  const label = (value, cls) => element("span", value, cls);
  const panel = $("#inspector"), canvas = $("#network"), key = $("#kg-key");
  const NS = "http://www.w3.org/2000/svg";
  let mode = "overview", method = methods[0], paper = method.links[0].paper, path = trails[0], svg;
  let family = null, selectedTrailPaper = null, initialized = false;
  let mapSelection = null, overviewSelect = null;
  let compact = canvas.clientWidth > 0 && canvas.clientWidth < 550;
  const distillation = methods.find(m=>m.name==="Teacher–student distillation");
  let startPaper = distillation.links[0].paper, endPaper = distillation.links.at(-1).paper;
  const viewNames = {overview:"Library map",method:"Method map",compare:"Connect papers",trail:"Experiment trails"};
  for (const [view, title] of Object.entries(viewNames)) {
    const b = button(title, () => {mode=view; render();});
    b.dataset.mode = view;
    $("#kg-modes").append(b);
  }

  function symbol(tag, attrs, host, value) {
    const n = document.createElementNS(NS, tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (value !== undefined) n.textContent = value;
    host.appendChild(n);
    return n;
  }
  function words(host, str, x, y, limit, cls, align="middle") {
    const lines = [""];
    for (const w of str.split(" ")) {
      const i = lines.length-1;
      if (lines[i] && lines[i].length+w.length+1 > limit) lines.push(w);
      else lines[i] += (lines[i] ? " " : "")+w;
    }
    const text = symbol("text", {x,y,class:cls,"text-anchor":align}, host);
    lines.forEach((l,i) => symbol("tspan", {x,dy:i ? "1.12em" : "0"},text,l));
  }
  function interactive(name, fn, cls="") {
    const g = symbol("g",{role:"button",tabindex:0,"aria-label":name,class:"kg-hit "+cls},svg);
    symbol("title",{},g,name);
    g.onclick=fn;
    g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fn();}};
    return g;
  }
  function makeSvg(height, name) {
    canvas.replaceChildren();
    svg=symbol("svg",{viewBox:"0 0 "+(compact?380:800)+" "+height,role:"group","aria-label":name},canvas);
  }
  function line(x1,y1,x2,y2, cls="", color="") {
    const d=(x2-x1)*.53;
    return symbol("path",{d:"M"+x1+" "+y1+" C"+(x1+d)+" "+y1+" "+(x2-d)+" "+y2+" "+x2+" "+y2,
      class:"kg-wire "+cls,...(color?{stroke:color}:{})},svg);
  }
  function dot(host,x,y,r,color) {symbol("circle",{cx:x,cy:y,r,fill:color},host);}
  function diamond(host,x,y,r,color) {
    symbol("path",{d:`M ${x} ${y-r} l ${r} ${r} -${r} ${r} -${r} -${r} z`,fill:color},host);
  }
  function core(x,y,title,color,fn) {
    const g=interactive(title,fn);
    for (const r of [46,35,25]) symbol("circle",{cx:x,cy:y,r,class:"kg-orbit",stroke:color},g);
    const points=[[0,-16],[16,-6],[13,13],[-8,15],[-17,-5],[0,0]];
    const pairs=[[0,1],[1,2],[2,3],[3,4],[4,0],[0,5],[1,5],[2,5],[3,5],[4,5]];
    for(const [a,b] of pairs) symbol("line",{x1:x+points[a][0],y1:y+points[a][1],x2:x+points[b][0],y2:y+points[b][1],stroke:color},g);
    points.forEach(([dx,dy],i)=>dot(g,x+dx,y+dy,i===5?4.5:3,color));
    words(g,title,x,y+68,19,"kg-svg-core");
  }
  function node(x,y,width,title,sub,fn,kind,active=false,color="#81d9c5",name=title) {
    const g=interactive(name,fn,active?"kg-active":"");
    const h=56;
    symbol("rect",{x,y:y-h/2,width,height:h,rx:7,class:"kg-node-box"},g);
    if(kind==="paper") dot(g,x+15,y-8,4.5,active?"#faf1d9":"#b7c9d5");
    else diamond(g,x+15,y-8,5,color);
    words(g,title,x+27,y-(sub?10:0),Math.floor((width-32)/7.1),"kg-svg-name","start");
    if(sub) words(g,sub,x+13,y+18,Math.floor((width-17)/5.5),"kg-svg-sub","start");
  }
  function titleLine(context,title,description) {
    $("#kg-context").textContent=context;
    $("#kg-title").textContent=title;
    $("#kg-desc").textContent=description;
  }
  function legend(items) {
    key.replaceChildren(...items.map(([shape,name])=>label(shape+"  "+name)));
  }
  function selectMethod(m, id) {
    mode="method"; method=m; paper=m.links.some(e=>e.paper===id)?id:m.links[0].paper; render();
  }
  function select(id) {
    const ms=membership.get(id)||[];
    if(ms.length) selectMethod(ms.includes(method)?method:ms[0],id);
    else {mode="overview";family=null;paper=id;render();paperDetails(id);}
  }
  function trail(slug,id=null) {
    path=trails.find(t=>t.slug===slug)||trails[0];mode="trail";selectedTrailPaper=id;render();
  }
  function heading(kind,title) {
    panel.replaceChildren(label(kind,"kg-tag"),element("h3",title));
  }
  function section(title,text) {
    const block=element("div",undefined,"kg-note");
    block.append(element("h4",title),element("p",text));panel.append(block);
  }
  function controls(items) {
    if (!items.length) return;
    const wrap=element("div",undefined,"kg-choices");wrap.append(...items);panel.append(wrap);
  }
  function paperDetails(id,e=null) {
    const p=byId.get(id);
    heading("Paper evidence",p.title);
    if(e) section(e.verb[0].toUpperCase()+e.verb.slice(1),e.note);
    else if(p.summary) section("Library note",p.summary);
    const refs=element("div",undefined,"kg-refs");
    refs.append(link("Original paper ↗",p.url),button(p.figure?"Read bulletin & view animation":"Read paper details",()=>actions.open(id)));
    panel.append(refs);
    const other=membership.get(id).filter(m=>m!==method || mode!=="method");
    if(other.length) {
      panel.append(element("h4","Other methods in this paper"));
      controls(other.map(m=>button(m.name+" →",()=>selectMethod(m,id))));
    }
    const routes=trails.filter(t=>t.nodes.some(n=>n[0]===id));
    if(routes.length && mode!=="trail"){
      panel.append(element("h4","Proposed experiments"));
      controls(routes.map(t=>button(t.test+" →",()=>trail(t.slug))));
    }
  }
  function showMethod() {
    titleLine(method.family,method.name,method.definition);
    const es=method.links, neighbors=[];
    for(const e of es) for(const m of membership.get(e.paper)){
      if(m!==method && !neighbors.includes(m))neighbors.push(m);
    }
    if(compact){
      makeSvg(50+es.length*69,method.name+" and the papers that use it");
      words(svg,"METHOD",59,21,25,"kg-col");
      words(svg,"HOW EACH PAPER USES IT",134,21,34,"kg-col","start");
      const y=46+es.length*23;
      es.forEach((e,i)=>line(96,y,135,62+i*69,e.paper===paper?"on":"",hue(method)));
      const hub=interactive(method.name,()=>{heading("Method",method.name);section("How it works",method.definition);});
      for(const r of [32,22])symbol("circle",{cx:63,cy:y,r,class:"kg-orbit",stroke:hue(method)},hub);
      diamond(hub,63,y,10,hue(method));
      es.forEach((e,i)=>node(135,62+69*i,235,short(e.paper),e.verb,()=>selectMethod(method,e.paper),"paper",paper===e.paper));
      legend([["◆","Method"],["●","Select a paper to inspect its evidence"]]);
      paperDetails(paper,es.find(e=>e.paper===paper));return;
    }
    const h=Math.max(310,78+Math.max(es.length,neighbors.length)*72);
    makeSvg(h,"Papers using "+method.name+" and the methods connected through them");
    const ys=(n,i)=>n===1?h/2:65+i*(h-112)/(n-1);
    const center=h/2-12, hasMore=neighbors.length>0, left=hasMore?293:365, width=hasMore?208:295, right=582;
    words(svg,"SELECTED METHOD",103,23,30,"kg-col");
    words(svg,"PAPERS",left,23,30,"kg-col","start");
    if(hasMore)words(svg,"CONNECTED METHODS",right,23,30,"kg-col","start");
    es.forEach((e,i)=>{
      const y=ys(es.length,i), active=e.paper===paper;
      line(147,center,left,y,active?"on":"",hue(method));
      membership.get(e.paper).filter(m=>m!==method).forEach(m=>{
        line(left+width,y,right,ys(neighbors.length,neighbors.indexOf(m)),active?"on secondary":"secondary",hue(m));
      });
    });
    core(100,center,method.name,hue(method),()=>{
      heading("Method",method.name);section("How it works",method.definition);
      panel.append(element("h4","Papers using this operation"));
      controls(es.map(e=>button(short(e.paper),()=>selectMethod(method,e.paper))));
    });
    es.forEach((e,i)=>{
      node(left,ys(es.length,i),width,short(e.paper),e.verb,()=>selectMethod(method,e.paper),"paper",paper===e.paper,hue(method),byId.get(e.paper).title+" · "+e.verb);
    });
    neighbors.forEach((m,i)=>node(right,ys(neighbors.length,i),200,m.name,"",()=>selectMethod(m,membership.get(paper).includes(m)?paper:undefined),"method",false,hue(m)));
    legend([["●","Paper"],["◆","Method"],["━","Selected paper’s connections"]]);
    paperDetails(paper,es.find(e=>e.paper===paper));
  }
  function showOverview() {
    titleLine("Spatial explorer","Library network","Select a dashed cyan connection to explore an idea across clusters. Drag to rotate and scroll to zoom.");
    const width=compact?380:840,height=compact?550:530;
    makeSvg(height,"Interactive library network of papers, methods and research families");
    svg.setAttribute("viewBox",`0 0 ${width} ${height}`);
    svg.classList.add("kg-explorer");
    svg.setAttribute("tabindex","0");
    const frame=svg;
    const nodes=new Map(),edges=[];
    const centers=compact?[[91,75],[270,75],[85,213],[275,218],[92,355],[277,361],[180,475]]:
      [[145,105],[415,95],[688,106],[142,318],[380,286],[660,302],[457,435]];
    const layoutKey="method-atlas.positions.v1."+(compact?"small":"wide");
    let saved={};
    try { saved=JSON.parse(localStorage.getItem(layoutKey)||"{}")||{}; } catch {}
    function remember(){
      try {localStorage.setItem(layoutKey,JSON.stringify(saved));} catch {}
    }
    const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
    function add(id,kind,name,caption,fi,x,y,data){
      const n={id,kind,name,caption,fi,data,x,y,homeX:x,homeY:y,vx:0,vy:0,neighbors:new Map()};
      nodes.set(id,n);return n;
    }
    function join(a,b,info){
      const edge={a,b,info};edges.push(edge);a.neighbors.set(b,edge);b.neighbors.set(a,edge);
    }
    for(const [fi,f] of families.entries()){
      const [x,y]=centers[fi];
      const root=add("family:"+f,"family",f,f,fi,x,y,f);
      const group=methods.filter(m=>m.family===f);
      group.forEach((m,i)=>{
        const a=2*Math.PI*i/group.length+fi*.7, r=compact?39:57;
        const hub=add("method:"+m.name,"method",m.name,m.name,fi,x+Math.cos(a)*r,y+Math.sin(a)*r,m);
        join(root,hub,null);
        const leaves=m.links.filter(e=>membership.get(e.paper)[0]===m);
        leaves.forEach((e,k)=>{
          const t=a+2*Math.PI*k/leaves.length;
          add("paper:"+e.paper,"paper",byId.get(e.paper).title,short(e.paper),fi,hub.x+20*Math.cos(t),hub.y+20*Math.sin(t),e.paper);
        });
      });
    }
    for(const m of methods)for(const e of m.links)join(nodes.get("method:"+m.name),nodes.get("paper:"+e.paper),e);
    const network=[...nodes.values()];
    // Relax a reproducible starting layout with spring, repulsion and family anchors.
    for(let tick=0;tick<85;tick++){
      for(let i=0;i<network.length;i++){
        const a=network[i];
        for(let j=i+1;j<network.length;j++){
          const b=network[j], dx=a.x-b.x||.01,dy=a.y-b.y||.01,d2=dx*dx+dy*dy;
          if(d2>75*75)continue;
          const k=(compact?47:92)/(Math.max(28,d2)*Math.sqrt(d2));
          a.vx+=dx*k;a.vy+=dy*k;b.vx-=dx*k;b.vy-=dy*k;
        }
      }
      for(const {a,b,info} of edges){
        const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
        const same=a.fi===b.fi,rest=info?(compact?20:32):(compact?42:62);
        const k=(d-rest)/d*(same?.03:.005);
        a.vx+=dx*k;a.vy+=dy*k;b.vx-=dx*k;b.vy-=dy*k;
      }
      for(const n of network){
        const anchor=n.kind==="family"?.17:.012;
        n.vx=(n.vx+(n.homeX-n.x)*anchor)*.72;n.vy=(n.vy+(n.homeY-n.y)*anchor)*.72;
        n.x=clamp(n.x+n.vx,12,width-12);n.y=clamp(n.y+n.vy,16,height-22);
      }
    }
    const scene=spatialResearchScene(frame,width,height,network,edges);
    const bridgeLayer=symbol("g",{"aria-label":"Proposed cross-cluster transfers"},svg);
    const crossings=bridges.map(b=>{
      const g=symbol("g",{class:"kg-crossing",role:"button",tabindex:0,"aria-label":b.title},bridgeLayer);
      symbol("title",{},g,b.title);
      const hit=symbol("path",{fill:"none",stroke:"transparent","stroke-width":13,"pointer-events":"stroke"},g);
      const path=symbol("path",{class:"kg-transfer-line","pointer-events":"none"},g);
      g.onpointerdown=e=>e.stopPropagation();
      g.onclick=e=>{e.stopPropagation();openBridge(b);};
      g.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();openBridge(b);}};
      return {b,g,hit,path,a:nodes.get("paper:"+b.a[0]),z:nodes.get("paper:"+b.b[0])};
    });
    const nodeLayer=symbol("g",{},svg);
    const labelLayer=symbol("g",{"aria-hidden":"true","pointer-events":"none"},svg);
    const rank=[...network].sort((a,b)=>b.neighbors.size-a.neighbors.size);
    const landmarks=new Set(families.map((_,i)=>rank.find(n=>n.kind==="method"&&n.fi===i)));
    const days=window.ATLAS.days,featured=new Set(days[Object.keys(days).sort().at(-1)]||[]);
    let active=nodes.get(mapSelection)||null, hover=null, isolated=false, gesture=null;
    let zoom=1,cx=width/2,cy=height/2,suppressClick=false;
    const camera=element("div",undefined,"kg-camera");
    const small=button("−",()=>zoomAt(zoom/1.45)),big=button("+",()=>zoomAt(zoom*1.45));
    small.setAttribute("aria-label","Zoom out");big.setAttribute("aria-label","Zoom in");
    const fit=button("Fit map",()=>{stopOrbit();scene.orient(scene.initial.yaw,scene.initial.pitch);paint();cx=width/2;cy=height/2;zoom=1;position();});
    const reset=button("Reset layout",()=>{
      saved={};remember();
      for(const n of network){n.x=n.initialX;n.y=n.initialY;n.z=n.initialZ;}
      paint();cx=width/2;cy=height/2;zoom=1;position();
    });
    const isolate=button("Neighborhood",()=>{isolated=!isolated;highlight();});
    let orbitFrame=0,lastTick=0,panMode=false,signalFrame=0,pulse=-1;
    const orbit=button("Orbit",()=>{if(orbitFrame)stopOrbit();else startOrbit();});
    const pan=button("Pan",()=>{panMode=!panMode;pan.setAttribute("aria-pressed",String(panMode));});
    orbit.setAttribute("aria-pressed","false");pan.setAttribute("aria-pressed","false");
    function stopOrbit(){cancelAnimationFrame(orbitFrame);orbitFrame=0;lastTick=0;orbit.setAttribute("aria-pressed","false");}
    function startOrbit(){
      orbit.setAttribute("aria-pressed","true");
      function tick(ts){
        if(!frame.isConnected||!frame.getClientRects().length||document.hidden){stopOrbit();return;}
        if(ts-lastTick>=35){
          if(lastTick)scene.orient(scene.yaw+Math.min(ts-lastTick,70)*.00018,scene.pitch);
          lastTick=ts;paint();drawLabels();
        }
        orbitFrame=requestAnimationFrame(tick);
      }
      orbitFrame=requestAnimationFrame(tick);
    }
    const stage=canvas.closest(".kg-body");
    const expand=button("Expand view",()=>{
      const open=stage.classList.toggle("kg-expanded");
      expand.textContent=open?"Exit expanded view":"Expand view";
      expand.setAttribute("aria-pressed",String(open));
      requestAnimationFrame(()=>{if(frame.isConnected){paint();position();}});
    });
    stage.onkeydown=e=>{
      if(e.key==="Escape"&&stage.classList.contains("kg-expanded")){e.preventDefault();e.stopPropagation();expand.click();expand.focus();}
    };
    const surface=button("Glow",()=>{scene.shellVisible=!scene.shellVisible;surface.setAttribute("aria-pressed",String(scene.shellVisible));drawLabels();});
    surface.title="Show or hide the amber depth guide";
    surface.setAttribute("aria-pressed","true");
    camera.append(orbit,pan,small,big,fit,isolate,surface,reset,expand);canvas.prepend(camera);
    const tip=element("div",undefined,"kg-node-tip");tip.hidden=true;canvas.append(tip);
    function position(){
      const w=width/zoom,h=height/zoom;
      cx=clamp(cx,.25*w,width-.25*w);cy=clamp(cy,.25*h,height-.25*h);
      frame.setAttribute("viewBox",`${cx-w/2} ${cy-h/2} ${w} ${h}`);
      small.disabled=zoom<=1;big.disabled=zoom>=5;
      drawLabels();
    }
    function zoomAt(value,at={x:cx,y:cy}){
      const next=clamp(value,1,5);
      cx=at.x+(cx-at.x)*zoom/next;cy=at.y+(cy-at.y)*zoom/next;
      zoom=next;position();
    }
    function localPoint(x,y){
      return new DOMPoint(x,y).matrixTransform(frame.getScreenCTM().inverse());
    }
    function paint(){
      scene.update();
      for(const n of network){
        const q=n.screen;
        n.el.setAttribute("transform",`translate(${q.x} ${q.y}) scale(${q.scale})`);
        n.el.style.setProperty("--depth",Math.min(1,Math.max(.42,q.scale*.88)));
      }
      // SVG hit targets follow painter's order, including after a camera turn.
      if(!gesture && !nodeLayer.contains(document.activeElement)){
        const front=[...network].sort((a,b)=>a.screen.depth-b.screen.depth);
        front.forEach((n,i)=>{if(nodeLayer.children[i]!==n.el)nodeLayer.insertBefore(n.el,nodeLayer.children[i]||null);});
      }
      reset.disabled=!Object.keys(saved).length;
    }
    function drawLabels(){
      const selected=crossings.find(c=>c.b.id===bridgeId);
      scene.render(zoom,cx,cy,hover||active||selected?.a,isolated,active,pulse);
      labelLayer.replaceChildren();
      const seen=[],focus=hover||active;
      for(const [i,c] of crossings.entries()){
        const a=c.a.screen,b=c.z.screen,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
        const offset=(i%2?-1:1)*Math.min(65,len*.24);
        const mx=(a.x+b.x)/2-dy/len*offset,my=(a.y+b.y)/2+dx/len*offset;
        const d="M"+a.x+" "+a.y+" Q"+mx+" "+my+" "+b.x+" "+b.y;
        c.hit.setAttribute("d",d);c.path.setAttribute("d",d);
        const relevant=focus===c.a||focus===c.z;
        c.g.style.display=(selected && selected!==c || focus && !relevant || isolated)?"none":"";
        c.g.classList.toggle("is-on",c===selected||relevant);
        c.g.setAttribute("aria-pressed",String(c===selected));
        if(c===selected&&!hover){
          const x=(a.x+2*mx+b.x)/4,y=(a.y+2*my+b.y)/4;
          const size=11/Math.sqrt(zoom),w=c.b.relation.length*size*.57+12;
          symbol("rect",{x:x-w/2,y:y-size,width:w,height:size+6,rx:4,fill:"#0c292e",stroke:"#63d5d5","stroke-width":.8},labelLayer);
          symbol("text",{x,y:y+1,fill:"#aff8f3","text-anchor":"middle","font-size":size},labelLayer,c.b.relation);
          seen.push([x-w/2,y-size,x+w/2,y+6]);
        }
      }
      const endpoints=selected?[selected.a,selected.z]:[];
      const priority=[...new Set([focus,...endpoints,...(focus?.neighbors.keys()||[]),...network.filter(n=>n.kind==="family"),...rank])];
      for(const n of priority){
        if(!n)continue;
        if(selected && !endpoints.includes(n) && n!==focus)continue;
        const near=focus?.neighbors.has(n);
        if(isolated && active && n!==active && !active.neighbors.has(n))continue;
        if(!endpoints.includes(n) && n!==focus && !near && n.kind!=="family" && !landmarks.has(n) && (zoom<1.65 || (n.kind==="paper" && zoom<2.5)) && !(n.kind==="paper" && featured.has(n.data)))continue;
        const size=(n.kind==="family"?11.5:10.8)/Math.sqrt(zoom);
        const q=n.screen,s=n.caption,w=s.length*size*.52;
        const x=q.x,y=q.y+n.radius*q.scale+size+3;
        const box=[x-w/2-2,y-size-2,x+w/2+2,y+3];
        if(seen.some(b=>b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue;
        seen.push(box);
        symbol("text",{x,y,"text-anchor":"middle","font-size":size,class:"kg-landmark"+(n===focus?" is-primary":"")},labelLayer,s);
      }
      if(focus){
        for(const [other,edge] of focus.neighbors){
          const anchor=edge.midpoint;
          if(!anchor || (isolated && active!==other && active!==focus))continue;
          const verb=edge.info?.verb||"groups methods",size=10/Math.sqrt(zoom),w=verb.length*size*.52+9;
          for(const offset of [0,-16,16,-33,33]){
            const x=anchor.x,y=anchor.y+offset/Math.sqrt(zoom);
            const box=[x-w/2,y-size,x+w/2,y+4];
            if(seen.some(b=>b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue;
            seen.push(box);
            if(offset)symbol("line",{x1:x,y1:anchor.y,x2:x,y2:y,stroke:"#eed0a2","stroke-width":.7},labelLayer);
            symbol("rect",{x:box[0],y:box[1],width:w,height:size+4,rx:3,fill:"#172027",stroke:"#986f45","stroke-width":.55},labelLayer);
            symbol("text",{x,y:y+1,"text-anchor":"middle","font-size":size,fill:"#ffe1af"},labelLayer,verb);
            break;
          }
        }
      }
    }
    function highlight(){
      const focus=hover||active;
      for(const n of network){
        const hidden=isolated && active && n!==active && !active.neighbors.has(n);
        n.el.style.display=hidden?"none":"";
        const cross=bridges.find(b=>b.id===bridgeId);
        n.el.classList.toggle("is-dim",cross ? n.data!==cross.a[0]&&n.data!==cross.b[0] : Boolean(focus&&n!==focus&&!focus.neighbors.has(n)));
        n.el.classList.toggle("is-endpoint",Boolean(cross&&(n.data===cross.a[0]||n.data===cross.b[0])));
        n.el.classList.toggle("is-selected",n===active);
        n.el.setAttribute("aria-pressed",String(n===active));
      }
      isolate.disabled=!active;isolate.setAttribute("aria-pressed",String(isolated));
      drawLabels();
    }
    function preview(n,event){
      if(gesture?.moved)return;
      hover=n;
      const relation=active?.neighbors.get(n)?.info;
      const sub=relation?relation.note:n.kind==="method"?n.data.definition:n.kind==="family"?
        n.neighbors.size+" methods in this family":[...n.neighbors.keys()].map(k=>k.caption).join(" · ");
      tip.replaceChildren(label(n.kind,"kg-tip-kind"),element("strong",n.name),element("span",sub));
      tip.hidden=false;
      const box=canvas.getBoundingClientRect(),point=n.el.getBoundingClientRect();
      const x=(event?.clientX??point.x+point.width/2)-box.left;
      const y=(event?.clientY??point.y)-box.top;
      tip.style.left=clamp(x+13,4,box.width-tip.offsetWidth-5)+"px";
      tip.style.top=(y+tip.offsetHeight+22<box.height?y+17:Math.max(3,y-tip.offsetHeight-10))+"px";
      highlight();
    }
    function endPreview(){hover=null;tip.hidden=true;highlight();}
    function go(n,source=null){
      bridgeId=null;
      active=n;mapSelection=n?.id||null;family=n?.kind==="family"?n.data:null;
      hover=null;tip.hidden=true;if(!n)isolated=false;
      stopOrbit();
      if(n){
        zoom=Math.max(1.35,zoom);
        cx=n.screen.x;cy=n.screen.y;position();
      }
      updateGraphHash();highlight();inspect(source);
      cancelAnimationFrame(signalFrame);pulse=-1;
      if(n && !matchMedia("(prefers-reduced-motion: reduce)").matches){
        const start=performance.now();
        function signal(now){
          if(!frame.isConnected||!frame.getClientRects().length)return;
          pulse=(now-start)/950;
          if(pulse>=1)pulse=-1;
          scene.render(zoom,cx,cy,hover||active,isolated,active,pulse);
          if(pulse>=0)signalFrame=requestAnimationFrame(signal);
        }
        signalFrame=requestAnimationFrame(signal);
      }
    }
    function bridgeList(options){
      if(!options.length)return;
      const list=element("div",undefined,"kg-bridge-list");
      options.forEach(b=>{
        const entry=button("",()=>openBridge(b));
        entry.append(label(short(b.a[0])+" ↔ "+short(b.b[0])),element("strong",b.title));
        list.append(entry);
      });
      panel.append(list);
    }
    function openBridge(b){
      stopOrbit();cancelAnimationFrame(signalFrame);pulse=-1;
      active=null;mapSelection=null;family=null;hover=null;tip.hidden=true;isolated=false;bridgeId=b.id;
      const c=crossings.find(c=>c.b===b),a=c.a.screen,z=c.z.screen;
      cx=(a.x+z.x)/2;cy=(a.y+z.y)/2;
      zoom=Math.max(1,Math.min(2.3,width/(Math.abs(a.x-z.x)+135),height/(Math.abs(a.y-z.y)+100)));
      position();highlight();updateGraphHash();
      heading("Proposed transfer across clusters",b.title);
      section("Why these ideas connect",b.idea);
      for(const ref of [b.a,b.b]){
        const [id,method]=ref,m=methods.find(m=>m.name===method);
        const group=element("div",undefined,"kg-bridge-source");
        group.append(label(m.family+" · "+method),link(byId.get(id).title+" ↗",byId.get(id).url),element("p",evidenceFor(ref).note));
        panel.append(group);
      }
      section("How to test the transfer",b.test);
      controls([button("All connections",()=>go(null)),button("Next connection →",()=>openBridge(bridges[(bridges.indexOf(b)+1)%bridges.length]))]);
      panel.scrollTop=0;
    }
    function inspect(source){
      if(!active){
        heading("Across clusters","Ideas that connect papers");
        bridgeList(bridges);
        panel.append(element("h4","Explore by research family"));
        const list=element("div",undefined,"kg-family-list");
        families.forEach(f=>{const hub=nodes.get("family:"+f),b=button("",()=>go(hub));b.style.setProperty("--tone",scene.color(hub));b.append(label(f),label("→"));list.append(b);});
        panel.append(list,element("h4","A connection across fields"));
        controls([button("Distillation in electrostatics and seismology →",()=>{
          startPaper=distillation.links[0].paper;endPaper=distillation.links.at(-1).paper;
          mode="compare";render();
        })]);return;
      }
      const n=active;
      heading(n.kind==="family"?"Research family":n.kind==="method"?"Method":"Paper evidence",n.name);
      const edge=source && n.neighbors.get(source)?.info;
      if(edge)section(edge.verb,edge.note);
      if(n.kind==="method")section("How it works",n.data.definition);
      if(n.kind==="paper"){
        if(!edge){
          const e=[...n.neighbors.values()][0]?.info;
          if(e)section(e.verb,e.note);
        }
        const p=byId.get(n.data), refs=element("div",undefined,"kg-refs");
        refs.append(link("Original paper ↗",p.url),button("Read paper details",()=>actions.open(p.id)));
        panel.append(refs);
      }
      panel.append(element("h4","Connected nodes"));
      const list=element("div",undefined,"kg-adjacent");
      for(const [other,e] of n.neighbors){
        const b=button("",()=>go(other,n));b.append(element("strong",other.name),label(e.info?.verb||(other.kind==="family"?"belongs to this family":"groups this method")));if(e.info)b.append(element("small",e.info.note));list.append(b);
      }
      panel.append(list);
      if(n.kind==="paper"){
        const linked=bridges.filter(b=>b.a[0]===n.data||b.b[0]===n.data);
        if(linked.length){panel.append(element("h4","Proposed cross-cluster connections"));bridgeList(linked);}
        const routes=trails.filter(t=>t.nodes.some(row=>row[0]===n.data));
        if(routes.length){panel.append(element("h4","Proposed experiments"));controls(routes.map(t=>button(t.test,()=>trail(t.slug))));}
      }
      if(n.kind==="method")controls([button("Open method map →",()=>selectMethod(n.data))]);
      controls([button("Clear selection",()=>go(null))]);
    }
    for(const n of network){
      n.initialX=n.x;n.initialY=n.y;
      const p=saved[n.id];
      if(Array.isArray(p)&&[2,3].includes(p.length)&&p.every(Number.isFinite)){[n.x,n.y]=p;n.z=p[2]??n.z;}
      const g=n.el=symbol("g",{role:"button",tabindex:0,"aria-label":n.name,class:"kg-live-node","data-node":n.id},nodeLayer);
      const color=scene.color(n);n.radius=n.kind==="paper"?2+Math.sqrt(n.neighbors.size):n.kind==="method"?3.7+Math.sqrt(n.neighbors.size):7;
      g.style.setProperty("--node-light",color);
      symbol("circle",{r:n.radius*1.8,fill:color,opacity:".11","pointer-events":"none"},g);
      symbol("circle",{r:n.radius+4,fill:"transparent",class:"kg-halo"},g);
      if(n.kind==="method")diamond(g,0,0,n.radius,color);
      else if(n.kind==="paper")dot(g,0,0,n.radius,color);
      else symbol("rect",{x:-5,y:-5,width:10,height:10,rx:2,fill:color},g);
      dot(g,0,0,n.kind==="paper"?1:2,"#fff4d7");
      g.onpointerenter=e=>{if(e.pointerType!=="touch")preview(n,e);};
      g.onpointerleave=endPreview;g.onfocus=()=>preview(n);g.onblur=endPreview;
      g.onclick=e=>{if(!suppressClick)go(n,active);e.stopPropagation();};
      g.onkeydown=e=>{
        if(e.key==="Enter"||e.key===" "){e.preventDefault();go(n,active);}
        if(e.shiftKey && ["ArrowUp","ArrowDown","ArrowRight","ArrowLeft"].includes(e.key)){
          e.preventDefault();e.stopPropagation();const step=6/zoom;
          scene.move(n,n.screen.x+({"ArrowRight":step,"ArrowLeft":-step}[e.key]||0),n.screen.y+({"ArrowDown":step,"ArrowUp":-step}[e.key]||0));
          saved[n.id]=[n.x,n.y,n.z];remember();paint();preview(n);
        }
      };
    }
    frame.onpointerdown=e=>{
      if(e.button!==0 || gesture)return;
      const n=nodes.get(e.target.closest("[data-node]")?.dataset.node);
      const target=n?.el||frame;
      const point=localPoint(e.clientX,e.clientY);
      stopOrbit();
      gesture={id:e.pointerId,n,startX:e.clientX,startY:e.clientY,dx:n?n.screen.x-point.x:0,dy:n?n.screen.y-point.y:0,cx,cy,pan:e.shiftKey||panMode,yaw:scene.yaw,pitch:scene.pitch,scale:frame.getScreenCTM().a,moved:false};
      target.setPointerCapture(e.pointerId);suppressClick=false;
    };
    frame.onpointermove=e=>{
      if(!gesture||gesture.id!==e.pointerId)return;
      const d=gesture,dx=e.clientX-d.startX,dy=e.clientY-d.startY;
      if(!d.moved&&Math.hypot(dx,dy)<4)return;
      if(!d.moved){d.moved=true;tip.hidden=true;frame.classList.add("is-dragging");}
      if(d.n){
        const p=localPoint(e.clientX,e.clientY);
        scene.move(d.n,p.x+d.dx,p.y+d.dy);
        paint();drawLabels();
      }else if(d.pan){
        cx=d.cx-dx/d.scale;cy=d.cy-dy/d.scale;position();
      }else{
        scene.orient(d.yaw+dx*.007,d.pitch-dy*.006);paint();drawLabels();
      }
    };
    function finish(e){
      if(!gesture || gesture.id!==e.pointerId)return;
      const {n,moved}=gesture;gesture=null;frame.classList.remove("is-dragging");
      if(moved){
        suppressClick=true;setTimeout(()=>{suppressClick=false;},0);
        if(n){saved[n.id]=[n.x,n.y,n.z];remember();paint();}
        endPreview();
      }
    }
    frame.onpointerup=finish;frame.onpointercancel=finish;frame.onlostpointercapture=finish;
    frame.onclick=e=>{if(!suppressClick&&!e.target.closest("[data-node]"))go(null);};
    frame.onkeydown=e=>{
      if(e.key==="Escape"){if(!stage.classList.contains("kg-expanded"))go(null);return;}
      const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(d){e.preventDefault();cx+=d[0]*width/(zoom*8);cy+=d[1]*height/(zoom*8);position();}
    };
    frame.addEventListener("wheel",e=>{
      if(gesture)return;
      e.preventDefault();tip.hidden=true;
      zoomAt(zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-100,100)*.003),localPoint(e.clientX,e.clientY));
    },{passive:false});
    const unmapped=paperList.filter(p=>!membership.get(p.id).length);
    if(unmapped.length){
      const more=element("div",undefined,"kg-unmapped");more.append(label("Awaiting method review"));
      unmapped.forEach(p=>more.append(button(short(p.id),()=>paperDetails(p.id))));canvas.append(more);
    }
    legend([["●","Paper"],["◆","Method"],["▪","Research family"],["━","Documented connection"],["┄","Proposed cross-cluster transfer"],["◌","Depth guide"]]);
    overviewSelect=id=>{const n=nodes.get(id);if(n)go(n);};
    scene.update();
    if(active){cx=active.screen.x;cy=active.screen.y;zoom=1.5;}
    paint();position();highlight();inspect(null);
    const initialBridge=bridges.find(b=>b.id===bridgeId);
    if(initialBridge)openBridge(initialBridge);
  }

  function showTrail(){
    titleLine("Proposed experiment · "+path.name,path.question,path.brief);
    if(compact){
      makeSvg(335,"Three paper contributions to "+path.test);
      path.nodes.forEach((n,i)=>line(206,54+i*78,266,132,"on","#82d8c8"));
      symbol("path",{d:"M266 132 V232 Q266 246 252 246 L200 246 Q184 246 184 264",class:"kg-wire hypothesis",stroke:"#f4b977"},svg);
      diamond(svg,266,132,9,"#82d8c8");words(svg,path.method,310,121,12,"kg-svg-name");
      path.nodes.forEach(([id,role],i)=>node(9,54+i*78,197,short(id),role,()=>trail(path.slug,id),"paper",id===selectedTrailPaper));
      node(51,290,274,path.test,"proposed experiment",()=>trail(path.slug),"method",!selectedTrailPaper,"#f4b977");
    }else{
    makeSvg(321,"Three paper contributions leading to the proposed experiment "+path.test);
    words(svg,"PAPER CONTRIBUTIONS",18,23,40,"kg-col","start");
    words(svg,"SHARED IDEA",405,23,40,"kg-col");words(svg,"PROPOSED TEST",600,23,40,"kg-col","start");
    path.nodes.forEach((n,i)=>line(260,72+i*91,361,153,"on","#82d8c8"));
    line(449,153,568,153,"hypothesis","#f4b977");
    path.nodes.forEach(([id,role],i)=>node(18,72+i*91,242,short(id),role,()=>trail(path.slug,id),"paper",id===selectedTrailPaper));
    core(406,153,path.method,"#88dccc",()=>trail(path.slug));
    node(568,153,212,path.test,"research proposal",()=>trail(path.slug),"method",!selectedTrailPaper,"#f4b977");
    }
    legend([["●","Published paper"],["━","Paper contribution"],["┄","Proposed transfer"]]);
    if(selectedTrailPaper && path.nodes.some(n=>n[0]===selectedTrailPaper)){
      const [,verb,note]=path.nodes.find(n=>n[0]===selectedTrailPaper);
      paperDetails(selectedTrailPaper,{verb,note});
      controls([button("View proposed test →",()=>trail(path.slug))]);
    } else {
      heading("Proposed SHINE experiment",path.test);
      section("What to change",path.proposal);section("What would support it",path.decision);
    }
  }
  // Traverse only curated paper–method edges. Neither a common field nor an
  // editorial experiment supplies evidence of a shared published operation.
  function connectingRoute(start,end) {
    const prev=new Map([[start,null]]), queue=[start];
    for(let i=0;i<queue.length && !prev.has(end);i++){
      const here=queue[i];
      const next=typeof here==="string"?membership.get(here):here.links.map(e=>e.paper);
      for(const neighbor of next){
        if(prev.has(neighbor))continue;
        prev.set(neighbor,here);queue.push(neighbor);
      }
    }
    if(!prev.has(end))return [];
    const chain=[];
    for(let n=end;n!==null;n=prev.get(n))chain.unshift(n);
    return chain;
  }
  function showComparison() {
    const chain=connectingRoute(startPaper,endPaper);
    titleLine("Compare two papers","What connects them?","Trace the shortest route through documented method relationships. Select a step to read the evidence from both papers.");
    const stepCount=(chain.length-1)/2;
    const h=Math.max(200,85+(Math.max(0,stepCount))*98);
    makeSvg(h,"Method path between "+short(startPaper)+" and "+short(endPaper));
    const form=element("div",undefined,"kg-pair");
    const options=[...paperList].sort((a,b)=>short(a.id).localeCompare(short(b.id)));
    for(const [side,value] of [["From paper",startPaper],["To paper",endPaper]]){
      const l=element("label",side),sel=element("select");
      for(const p of options)sel.add(option(p.id,short(p.id)));
      sel.value=value;sel.onchange=()=>{
        if(side==="From paper")startPaper=sel.value;else endPaper=sel.value;
        render();
      };
      l.append(sel);form.append(l);
    }
    canvas.prepend(form);
    legend([["●","Paper"],["◆","Shared operation"],["━","Curated relationship"]]);
    if(chain.length<=1){
      const message=chain.length?"Both selectors point to the same paper.":"These papers have no documented method path yet.";
      words(svg,message,compact?190:400,100,compact?37:80,"kg-svg-name");
      heading("Connection search",chain.length?"Select two different papers":"No documented path");
      panel.append(element("p",chain.length?"Choose a second paper to compare their methods.":"Inspect the methods assigned to either endpoint in the method map."));
      controls([...new Set([startPaper,endPaper])].map(id=>button(short(id)+" →",()=>select(id))));return;
    }
    function inspect(i) {
      const m=chain[i], ids=[chain[i-1],chain[i+1]];
      heading("Shared operation · "+((i+1)/2)+" of "+stepCount,m.name);
      for(const id of ids){
        const e=m.links.find(x=>x.paper===id);
        section(short(id)+" · "+e.verb,e.note);
        const refs=element("div",undefined,"kg-refs");refs.append(link("Original paper ↗",byId.get(id).url),button("Read details",()=>actions.open(id)));panel.append(refs);
      }
      controls([button("Explore this method →",()=>selectMethod(m,ids[0]))]);
    }
    const px=compact?12:48,pw=compact?170:270,mx=compact?202:452,mw=compact?169:285;
    const y=k=>40+49*k;
    for(let i=1;i<chain.length;i+=2){
      const m=chain[i];
      line(px+pw,y(i-1),mx,y(i),"on",hue(m));
      line(px+pw,y(i+1),mx,y(i),"on",hue(m));
    }
    chain.forEach((n,i)=>{
      if(typeof n==="string"){
        node(px,y(i),pw,short(n),"",()=>paperDetails(n),"paper",false,"",byId.get(n).title);
      }else{
        node(mx,y(i),mw,n.name,"compare evidence",()=>inspect(i),"method",false,hue(n));
      }
    });
    inspect(1);
  }
  function directory() {
    const dir=$("#kg-directory");dir.replaceChildren();
    $("#kg-index-title").textContent=mode==="trail"?"Explore all experiment trails":"Method index";
    if(mode==="trail"){
      for(const t of trails){
        const b=button(t.name,()=>{trail(t.slug);$(".kg-tools").scrollIntoView({block:"start"});},"kg-route");
        b.setAttribute("aria-pressed",String(t===path));dir.append(b);
      }
    } else {
      for(const [i,f] of families.entries()){
        const group=element("div",undefined,"kg-group");group.style.setProperty("--tone",colors[i]);
        group.append(element("h3",f));methods.filter(m=>m.family===f).forEach(m=>{
          const b=button("",()=>{selectMethod(m);$(".kg-tools").scrollIntoView({block:"start"});});b.setAttribute("aria-pressed",String(mode==="method"&&m===method));
          b.append(label(m.name),label(m.links.length,"kg-num"));group.append(b);
        });dir.append(group);
      }
    }
  }
  function render() {
    canvas.closest(".kg-body").classList.remove("kg-expanded");
    $("#kg-results").hidden=true;
    for(const b of $("#kg-modes").children)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    if(mode==="method")showMethod();else if(mode==="overview")showOverview();else if(mode==="compare")showComparison();else showTrail();
    directory();
    updateGraphHash();
  }
  function updateGraphHash() {
    if(initialized && location.hash.startsWith("#graph")) {
      const q=new URLSearchParams();
      if(mode==="method"){q.set("method",method.name);q.set("paper",paper);}
      if(mode==="compare"){q.set("from",startPaper);q.set("to",endPaper);}
      if(mode==="trail"){q.set("trail",path.slug);if(selectedTrailPaper)q.set("paper",selectedTrailPaper);}
      if(mode==="overview" && mapSelection)q.set("node",mapSelection);
      if(mode==="overview" && bridgeId)q.set("bridge",bridgeId);
      const hash="#graph"+(q.size?"?"+q:"");
      if(location.hash!==hash)history.replaceState(null,"",hash);
    }
  }
  function restore(q){
    const id=q.get("paper");
    if(trails.some(t=>t.slug===q.get("trail"))){trail(q.get("trail"),id);return;}
    if(byId.has(q.get("from"))&&byId.has(q.get("to"))){
      startPaper=q.get("from");endPaper=q.get("to");mode="compare";render();return;
    }
    const m=methods.find(m=>m.name===q.get("method"));
    if(m){selectMethod(m,id);return;}
    if(byId.has(id)){select(id);return;}
    family=families.includes(q.get("family"))?q.get("family"):null;
    bridgeId=bridges.find(b=>b.id===q.get("bridge"))?.id||null;
    mapSelection=q.get("node")||(family?"family:"+family:null);mode="overview";render();
  }
  const query=$("#graphquery"),results=$("#kg-results");
  const normalize=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  function hits() {
    const q=normalize(query.value.trim());results.replaceChildren();
    if(!q){results.hidden=true;return;}
    const items=[
      ...methods.map(m=>({name:m.name,terms:[m.family],type:"Method",open:()=>mode==="overview"?overviewSelect("method:"+m.name):selectMethod(m)})),
      ...paperList.map(p=>({name:p.title,terms:[short(p.id),...(p.aliases||[])],type:"Paper",open:()=>mode==="overview"&&membership.get(p.id).length?overviewSelect("paper:"+p.id):select(p.id)}))
    ].filter(x=>normalize([x.name,...x.terms].join(" ")).includes(q));
    for(const x of items){const b=button("",()=>{query.value="";results.hidden=true;x.open();});b.append(label(x.type),element("strong",x.name));results.append(b);}
    if(!items.length) results.append(element("p","No matching papers or methods."));
    results.hidden=false;
  }
  query.oninput=hits;query.onfocus=hits;
  query.onkeydown=e=>{if(e.key==="ArrowDown"){e.preventDefault();results.querySelector("button")?.focus();}else if(e.key==="Enter"&&!results.hidden)results.querySelector("button")?.click();};
  $(".kg-search").addEventListener("keydown",e=>{if(e.key==="Escape"){query.focus();results.hidden=true;}});
  document.addEventListener("click",e=>{if(!e.target.closest(".kg-search"))results.hidden=true;});
  $("#graphcount").replaceChildren(...[[paperList.length,"papers"],[methods.length,"methods"],[trails.length,"trails"]].map(([v,s])=>{const d=element("div");d.append(element("strong",v),label(s));return d;}));
  render();
  initialized=true;
  new ResizeObserver(entries=>{
    const width=entries[0].contentRect.width;
    if(width>0 && compact!==(width<550)){compact=width<550;render();}
  }).observe(canvas);
  return {select,trail,restore};
}

