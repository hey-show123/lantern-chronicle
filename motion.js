/* The native document scroll is the clock. Pointer movement only adjusts the
   camera a few degrees. The optional play control yields to any user input. */
(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const asset = window.chronicleAsset;
  const html = document.documentElement;
  const motion = $("#motion");
  const master = $("#master-motion");
  const dial = master.querySelector(".index");
  const toggle = $(".motion-toggle");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => reduce.matches || html.classList.contains("still");
  const inactive = () => document.hidden || document.querySelector("dialog[open]");
  const hero = $(".hero");
  const sky = $(".firmament");
  const cloud = $(".cloud-bank");
  const space = $(".bookspace");
  const voyage = $("#voyage");
  const stage = $(".stage");
  const canvas = $("#pages");
  const header = $(".masthead");
  const beam = $(".beam");
  const unfold = $("#unfold");
  const captions = [...document.querySelectorAll(".caption p")];
  const leaves=[...document.querySelectorAll(".leaf-index button")];
  const stops=[.47,.72,1];
  const thread = $(".thread i");
  const clamp = value => Math.max(0,Math.min(1,value));
  const fade = (a,b,x) => {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  };
  const set = (el,key,value) => el.style.setProperty("--"+key,value);
  const move = (el,x,y,z=1) => {
    el.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) scale("+z.toFixed(4)+")";
  };
  const fx = new Audio();
  const swish = new Audio();
  let lastSound=-2000;
  function cue(name,player=fx) {
    if ($("#sound").getAttribute("aria-pressed")!=="true" || (inactive() && !$("#letter").open) || still()) return;
    if (player===fx && performance.now()-lastSound<290) return;
    if (player===fx) lastSound=performance.now();
    player.src=asset("audio/sfx_book_"+name+".m4a");
    player.volume=player===fx ? .47 : .33;
    player.play().catch(()=>{});
  }
  function stopSounds() { fx.pause(); swish.pause(); }

  function marks(parent, count, name) {
    const items=[];
    if (!parent) return items;
    for (let i=0;i<count;i++) {
      const el=document.createElement("i");
      el.className=name;
      set(el,"n",i);
      parent.append(el);
      items.push(el);
    }
    return items;
  }
  const flights=marks($(".wind"),16,"loose");
  const orbit=marks($(".orbit"),9,"sidereal");
  orbit.forEach((el,i)=>{
    const a=i*2*Math.PI/9;
    el.style.left=(50+48*Math.sin(a))+"%";
    el.style.top=(50+48*Math.cos(a))+"%";
  });
  marks($(".meteor-field"),3,"comet");

  // Particle trajectories originate in the artwork. Sprites use the game's
  // own paper and light, independently of the cover meshes.
  function burst(host,x,y,n) {
    if (still() || document.hidden || (inactive() && !$("#letter").open)) return;
    const layer=document.createElement("div");
    layer.className="stardust";
    layer.setAttribute("aria-hidden","true");
    layer.style.left=x;
    layer.style.top=y;
    host.append(layer);
    for (const [i,spark] of marks(layer,n,"twinkle").entries()) {
      const a=2*Math.PI*i/n+.17;
      const radius=(1+i%5*.34)*Math.min(innerWidth*.08,69);
      const dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
      const path=(t,s)=>"translate("+dx*t+"px,"+(dy*t-30*t*t)+"px) scale("+s+") rotate("+t*94+"deg)";
      spark.animate([{transform:path(0,.15),opacity:.12},{transform:path(.48,1.1),opacity:1,offset:.24},
        {transform:path(1,.36),opacity:0}],{duration:650+i%6*84,delay:i%3*35,easing:"cubic-bezier(.15,.52,.42,1)",fill:"both"});
    }
    setTimeout(()=>layer.remove(),1360);
  }
  let pulse=0;
  hero.addEventListener("click",event=>{
    if (event.target.closest("a,button") || still() || performance.now()-pulse<450) return;
    pulse=performance.now();
    const rect=hero.getBoundingClientRect();
    const target=$(".lamp-star").getBoundingClientRect();
    const x=event.clientX-rect.left, y=event.clientY-rect.top;
    const dx=target.x+target.width/2-event.clientX, dy=target.y+target.height/2-event.clientY;
    burst(hero,x+"px",y+"px",12);
    cue("glass");
    if (Math.hypot(dx,dy)<50) return;
    const light=document.createElement("div");
    light.className="stardust";
    light.setAttribute("aria-hidden","true");
    light.style.left=x+"px";
    light.style.top=y+"px";
    hero.append(light);
    const curve=Math.min(105,Math.hypot(dx,dy)*.33);
    for (const [i,star] of marks(light,10,"twinkle").entries()) {
      const keys=[];
      for (let k=0;k<=16;k++) {
        const t=k/16;
        const arc=Math.sin(t*Math.PI);
        const sx=t*dx+arc*(i%2?1:-1)*(7+i);
        const sy=t*dy-arc*(curve-3.6*i);
        keys.push({transform:"translate("+sx+"px,"+sy+"px) rotate("+(t*86)+"deg) scale("+(1.39-i*.117)+")",
          opacity:Math.min(1,arc*5)*(1-i*.059)});
      }
      star.animate(keys,{duration:652,easing:"cubic-bezier(.14,.51,.65,.92)",fill:"both",delay:19*i});
    }
    setTimeout(()=>{ if(!hero.classList.contains("behind")) burst(hero,(x+dx)+"px",(y+dy)+"px",16); },615);
    setTimeout(()=>light.remove(),900);
  });
  document.addEventListener("lantern-receipt",()=>{
    burst($(".registration"),"50%","38%",28);
    cue("reply");
  });
  $("#sound").addEventListener("click",stopSounds);
  const chapters=[...document.querySelectorAll("main > section:not(#voyage)")];

  let view;
  let next=0;
  let dirty=true;
  let live=false;
  let lastTime=0;
  let look=0, aim=0, pitch=0, tilt=0;
  let active=null;
  let journey=null;
  let draw;
  let loading;
  let failed=false;
  let previous=-1;
  let lastY = scrollY;
  let savedPose = 0;
  let stillIndex=0;
  const economy = Boolean(navigator.connection?.saveData);
  let drawn=null;
  // Carry the actual star from the painted lantern to the next illustration.
  // Nothing intercepts touch, and the buffer is released outside this transition.
  const light=document.createElement("canvas");
  light.className="passage";
  light.hidden=true;
  light.setAttribute("aria-hidden","true");
  document.body.append(light);
  const sprites=["fx-ember","fx-twinkle","ray","orb"].map(name=>{
    const image=new Image();
    image.src=asset("img/ui/"+name+".webp");
    return image;
  });
  const campaign=document.body.dataset.edition==="lp";
  let trailY=-1;
  function measureLight() {
    const style=getComputedStyle(sky);
    const origin=style.transformOrigin.split(" ").map(parseFloat);
    const x=sky.offsetLeft+origin[0]-(style.translate.startsWith("-50%")?sky.offsetWidth/2:0);
    const y=sky.offsetTop+origin[1];
    const wicks=$(campaign?"#rewards .treasure":"#wicks").getBoundingClientRect();
    const goal=campaign?[wicks.x+wicks.width/2,Math.min(wicks.y+scrollY+wicks.height/2,view.hero+view.viewport*.65)]:
      [space.offsetLeft+space.clientWidth*.51,view.top+header.offsetHeight+space.offsetTop+space.clientHeight*.59];
    trailY=-1;
    view.start=[x,y];
    view.goal=goal;
  }
  function clearLight() {
    if (light.hidden) return;
    light.hidden=true;
    light.width=light.height=1;
    trailY=-1;
  }
  function passage(y) {
    const t=clamp(y/(view.hero-(innerHeight-view.viewport)));
    if (still() || t<=.044 || t>=1 || !Number.isFinite(view.start[0])) return clearLight();
    if (y===trailY) return;
    trailY=y;
    const w=innerWidth, h=innerHeight;
    const compact=w<720;
    const ratio=Math.min(1.5,devicePixelRatio || 1,Math.sqrt(1500000/(w*h)));
    if (light.hidden || light.width!==Math.round(w*ratio) || light.height!==Math.round(h*ratio)) {
      light.width=Math.round(w*ratio);
      light.height=Math.round(h*ratio);
      light.hidden=false;
    }
    const ctx=light.getContext("2d",{alpha:true});
    if (!ctx) return clearLight();
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation="lighter";
    const opacity = compact ? 1-.54*fade(.18,.27,t)*(1-fade(.39,.56,t)) : 1;
    const intensity=opacity*fade(.044,.195,t)*(1-fade(.838,1,t));
    const stamp=(id,x,y,r,a)=>{
      const sprite=sprites[id];
      if (a>.005 && sprite.complete && sprite.naturalWidth>0) {
        ctx.globalAlpha=clamp(a*intensity);
        ctx.drawImage(sprite,x-r,y-r,r*2,r*2);
      }
    };
    const [x0,y0]=view.start;
    const [x1,y1]=view.goal;
    const distance=Math.min(w,h*1.77);
    const trajectory=s=>{
      const f=fade(.07,.945,s);
      const bend=clamp((s-.07)/.89);
      const arc=Math.sin(Math.PI*bend);
      const spread=compact ? .59 : .24;
      const x=x0+(x1-x0)*f+distance*arc*spread*Math.sin((1.34*bend-.023)*Math.PI);
      const yy=y0+(y1-y0)*f-y+.32*y*(1-f)+arc*h*(compact ? .08 : -.04);
      return [compact ? Math.min(w-22,x) : x,yy];
    };
    const end=trajectory(t);
    // A narrow core and the slower, cooling motes streaming out of it.
    for (let i=62;i>=1;i--) {
      const q=i/62;
      const [x,yy]=trajectory(t-.226*q);
      const r=Math.min(11,w*.016)*(1-q*.79);
      stamp(0,x,yy,r*1.13,.53*(1-q));
      if (i%2) {
        const drift=(6+q*40)*Math.sin(i*18+t*7);
        stamp(i%3===0?1:0,x+drift,yy+Math.cos(i*4.1)*25*q,r*1.28,(1-q)*.95);
      }
    }
    const r=compact?22:39;
    stamp(3,...end,r*1.28,.53);
    stamp(2,...end,r*1.22,.89);
    stamp(1,...end,r*.93,.96);
  }

  function measure() {
    const head=header.offsetHeight;
    view={
      top:voyage?voyage.offsetTop-head:Infinity,
      range:voyage?Math.max(1,voyage.offsetHeight-stage.offsetHeight):1,
      w:space?.clientWidth,h:space?.clientHeight,
      hero:hero.offsetHeight,
      viewport:innerHeight-head,
      limit:Math.max(1,html.scrollHeight-innerHeight),
      chapters:chapters.map(el=>({el,top:el.offsetTop-head,height:el.offsetHeight}))
    };
    measureLight();
    drawn=null;
    dirty=false;
  }
  function schedule() {
    if (!next && !document.hidden) next=requestAnimationFrame(paint);
  }
  function invalidate() { dirty=true; schedule(); }
  function reveal(el) {
    if (!el.hasAttribute("src")) el.src=el.dataset.scene;
  }
  function backdrop(staticOnly) {
    if (voyage.classList.contains("painted") && $(staticOnly?"#paper-still":"#paper-cover").hasAttribute("src")) return;
    for (const image of voyage.querySelectorAll(".horizon, .cloud-bank img")) reveal(image);
    if (!staticOnly) for (const image of voyage.querySelectorAll(".weather")) reveal(image);
    if (staticOnly) reveal($("#paper-still"));
    else if (!draw) reveal($("#paper-cover"));
    voyage.classList.add("painted");
  }
  // The scrolling length changes when the user pauses or the GPU goes away.
  // Keep the current spread (or the offset into the following chapter) in view.
  function keepPlace(y) {
    if (!view) return invalidate();
    const before=view;
    const at=y-before.top;
    measure();
    if (at>=-1 && Math.abs(before.range-view.range)>1) {
      const after=at>=before.range+1;
      if (!after && before.range>1) savedPose=clamp(at/before.range);
      const offset=after ? view.range+at-before.range : (view.range>1?view.range*savedPose:0);
      window.scrollTo({top:view.top+offset,behavior:"instant"});
    }
    schedule();
  }
  function fallback(reason) {
    const y=scrollY;
    failed=true;
    voyage.dataset.book=reason==="context"?"context":"fallback";
    voyage.classList.remove("frozen");
    if (previous>=0) savedPose=previous;
    unfold.hidden=true;
    cancelPlay();
    backdrop(true);
    keepPlace(y);
  }
  function ready() {
    const y=scrollY;
    failed=false;
    drawn=null;
    voyage.dataset.book="ready";
    unfold.hidden=still();
    keepPlace(y);
  }
  let bookScript;
  function loadBook() {
    if (window.createChronicleBook) return Promise.resolve();
    return bookScript ??= new Promise((ok,no)=>{
      const script=document.createElement("script");
      script.src=asset("book.js");
      script.onload=ok;
      script.onerror=no;
      document.head.append(script);
    });
  }
  function prepare() {
    if (loading || still() || economy || !voyage) return loading;
    backdrop(false);
    let timeout;
    const deadline=new Promise((_,reject)=>{timeout=setTimeout(reject,10000);});
    const renderer=loadBook().then(()=>window.createChronicleBook(canvas,asset,fallback,ready));
    loading=Promise.race([renderer,deadline])
      .then(render=>{ draw=render; ready(); })
      .catch(()=>fallback("fallback"))
      .finally(()=>clearTimeout(timeout));
    return loading;
  }

  let coverPlay=false;
  function cancelPlay() {
    coverPlay=false;
    if (!journey) return;
    journey=null;
    unfold.classList.remove("playing");
    previous=-1;
    schedule();
  }
  // A full read has time to rest on each illustration. Direct page jumps
  // accelerate only the travel between spreads and always finish at rest.
  function travel(begin,end,entry,duration,read=false) {
    journey={start:performance.now(),from:scrollY,begin,end,entry,duration,read};
    unfold.classList.add("playing");
    schedule();
  }
  function play() {
    if (journey) return cancelPlay();
    if (!draw || failed || still()) return;
    measure();
    const at=clamp((scrollY-view.top)/view.range);
    const reset=at>.953;
    const begin=reset?0:at;
    travel(begin,1,reset?780:scrollY<view.top-1?630:0,Math.max(760,(1-begin)*9560),true);
  }
  function advance(now) {
    const {start,from,begin,end,entry,duration,read}=journey;
    const elapsed=now-start;
    const distance=clamp((elapsed-entry)/duration);
    const progress=read ? distance : fade(0,1,distance);
    const y=elapsed<entry?from+(view.top-from)*fade(0,entry,elapsed):
      view.top+view.range*(begin+(end-begin)*progress);
    window.scrollTo({top:y,behavior:"instant"});
    if (distance>=1) cancelPlay();
  }
  function choosePage(i) {
    cancelPlay();
    measure();
    const dest=stops[i];
    if (still() || failed || economy) {
      voyage.classList.remove("frozen");
      savedPose=dest;
      stillIndex=i;
      drawn=null;
      pose(dest);
      return;
    }
    if (!draw) return;
    const at=clamp((scrollY-view.top)/view.range);
    if (Math.abs(at-dest)>.002) {
      travel(at,dest,0,Math.min(3050,Math.max(420,Math.abs(at-dest)*(at<.41?7800:5450))));
    }
  }
  leaves.forEach((button,i)=>{
    button.addEventListener("click",()=>choosePage(i));
    button.addEventListener("keydown",e=>{
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const dest=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:leaves.length-1})[e.key];
      if (!Number.isInteger(dest)) return;
      e.preventDefault();
      const index=Math.min(leaves.length-1,Math.max(0,dest));
      leaves[index].focus({preventScroll:true});
      choosePage(index);
    });
  });
  if (leaves.length) $(".leaf-index").hidden=false;
  // The book is also a physical surface. A vertical touch remains page scroll,
  // a deliberate sideways pull turns the leaves, and a tap plays or pauses.
  let hand=null;
  function turnTo(fraction) {
    const p=clamp(fraction);
    window.scrollTo({top:view.top+p*view.range,behavior:"instant"});
    active=p;
    schedule();
  }
  function release() {
    if (!hand) return;
    const id=hand.id;
    hand=null;
    canvas.classList.remove("turning");
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  canvas?.addEventListener("pointerdown",e=>{
    if (!e.isPrimary) return release();
    if (e.button!==0 || !draw || failed || still() || inactive()) return;
    if (dirty) measure();
    hand={id:e.pointerId, x:e.clientX, y:e.clientY, playing:!!journey?.read,
      start:clamp((scrollY-view.top)/view.range), since:performance.now()};
    canvas.setPointerCapture(e.pointerId);
    cancelPlay();
  });
  canvas?.addEventListener("pointermove",e=>{
    if (hand?.id!==e.pointerId) return;
    const dx=hand.x-e.clientX, dy=hand.y-e.clientY;
    if (!hand.drag) {
      if (Math.hypot(dx,dy)<8) return;
      if (Math.abs(dx)<Math.abs(dy)*1.12) return release();
      hand.drag=true;
      canvas.classList.add("turning");
    }
    const extent=Math.min(view.w*.68,view.h*.96);
    const step=hand.start<.44 || (dx<0 && hand.start<.57) ? .49:.275;
    hand.pull=dx;
    turnTo(hand.start+dx*step/extent);
  });
  canvas?.addEventListener("pointerup",e=>{
    if (hand?.id!==e.pointerId) return;
    const tap=!hand.drag && !hand.playing && performance.now()-hand.since<600;
    const {start,pull}=hand;
    release();
    if (tap) {
      if (start>=.41 && start<.94) choosePage(start<.61?1:2);
      else play();
    } else if (Math.abs(pull)>32) {
      const at=clamp((scrollY-view.top)/view.range);
      const positions=[0,...stops];
      const dest=pull>0 ? positions.find(v=>v>start+.065)??1 : positions.filter(v=>v<start-.065).pop()??0;
      const end=pull>0?Math.max(at,dest):Math.min(at,dest);
      if (Math.abs(end-at)>.002) travel(at,end,0,Math.max(195,Math.abs(end-at)*2450));
    }
  });
  for (const type of ["pointercancel","lostpointercapture"]) canvas?.addEventListener(type,release);
  window.addEventListener("blur",release);
  unfold?.addEventListener("keydown",e=>{
    if (e.altKey || e.metaKey || e.ctrlKey || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    cancelPlay();
    turnTo((scrollY-view.top)/view.range+(e.key==="ArrowRight" ? .17 : -.17));
  });
  unfold?.addEventListener("click",play);
  if (!campaign) $(".scroll").addEventListener("click",event=>{
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.button>0 ||
        still() || failed || navigator.connection?.saveData) return;
    event.preventDefault();
    coverPlay=true;
    const here=scrollY;
    const loaded=prepare();
    // Start moving immediately. The user can take control while artwork loads.
    voyage.scrollIntoView({block:"start",behavior:"smooth"});
    Promise.all([loaded,new Promise(ok=>setTimeout(ok,710))]).then(()=>{
      if (!coverPlay || !draw || failed || inactive() || still()) return;
      coverPlay=false;
      if (scrollY>=here && Math.abs(scrollY-view.top)<90) {
        unfold.focus({preventScroll:true});
        play();
      }
    });
  });
  for (const type of ["wheel","touchstart","keydown","pointerdown"]) {
    window.addEventListener(type,event=>{
      if (event.target instanceof Element && unfold?.contains(event.target) && type!=="wheel" && type!=="keydown") return;
      if (type==="keydown" && event.target?.closest?.(".leaf-index") && ["Home","End","ArrowLeft","ArrowRight"].includes(event.key)) return;
      if (type==="keydown" && event.target===unfold && (event.key===" " || event.key==="Enter")) return;
      cancelPlay();
    },{passive:true});
  }
  const weather=[$(".corridor"),$(".archive")];
  const landscapes=["harbor","corridor-still","archive-still"];
  function pose(p) {
    if (drawn && Math.abs(p-drawn.p)<.0001 && Math.abs(look-drawn.look)<.002 && drawn.active===!!journey) return;
    drawn={p,look,active:!!journey};
    const open=clamp(p/.435);
    const first=clamp((p-.51)/.18), second=clamp((p-.765)/.19);
    const turn=second>0 ? {from:1,to:2,t:second} : {from:0,to:1,t:first};
    const index=turn.t<.5 ? turn.from:turn.to;
    const phase=open<.32 ? 0 : open<.754 ? 1 : 2+index;
    const moving=draw && !failed && !still();
    const scene=$(".scenery");
    let beacon=0;
    if (moving) {
      const coords=draw(open,look,view.w,view.h,turn);
      if (!coords) return;
      beam.style.left=coords[0]+"%";
      beam.style.top=coords[1]+"%";
      beacon=fade(.78,.944,open)*fade(.79,.97,coords[2]);
      const label=journey?"一時停止":p>.953?"もう一度見る":p>.045?"続きをめくる":"本をひらく";
      if (unfold.lastElementChild.textContent!==label) unfold.lastElementChild.textContent=label;
      if (previous>=0 && Math.abs(p-previous)<.12) {
        const crossed=at=>(previous<at)!==(p<at);
        if (crossed(.052) || crossed(.571) || crossed(.827)) cue("call",swish);
        if (crossed(.235)) cue("glass");
        if (crossed(.376) || crossed(.668) || crossed(.932)) cue("reply");
      }
      previous=p;
    } else if (open>0) {
      const image=$("#paper-still");
      const url=asset("img/voyage/"+landscapes[index]+".webp");
      if (image.getAttribute("src")!==url) image.src=url;
      if (index>0) reveal(weather[index-1]);
    }
    const dawn=fade(.26,.91,open);
    const wind=fade(.28,.7,first), rain=fade(.28,.71,second);
    const flare=fade(.33,.56,open)*(1-fade(.61,.86,open))+.24*Math.sin(Math.PI*turn.t);
    set(scene,"day",dawn.toFixed(3));
    set(scene,"ray",beacon.toFixed(3));
    set(scene,"flare",flare.toFixed(3));
    set(scene,"wind",(wind-rain).toFixed(3));
    set(scene,"rain",rain.toFixed(3));
    move($(".horizon"),look*-12,0,1.15-.11*dawn);
    move(cloud,look*26,0,1+.52*dawn);
    if (Number(stage.dataset.phase)!==phase) {
      stage.dataset.phase=phase;
      $(".caption small").textContent=["Prologue","Chapter I","Chapter II"][index];
      captions.forEach((line,i)=>{
        line.classList.toggle("current",i===phase);
        line.setAttribute("aria-hidden",String(i!==phase));
      });
    }
    voyage.dataset.pose=Math.round(p*1000);
    if (Number(voyage.dataset.chapter)!==index+1) {
      voyage.dataset.chapter=index+1;
      leaves.forEach((leaf,i)=>leaf.setAttribute("aria-pressed",String(i===index)));
    }
    for (let i=0;i<flights.length;i++) {
      const gust=open<1?open:turn.t;
      const t=clamp((gust-.26-(i*7%16)*.019)/.49);
      const leaf=flights[i];
      const a=(i%2?1:-1);
      const x=a*(Math.sin(t*3.1+i)*.13+t*(.34+.065*(i%4)));
      const y=.22-t*(.71+.19*Math.sin(i*9));
      leaf.style.opacity=((open===1 ? .66:.98)*fade(0,.26,t)*(1-fade(.74,1,t))).toFixed(3);
      if (t>0 && t<1) leaf.style.transform="translate3d("+Math.round(x*view.w)+"px,"+Math.round(y*view.h)+"px,0) rotate("+(i*41+a*193*t)+"deg) rotateX("+(75*Math.sin(i+8*t))+"deg) scale("+(.16+1.33*t*t)+")";
    }
  }

  function paint(now) {
    next=0;
    if (inactive()) return;
    if (dirty) measure();
    if (journey) advance(now);
    const y=lastY=scrollY;
    const noMotion=still();
    const a=fade(0,.88,y/view.hero);
    const progress=clamp((y-view.top)/view.range);
    const inSky=y<view.hero;
    const inBook=view.top-y<view.viewport && view.top+view.range+view.viewport>y;
    const read=clamp(y/view.limit);
    thread.style.transform="scaleX("+read+")";
    dial.setAttribute("stroke-dashoffset",(100-100*read).toFixed(1));
    const nearBook=view.top-y<2*view.viewport && y<view.top+view.range+1.3*view.viewport;
    const showBook=view.top-y<view.viewport*.70 || y>0 || journey;
    if (nearBook && showBook) {
      if (noMotion || failed || economy) { if (!voyage.classList.contains("frozen")) backdrop(true); }
      else prepare();
    }
    hero.classList.toggle("behind",y>=view.hero-(innerHeight-view.viewport)-1);
    voyage?.classList.toggle("in-frame",inBook);
    const dt=now-lastTime;
    lastTime=now;
    const ease=1-Math.exp(-Math.min(48,dt || 16)/115);
    if (!noMotion && (inSky || inBook)) {
      look+=(aim-look)*ease;
      pitch+=(tilt-pitch)*ease;
      if (Math.abs(look-aim)>.003 || Math.abs(pitch-tilt)>.003) schedule();
    }
    if (inSky || live) {
      passage(y);
      if (noMotion) {
        sky.style.removeProperty("transform");
        hero.style.removeProperty("--distance");
      } else {
        move(sky,look*-6,(y*.32+pitch*-4),1.015+a*.37);
        set(hero,"distance",a.toFixed(4));
      }
      live=inSky;
    }
    if (inBook) {
      if (noMotion || failed || economy || !draw) {
        if (!voyage.classList.contains("frozen")) pose(noMotion || failed || economy ? stops[stillIndex] : 0);
      }
      else {
        // Ease short trackpad steps, but never chase a long anchor jump.
        const from=active??progress;
        const diff=progress-from;
        const current=journey || Math.abs(diff)>.24 || Math.abs(diff)<.00055
          ?progress:from+diff*(1-Math.exp(-Math.min(50,dt)/53));
        pose(current);
        active=current;
        if (current!==progress) schedule();
      }
    } else {
      previous=-1;
      active=null;
    }

    for (const entry of view.chapters) {
      const {el,top,height}=entry;
      const near=top-y<view.viewport && top+height-y>0;
      if (near!==entry.near) {
        el.classList.toggle("in-frame",near);
        entry.near=near;
      }
      if (!near) continue;
      const v=Math.min(view.viewport,height);
      const distance=top-y;
      const entering=1-fade(0,v*.75,view.viewport-distance);
      const leaving=1-fade(0,v*.52,height+distance);
      set(el,"enter",noMotion?"0":entering.toFixed(3));
      set(el,"travel",noMotion?"0":((distance-.5*view.viewport+.5*height)/(.5*view.viewport+.5*height)).toFixed(3));
      set(el,"leave",noMotion?"0":leaving.toFixed(3));
    }
    if (journey) schedule();
  }

  function status(event) {
    const stop=still();
    const title=stop?"演出を再開":"演出を一時停止";
    master.title=title;
    master.setAttribute("aria-label",title);
    master.setAttribute("aria-pressed",String(stop));
    toggle.textContent=title;
    toggle.title=title;
    toggle.setAttribute("aria-pressed",String(stop));
    if (unfold) unfold.hidden=!draw || failed || stop;
    const freeze=stop && !!draw && !failed && !reduce.matches && active!==null;
    voyage?.classList.toggle("frozen",freeze);
    if (stop) {
      stillIndex=(Number(voyage?.dataset.chapter)||1)-1;
      release();
      cancelPlay();
      stopSounds();
      clearLight();
      look=aim=pitch=tilt=0;
      sky.style.removeProperty("transform");
      hero.style.removeProperty("--distance");
      for (const el of chapters) {
        el.style.removeProperty("--enter");
        el.style.removeProperty("--travel");
        el.style.removeProperty("--leave");
      }
    }
    keepPlace(event?.detail?.y ?? lastY);
  }
  master.addEventListener("click",()=>motion.click());
  toggle.addEventListener("click",()=>motion.click());
  if (economy && voyage) voyage.dataset.book="economy";
  new IntersectionObserver(([entry],observer)=>{
    if (!entry.isIntersecting) return;
    entry.target.classList.add("painted");
    observer.disconnect();
  },{rootMargin:"520px 0px"}).observe($("footer"));
  document.addEventListener("lantern-motion",status);
  reduce.addEventListener("change",status);
  for (const type of ["visibilitychange","lantern-dialog"]) {
    document.addEventListener(type,()=>{
      if (inactive()) { cancelPlay(); stopSounds(); }
      else invalidate();
    });
  }
  $("#cinema").addEventListener("close",invalidate);
  $("#movie").addEventListener("click",()=>{cancelPlay();stopSounds();});
  window.addEventListener("pagehide",()=>{ cancelPlay(); stopSounds(); });
  window.addEventListener("pageshow",invalidate);
  window.addEventListener("resize",invalidate);
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("pointermove",event=>{
    if (hand?.drag || event.pointerType!=="mouse" || still() || inactive()) return;
    aim=event.clientX/innerWidth*2-1;
    tilt=event.clientY/innerHeight*2-1;
    if (view && scrollY<view.top+view.range+view.viewport) schedule();
  },{passive:true});
  const measureChanges=new ResizeObserver(invalidate);
  for (const el of [document.body,header,hero,voyage,space,...chapters]) if (el) measureChanges.observe(el);
  // A second copy of the same paper mechanism lives beside the biographies.
  // Observe only this canvas, and allocate it only when the cast is nearby.
  function castBook() {
    const host=$(".portrait"), sheet=$("#cast-pages");
    if (!host || !sheet || economy) return;
    const ids=host.dataset.leaves.split(" ");
    let frame=0,render,pending,near=false,visible=false,lost=false;
    let current=0,selection=0,flip,played=false;
    const show=state=>host.dataset.volume=state;
    const clear=()=>{
      cancelAnimationFrame(frame);
      frame=0;
      flip=null;
      current=selection;
    };
    function paintCast(now) {
      frame=0;
      if (!render || lost || !visible || inactive() || still()) return;
      const w=sheet.clientWidth,h=sheet.clientHeight;
      if (!w || !h) return;
      let scene={from:current,to:current};
      if (flip) {
        const t=clamp((now-flip.start)/flip.duration);
        if (flip.intro) {
          scene.entry=fade(.045,.92,t);
        } else {
          scene=flip.forward ? {from:current,to:flip.to,t} : {from:flip.to,to:current,t:1-t};
          if (!flip.spark && t>.82 && t<1) {
            burst(host,"50%","53%",12);
            flip.spark=true;
          }
        }
        if (t>=1) { current=flip.to; flip=null; }
        else frame=requestAnimationFrame(paintCast);
      }
      const drawn=render(1,0,w,h,scene);
      if (drawn) show("ready");
      sheet.dataset.page=String(current+1);
      sheet.dataset.turn=flip?String(Math.round((scene.t??scene.entry)*1000)):"rest";
    }
    function refresh() {
      if (still() || lost) { clear(); show("still"); return; }
      if (!near || inactive()) { clear(); return; }
      if (!pending) {
        pending=loadBook().then(()=>window.createChronicleBook(sheet,asset,
          ()=>{lost=true;refresh();},()=>{lost=false;refresh();},ids))
          .then(fn=>{render=fn;refresh();}).catch(()=>{lost=true;refresh();});
      }
      if (!render || !visible) return;
      if (!played) {
        played=true;
        flip={intro:true,to:selection,duration:770,start:performance.now()};
      }
      if (!frame) frame=requestAnimationFrame(paintCast);
    }
    new IntersectionObserver(([entry])=>{
      near=entry.isIntersecting;
      refresh();
    },{rootMargin:"430px 0px"}).observe(sheet);
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting && entry.intersectionRatio>.045;
      if (!visible) clear();
      refresh();
    },{threshold:[0,.05,.2]}).observe(sheet);
    new ResizeObserver(refresh).observe(sheet);
    document.addEventListener("lantern-portrait",({detail})=>{
      selection=detail.to;
      if (still() || !visible || !render || lost) { clear(); refresh(); return; }
      const now=performance.now();
      const forward=detail.direction>0;
      // Reverse the very same frame when a reader changes their mind.
      const t=flip ? clamp((now-flip.start)/flip.duration):1;
      if (flip && !flip.intro && selection===current) {
        const prior=flip.to;
        flip={to:selection,start:now-(1-t)*flip.duration,duration:flip.duration,forward:!flip.forward};
        current=prior;
      } else if (flip && !flip.intro && t<.55) {
        flip.to=selection;
      } else {
        if (flip) current=flip.to;
        flip={to:selection,forward,start:now,duration:1180};
      }
      cue("call",swish);
      refresh();
    });
    for (const e of ["lantern-dialog","lantern-motion","visibilitychange"]) document.addEventListener(e,refresh);
    reduce.addEventListener("change",refresh);
    window.addEventListener("pageshow",refresh);
    window.addEventListener("pagehide",clear);
  }
  castBook();

  // Each illustration has its own crop. Keep the static picture as the loading
  // and error state. Its media queries also work with embedded data URLs.
  function animateCover() {
    const picture = sky.querySelector(".sky");
    const poster = picture.querySelector("img");
    const variants = [...picture.querySelectorAll("[data-rig]")].map(el => ({
      name: el.dataset.rig,
      query: el.media ? matchMedia(el.media) : null
    }));
    const connection = navigator.connection;
    let rig, inView = false, leaving = false, rejected = "";
    let loaded = document.readyState === "complete";
    if (!window.LanternArtwork) return;

    function discard() {
      rig?.dispose();
      rig = null;
    }

    function sync() {
      const name = variants.find(v => !v.query || v.query.matches)?.name;
      if (!name || reduce.matches || connection?.saveData ||
          ["slow-2g", "2g"].includes(connection?.effectiveType)) return discard();
      if (rig && rig.art !== name) discard();
      if (!loaded || !inView || still() || inactive() || leaving || rejected === name) {
        rig?.pause();
        return;
      }
      if (!poster.complete || !poster.naturalWidth) return;
      rig ||= window.LanternArtwork.mount(picture, name, asset, () => {
        rejected = name;
        discard();
      });
      rig.play();
    }

    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .08;
      sync();
    }, {threshold: .08}).observe(picture);
    const dialogs = new MutationObserver(sync);
    for (const dialog of document.querySelectorAll("dialog")) {
      dialogs.observe(dialog, {attributes: true, attributeFilter: ["open"]});
    }
    for (const {query} of variants) query?.addEventListener("change", sync);
    poster.addEventListener("load", sync);
    reduce.addEventListener("change", sync);
    connection?.addEventListener?.("change", sync);
    document.addEventListener("lantern-motion", () => { rejected = ""; sync(); });
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("load", () => { loaded = true; sync(); }, {once: true});
    window.addEventListener("pageshow", () => { leaving = false; sync(); });
    window.addEventListener("pagehide", () => { leaving = true; sync(); });
  }

  animateCover();
  status();
})();
