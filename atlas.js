"use strict";
const {days, papers, paths, issues, editions} = window.ATLAS;
const $ = s => document.querySelector(s);
const all = Object.values(papers);
const dayKeys = Object.keys(days).sort().reverse();
function element(tag, value, cls) {
  const el=document.createElement(tag);
  if(value!==undefined) el.textContent=value;
  if(cls) el.className=cls;
  return el;
}
function option(value,label){return new Option(label,value);}
function link(label,href){
  const a=element("a",label); a.href=href;
  if(href.startsWith("https://")){a.target="_blank";a.rel="noopener noreferrer";}
  return a;
}
function pretty(day,short=false){
  return new Intl.DateTimeFormat("en-US",short?{month:"short",day:"numeric",timeZone:"UTC"}:{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(day+"T12:00:00Z"));
}
function button(label,onClick,cls){
  const b=element("button",label,cls); b.type="button"; b.addEventListener("click",onClick);return b;
}
function associated(id){return paths.filter(path=>path.nodes.some(n=>n[0]===id));}
let visible=12,activeDay=dayKeys[0];
function row(id,index){
  const p=papers[id],article=element("article",undefined,"row"),body=element("div"),title=element("h4");
  title.append(button(p.title,()=>openPaper(id),"papername"));body.append(title);
  const labels=[p.priority,p.relevance,p.topic,p.saved?"Saved":""].filter(Boolean);
  if(labels.length)body.append(element("p",labels.join("  ·  "),"meta"));
  if(p.summary)body.append(element("p",p.summary,"summary"));
  article.append(element("span",String(index+1).padStart(2,"0"),"num"),body,link("Original source",p.url));
  return article;
}
function setDay(day){
  activeDay=day;$("#dates").value=day;$("#daytitle").textContent=pretty(day);
  [...$("#datestrip").children].forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.day===day)));
  $("#daily").replaceChildren(...days[day].map(row));
  const reports=editions[day]||[];$("#reports").replaceChildren(...reports.map(r=>link(reports.length===1?"Full illustrated edition":r.label.replace(day,"").replace(/[- ]+$/,"").replaceAll("-"," "),encodeURI(r.path))));
}
function library(){
  const q=$("#query").value.trim().toLowerCase(),subset=$("#collection").value;
  const hits=all.filter(p=>(!q||[p.title,p.topic,p.summary,...(p.aliases||[]),...associated(p.id).map(x=>x.name)].join(" ").toLowerCase().includes(q))&&(!subset||subset==="saved"&&p.saved||subset==="illustrated"&&p.figure||subset==="connected"&&associated(p.id).length)).sort((a,b)=>(b.dates.at(-1)||"").localeCompare(a.dates.at(-1)||"")||a.title.localeCompare(b.title));
  $("#found").textContent=hits.length?hits.length+(hits.length===1?" matching paper":" matching papers"):"No papers match these filters.";
  $("#list").replaceChildren(...hits.slice(0,visible).map((paper,index)=>row(paper.id,index)));$("#more").hidden=hits.length<=visible;
}
function openPaper(id){
  const p=papers[id],d=$("#reader"),body=$("#reading");
  body.replaceChildren(element("h2",p.title));
  body.append(element("p",[p.priority,p.topic,p.saved?"Saved reading list":"",...p.dates.map(x=>pretty(x,true))].filter(Boolean).join(" · "),"meta"));
  if(p.summary)body.append(element("p",p.summary));
  const sources=element("div",undefined,"sources");sources.append(link("Original research",p.url));if(p.report)sources.append(link("Full illustrated edition",encodeURI(p.report)));
  (p.pdfs||[]).forEach(pdf=>sources.append(link(pdf.label==="PDF"?"Saved PDF":pdf.label,pdf.url)));body.append(sources);
  body.append(button("Locate in knowledge graph",()=>{d.close();showGraphPaper(id);},"trailbutton"));
  const related=associated(id);
  if(related.length){body.append(element("h3","Method connections"));related.forEach(path=>{
    body.append(button(path.name,()=>{d.close();showPage("graph");paperNetwork.trail(path.slug,id);},"trailbutton"));
  });}
  if(p.figure){
    const holder=element("div");const img=element("img");img.alt="Animated graphical abstract for "+p.title;
    const show=()=>{img.src=encodeURI(p.figure);holder.replaceChildren(button("Hide animation",hide,"lightbtn"),img);};
    const hide=()=>{img.removeAttribute("src");holder.replaceChildren(button("Play graphical abstract",show,"lightbtn"));};
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)hide();else show();
    body.append(element("h3","Animated abstract"),holder);
  }
  const text=(p.paragraphs||[]).filter((s,i,arr)=>s.length>90&&s!==p.summary&&arr.indexOf(s)===i&&!/^Figure \d/.test(s));
  if(text.length){body.append(element("h3","From the bulletin"));text.forEach(s=>body.append(element("p",s)));}
  if(!d.open)d.showModal();d.scrollTop=0;
}
dayKeys.forEach(k=>{$("#dates").add(option(k,pretty(k)));const b=button(pretty(k,true),()=>setDay(k));b.dataset.day=k;$("#datestrip").append(b);});
$("#dates").addEventListener("change",e=>setDay(e.target.value));
$("#query").addEventListener("input",()=>{visible=12;library();});$("#collection").addEventListener("change",()=>{visible=12;library();});$("#more").addEventListener("click",()=>{visible+=20;library();});
$("#close").addEventListener("click",()=>$("#reader").close());
$("#reader").addEventListener("close",()=>$("#reading").replaceChildren());
$("#reader").addEventListener("click",e=>{if(e.target===$("#reader")&&e.offsetX>=0&&e.offsetY>=0){const r=$("#reader").getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$("#reader").close();}});
$("#issuecount").textContent=issues+" editions";$("#indexcount").textContent=all.length+" papers";
let paperNetwork;
function showPage(name,updateHash=true){
  if(!["today","graph","editions","library"].includes(name))name="today";
  for(const panel of document.querySelectorAll("main > section"))panel.hidden=panel.id!==name;
  for(const a of document.querySelectorAll("nav a")){
    if(a.hash==="#"+name)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  }
  if(name==="graph"&&!paperNetwork)paperNetwork=createPaperGraph(all,paths,{open:openPaper});
  if(updateHash&&location.hash!=="#"+name)history.pushState(null,"","#"+name);
}
function route(){
  if(location.hash==="#main")return;
  if(location.hash==="#graph"||location.hash.startsWith("#graph?")){
    const query=new URLSearchParams(location.hash.slice(6));
    showPage("graph",false);paperNetwork.restore(query);return;
  }
  showPage(location.hash==="#atlas"?"graph":location.hash.slice(1),false);
}
function showGraphPaper(id){
  showPage("graph");$("#graphquery").value="";paperNetwork.select(id);window.scrollTo({top:0,behavior:"instant"});
}
function renderToday(){
  const day=dayKeys[0], ids=days[day]||[];
  if(!ids.length)return;
  const previous=$("#card-prev"), next=$("#card-next"), feature=$("#featured-paper");
  $("#todaydate").textContent=pretty(day);
  $("#todaycount").textContent=ids.length+(ids.length===1?" recommendation":" recommendations");
  previous.disabled=next.disabled=ids.length===1;
  let index=0;
  function show(){
    const p=papers[ids[index]], card=p.card||{};
    $("#card-count").textContent="Paper "+(index+1)+" of "+ids.length;
    $("#leadmeta").textContent=[card.venue,p.priority,p.relevance].filter(Boolean).join("  ·  ");
    $("#leadtitle").replaceChildren(link(p.title,p.url));
    $("#leadsub").textContent=card.pitch||card.hook||p.summary||"";
    $("#why-label").hidden=!$("#leadsub").textContent;
    $("#card-contribution").hidden=!card.contribution;
    $("#card-contribution p").textContent=card.contribution||"";
    const full=$("#full-abstract");
    full.open=false;
    full.querySelector("p").textContent=card.authorAbstract||"";
    full.querySelector("summary").textContent=card.authorAbstract?"Full author abstract":"Find the author abstract";
    full.querySelector("a").href=p.url;
    $("#card-abstract p").textContent=card.abstract||"";
    $("#card-abstract").hidden=!card.abstract;
    $("#card-topic").textContent=p.topic;
    const source=$("#card-source");source.href=p.url;source.target="_blank";source.rel="noopener noreferrer";
    const target=document.getElementById("entry-"+p.id), read=$("#leadread");
    read.textContent=target?"Read full entry ↓":"Read paper details";
    read.onclick=()=>{
      if(!target){openPaper(p.id);return;}
      target.focus({preventScroll:true});target.scrollIntoView({block:"start"});
    };
    const notes=$("#card-notes");notes.replaceChildren();
    for(const [title,copy] of [["How the method works",card.method||((card.pitch && card.hook) || "")],["What the authors measured",card.result],["What you could try",card.transfer]]){
      if(!copy)continue;
      const block=element("div");block.append(element("h2",title),element("p",copy));notes.append(block);
      if(copy===card.result && card.guide){
        const guide=link(card.guide.label+" ↗",card.guide.url);
        guide.className="evidence-guide";block.append(guide);
      }
    }
    notes.hidden=!notes.children.length;
    const fig=$("#leadfig");fig.replaceChildren();fig.hidden=!p.figure;
    fig.parentElement.classList.toggle("textlead",!p.figure);
    if(p.figure){
      const img=element("img");img.alt="Animated graphical abstract for "+p.title;
      const caption=element("figcaption"), toggle=button("",()=>setPlaying(!img.hasAttribute("src")));
      caption.append(element("span","Animated abstract"),toggle,button("Enlarge",()=>openPaper(p.id)));
      function setPlaying(play){
        img.hidden=!play;
        if(play)img.src=encodeURI(p.figure);else img.removeAttribute("src");
        toggle.textContent=play?"Hide animation":"Play animation";
      }
      fig.append(img,caption);
      if(card.watch)fig.append(element("p",card.watch,"figure-guide"));
      setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
  }
  function step(offset){index=(index+offset+ids.length)%ids.length;show();}
  previous.onclick=()=>step(-1);next.onclick=()=>step(1);
  feature.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!["ArrowLeft","ArrowRight"].includes(e.key))return;
    e.preventDefault();step(e.key==="ArrowRight"?1:-1);
  });
  show();
}
window.addEventListener("hashchange",route);
setDay(dayKeys[0]);library();renderToday();route();
