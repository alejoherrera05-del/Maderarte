// El desplazamiento de página sigue siendo nativo. La posición del visitante
// controla las ilustraciones, y los gestos horizontales controlan la ruleta.
const Showroom = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const scrollMode = () => reduced.matches ? "instant" : "smooth";
  const ease = x => x * x * (3 - 2 * x);

  function revealProducts(grid){
    if(!grid || reduced.matches || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      let order = 0;
      for(const entry of entries){
        if(!entry.isIntersecting) continue;
        const card = entry.target;
        observer.unobserve(card);
        card.style.setProperty("--enter-delay", Math.min(order++, 2) * 75 + "ms");
        card.classList.remove("waiting");
      }
    }, {rootMargin:"0px 0px -4% 0px"});
    grid.querySelectorAll(".design").forEach(card => {
      card.classList.add("waiting");
      observer.observe(card);
    });
    return observer;
  }

  // El único dato público de configuración es la URL del despliegue de Apps Script.
  // Mientras esté vacía se conserva el carrusel editorial incluido en la página.
  function connectReviews(section, render){
    const url = section.dataset.reviewsUrl;
    if(!url || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return;
    let near = false, updating = false, next = 0, timer, previous = null;
    render([]);
    async function sync(){
      clearTimeout(timer);
      if(!near || updating || document.hidden) return;
      if(Date.now() < next){
        timer = setTimeout(sync,next - Date.now());
        return;
      }
      updating = true;
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),10000);
      try{
        const response = await fetch(url,{
          credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",signal:controller.signal
        });
        if(!response.ok) throw new Error();
        const {reviews} = await response.json();
        if(!Array.isArray(reviews)) throw new Error();
        const items = reviews.filter(r=>r && [4,5].includes(r.rating) &&
          typeof r.author==="string" && r.author.trim() && typeof r.text==="string" && r.text.trim()).slice(0,12);
        const snapshot = JSON.stringify(items);
        if(previous!==snapshot) render(items);
        previous = snapshot;
        next = Date.now()+15*60*1000;
      }catch{
        // Al desconectar la fuente, no retener una reseña que pudieron retirar.
        if(previous!==null) render([]);
        previous = null;
        next = Date.now()+60000;
      }finally{
        clearTimeout(timeout);
        updating = false;
        sync();
      }
    }
    new IntersectionObserver(([entry])=>{
      near = entry.isIntersecting;
      sync();
    },{rootMargin:"850px 0px"}).observe(section);
    document.addEventListener("visibilitychange",sync);
  }

  function reviewCard({author,rating,text}){
    const card = document.createElement("figure");
    const stars = document.createElement("span");
    stars.className = "review-stars";
    stars.setAttribute("role","img");
    stars.setAttribute("aria-label",rating+" de 5 estrellas");
    stars.textContent = "★".repeat(rating);
    if(rating===4){
      const empty = document.createElement("span");
      empty.textContent = "☆";
      stars.append(empty);
    }
    const quote = document.createElement("blockquote");
    quote.dir = "auto";
    quote.textContent = "“"+text+"”";
    const signature = document.createElement("figcaption");
    signature.dir = "auto";
    signature.textContent = author;
    card.append(stars,quote,signature);
    return card;
  }

  function initReviews(){
    const rail = document.querySelector(".reviews-track");
    if(!rail) return;
    let reviews = [...rail.querySelectorAll("figure")];
    const section = rail.closest("section");
    const page = document.querySelector(".review-position");
    const play = section.querySelector(".review-play");
    const progress = play.querySelector(".time-left");
    let active = 0, paused = reduced.matches, inView = false, reading = false;
    let timer, clock, gesture = null;
    const actions = section.querySelector(".review-actions");
    const expand = document.createElement("button");
    expand.type = "button";
    expand.className = "review-expand";
    expand.textContent = "Leer reseña completa";
    expand.hidden = true;
    rail.after(expand);
    let detail;
    function measure(){
      const quote = reviews[active]?.querySelector("blockquote");
      const clipped = q=>q.scrollHeight > q.clientHeight+1;
      // Reservar la misma altura en todas las tarjetas al tener citas extensas.
      expand.hidden = ![...rail.querySelectorAll("blockquote")].some(clipped);
      expand.style.visibility = quote && clipped(quote) ? "visible" : "hidden";
    }
    expand.addEventListener("click",()=>{
      if(!reviews[active]) return;
      detail = document.createElement("dialog");
      detail.className = "review-detail";
      detail.setAttribute("aria-label","Reseña completa");
      const close = document.createElement("button");
      close.textContent = "Cerrar";
      close.className = "review-expand";
      close.addEventListener("click",()=>detail.close());
      detail.addEventListener("close",()=>{
        detail.remove();
        detail = null;
        schedule();
      });
      const fullReview = reviews[active].cloneNode(true);
      fullReview.tabIndex = 0;
      detail.append(fullReview,close);
      document.body.append(detail);
      detail.showModal();
      schedule();
    });
    if("ResizeObserver" in window) new ResizeObserver(measure).observe(rail);
    expand.addEventListener("focus",schedule);
    expand.addEventListener("blur",schedule);
    function schedule(){
      clearTimeout(timer);
      clock?.cancel();
      play.setAttribute("aria-label", paused ? "Reproducir reseñas" : "Pausar reseñas");
      play.classList.toggle("is-paused", paused);
      if(paused || !inView || reading || document.hidden || detail || reviews.length<2 || document.activeElement===expand) return;
      const duration = clamp(reviews[active].querySelector("blockquote").textContent.length*60,7200,16500);
      if(!reduced.matches) clock = progress.animate?.([{strokeDashoffset:1},{strokeDashoffset:0}],{duration,fill:"forwards"});
      timer = setTimeout(()=>step(1),duration);
    }
    function step(delta,manual=false){
      if(!reviews.length) return;
      active = (active + delta + reviews.length)%reviews.length;
      rail.setAttribute("aria-live",manual ? "polite" : "off");
      for(const [i,review] of reviews.entries()){
        review.setAttribute("aria-hidden",String(active!==i));
      }
      const current = reviews[active];
      page.textContent = (active+1)+" de "+reviews.length;
      measure();
      if(delta && !reduced.matches && current.animate){
        current.getAnimations().forEach(a=>a.cancel());
        current.animate([{opacity:0, transform:"translateX("+delta*20+"px)"},{opacity:1, transform:"none"}],
          {duration:560,easing:"cubic-bezier(.17,.8,.27,1)"});
      }
      schedule();
    }
    step(0);
    connectReviews(section,items=>{
      const keep = reviews[active]?.textContent;
      reviews = items.map(reviewCard);
      rail.replaceChildren(...reviews);
      rail.hidden = !reviews.length;
      actions.hidden = reviews.length<2;
      active = Math.max(0,reviews.findIndex(card=>card.textContent===keep));
      if(reviews.length) step(0);
      else { measure(); schedule(); }
    });
    section.querySelector("[data-review-prev]").addEventListener("click",()=>step(-1,true));
    section.querySelector("[data-review-next]").addEventListener("click",()=>step(1,true));
    play.addEventListener("click",()=>{paused=!paused; schedule()});
    section.addEventListener("keydown",event=>{
      if(!["ArrowLeft","ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      step(event.key==="ArrowLeft"?-1:1,true);
    });
    rail.addEventListener("pointerdown",e=>{
      if(!e.isPrimary || e.button!==0) return;
      gesture={x:e.clientX,y:e.clientY,id:e.pointerId};
      rail.setPointerCapture(e.pointerId);
      reading=true;
      schedule();
    });
    function finish(e){
      if(!gesture || e.pointerId!==gesture.id) return;
      const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
      gesture=null;
      reading=false;
      if(e.type==="pointerup" && Math.abs(dx)>40 && Math.abs(dx)>Math.abs(dy)*1.3){
        step(dx<0?1:-1,true);
      }else schedule();
    }
    ["pointercancel","pointerup","lostpointercapture"].forEach(type=>rail.addEventListener(type,finish));
    document.addEventListener("visibilitychange",schedule);
    reduced.addEventListener("change",()=>{paused=reduced.matches; schedule()});
    new IntersectionObserver(([entry])=>{
      const visible=entry.isIntersecting && entry.intersectionRatio>=.45;
      if(inView!==visible){ inView=visible; schedule(); }
    },{threshold:[0,.45]}).observe(rail);
  }

  function initTour({hero, header, navLinks, category, onSelect}){
    initReviews();
    const tour = document.getElementById("proceso");
    const wheel = document.getElementById("colecciones");
    const catalog = document.getElementById("catalogo");
    const slides = [...document.querySelectorAll(".tour-slide")];
    const controls = [...document.querySelectorAll(".tour-steps button")];
    const media = hero?.querySelector(".hero-media");
    const copy = hero?.querySelector(".hero-content");
    const mobile = matchMedia("(max-width:740px)");
    const compact = matchMedia("(max-height:530px)");
    const stage = wheel && setupWheel(wheel, category, onSelect, () => visit(catalog));
    const routes = {"/":"inicio", "/proceso/":"proceso", "/catalogo/":"colecciones", "/historia/":"historia", "/contacto/":"contacto"};
    const sections = Object.entries(routes).map(([path,id])=>[path, document.getElementById(id)]).filter(([,el])=>el);
    let frame = 0, active = -1, lastPath = "", bar = header.offsetHeight;
    const sticky = tour?.querySelector(".tour-sticky");
    const content = sticky?.querySelector(".tour-content");

    function visit(section){
      if(!section) return;
      section.scrollIntoView({block:"start",behavior:scrollMode()});
      section.tabIndex = -1;
      section.focus({preventScroll:true});
    }
    function chooseStep(i){
      if(!tour.classList.contains("pinned")){
        visit(slides[i]);
        return;
      }
      const top = window.scrollY + tour.getBoundingClientRect().top - bar;
      const distance = tour.offsetHeight - sticky.offsetHeight;
      window.scrollTo({top:top + distance * i / (slides.length - 1),behavior:scrollMode()});
    }
    controls.forEach((btn,i)=>btn.addEventListener("click",()=>chooseStep(i)));

    function draw(){
      frame = 0;
      const vh = window.innerHeight;
      const line = bar + (vh - bar) * .4;
      let path = "/";
      if(hero){
        for(const [key, section] of sections){
          if(section.getBoundingClientRect().top <= line) path = key;
        }
        if(window.scrollY + vh >= document.documentElement.scrollHeight - 3) path = "/contacto/";
      }
      const cover = hero?.getBoundingClientRect();
      const bounds = tour?.getBoundingClientRect();
      const rooms = wheel?.getBoundingClientRect();
      if(hero && lastPath !== path){
        lastPath = path;
        navLinks.forEach(link => {
          if(link.pathname === path) link.setAttribute("aria-current","page");
          else link.removeAttribute("aria-current");
        });
      }
      if(cover && cover.bottom > -vh * .3 && !reduced.matches){
        const t = clamp(-cover.top / cover.height);
        media.style.transform = "translate3d(0," + (t * 14) + "%,0) scale(" + (1 + t * .06) + ")";
        copy.style.opacity = String(1 - ease(clamp(t * 1.6)));
      }
      if(rooms && rooms.bottom > 0 && rooms.top < vh + 32){
        const progress = reduced.matches ? 1 : ease(clamp((vh - rooms.top) / ((vh - bar)*.67)));
        wheel.style.setProperty("--arrival",progress.toFixed(4));
      }
      if(!bounds || !tour.classList.contains("pinned") || bounds.bottom < 0 || bounds.top > vh + 50) return;
      const length = bounds.height - sticky.offsetHeight;
      const position = clamp((bar - bounds.top) / Math.max(1,length)) * (slides.length - 1);
      const entry = ease(clamp((vh - bounds.top) / ((vh - bar)*.87)));
      // Una pausa a mitad de gesto nunca deja dos textos superpuestos.
      const current = active >= 0 && Math.abs(position-active) < .54 ? active : Math.round(position);
      if(current !== active){
        const previous = active;
        const direction = current > previous ? 1 : -1;
        active = current;
        slides.forEach((slide,i)=>{
          slide.getAnimations?.().forEach(anim=>anim.cancel());
          slide.inert = i!==active;
          slide.setAttribute("aria-hidden",String(i!==active));
          slide.style.opacity = i===active ? "1" : "0";
          controls[i].setAttribute("aria-pressed",String(i===active));
          if(previous<0 || !slide.animate) return;
          if(i===previous){
            slide.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY("+(-20*direction)+"px)"}],
              {duration:175,easing:"ease-in"});
          }else if(i===active){
            slide.animate([{opacity:0,transform:"translateY("+(36*direction)+"px)"},{opacity:1,transform:"none"}],
              {delay:125,fill:"backwards",duration:540,easing:"cubic-bezier(.16,.78,.24,1)"});
          }
        });
      }
      const slide = slides[active];
      const delta = clamp(active-position,-.54,.54);
      const photo = slide.lastElementChild;
      slide.firstElementChild.style.transform = "translateY("+(delta*18+(1-entry)*48)+"px)";
      slide.style.opacity = String(entry);
      photo.style.transform = "translateY("+(delta*9+(1-entry)*8)+"%) rotate("+([0,-6,5][active]*delta)+"deg) scale("+(1-delta*.045-(1-entry)*.055)+")";
      if(active===0) photo.style.clipPath = "inset(0 0 0 "+((1-entry)*80)+"%)";
    }
    function requestDraw(){
      if(!frame) frame = requestAnimationFrame(draw);
    }
    function refresh(){
      bar = header.offsetHeight;
      let pin = !reduced.matches && !compact.matches;
      tour?.classList.toggle("pinned",pin);
      // Aumentar la letra o reducir la ventana no debe cortar la asesoría.
      if(pin && content && content.offsetHeight > sticky.clientHeight - 8){
        pin = false;
        tour.classList.remove("pinned");
      }
      active = -1;
      if(!pin){
        slides.forEach(slide=>{
          slide.getAnimations?.().forEach(anim=>anim.cancel());
          slide.inert = false;
          slide.removeAttribute("aria-hidden");
          slide.style.opacity = "";
          slide.firstElementChild.style.transform = "";
          slide.lastElementChild.style.cssText = "";
        });
      }
      if(reduced.matches && hero){
        media.style.transform = "";
        copy.style.opacity = "";
      }
      requestDraw();
    }
    if(hero || wheel || tour){
      refresh();
      if(tour && document.fonts) document.fonts.ready.then(refresh);
      window.addEventListener("scroll", requestDraw, {passive:true});
      window.addEventListener("resize",refresh,{passive:true});
      reduced.addEventListener("change",refresh);
      compact.addEventListener("change",refresh);
      mobile.addEventListener("change",refresh);
      window.addEventListener("pageshow",refresh);
    }
    if(hero){
      const links = [...navLinks, header.querySelector(".brand"), ...hero.querySelectorAll("a")];
      links.forEach(link=>link.addEventListener("click",event=>{
        if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
        const section = document.getElementById(routes[link.pathname]);
        if(!section) return;
        event.preventDefault();
        visit(section);
      }));
    }
    return stage;
  }

  function setupWheel(root, initial, onSelect, onExplore){
    const rooms = [
      ["salas","Salas"],
      ["comedores","Comedores"],
      ["alcobas","Alcobas"],
      ["sofacamas","Sofás cama"],
      ["junior","Junior"]
    ];
    const stage = root.querySelector("[data-stage-wheel]");
    const indicators = root.querySelector("[data-stage-indicators]");
    const label = root.querySelector(".room-text");
    const link = root.querySelector(".room-link");
    const prev = root.querySelector("[data-stage-prev]");
    const next = root.querySelector("[data-stage-next]");
    const n = rooms.length;
    const mod = v => ((v%n)+n)%n;
    const diff = (to, from) => mod(to-from+n/2)-n/2;
    const indexFor = id => rooms.findIndex(room => room[0]===id);
    const buttons = [], scenes = [];
    let position = Math.max(0,indexFor(initial)), target = position, velocity = 0;
    let shown = -1, frame = 0, last = 0, radius = 0, lift = 0;
    let pointer = null, blockClick = false, commit = false;
    function updateTitle(i){
      if(shown===i) return;
      const [id,name] = rooms[i];
      const first = shown === -1;
      shown = i;
      label.firstElementChild.textContent = name;
      link.href = "/catalogo/" + (id==="sofacamas"?"sofa-camas":id) + "/";
      link.setAttribute("aria-label","Ver colección " + name);
      if(!first && !reduced.matches){
        label.getAnimations().forEach(anim=>anim.cancel());
        label.animate([{opacity:.35, transform:"translateY(9px)"},{opacity:1, transform:"none"}],{duration:350,easing:"cubic-bezier(.2,.72,.25,1)"});
      }
      buttons.forEach((button,j)=>{
        button.setAttribute("aria-pressed", String(i===j));
        button.tabIndex = i===j ? 0 : -1;
      });
    }
    function render(){
      const i = mod(Math.round(position));
      updateTitle(i);
      scenes.forEach((el,j)=>{
        const d = diff(j,position);
        const theta = Math.sign(d)*Math.min(Math.abs(d),2)*Math.PI*.33;
        const depth = Math.cos(theta);
        const side = Math.sin(theta);
        const distance = Math.abs(d);
        const fade = 1-ease(clamp((distance-1.02)/.72));
        const opacity = (1-.27*(1-depth))*fade;
        const scale = 1-(1-depth)*.47;
        const x = radius * side;
        const y = -(1-depth) * lift;
        el.style.transform = "translate3d(calc(-50% + "+x.toFixed(2)+"px),"+y.toFixed(2)+"px,0) rotateY("+(-side*43).toFixed(2)+"deg) scale("+scale.toFixed(4)+")";
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = Math.round(30+depth*15);
        el.style.pointerEvents = distance<1.25 ? "auto":"none";
        el.setAttribute("aria-hidden",String(distance>=1.25));
        el.tabIndex = i===j ? 0:-1;
      });
    }
    function measure(){
      const width = stage.clientWidth;
      radius = width * clamp(.51 - (width-395)*.0006,.343,.55);
      lift = stage.clientHeight * .084;
      render();
    }

    // Resorte con amortiguación crítica. El tiempo real permite el mismo
    // frenado a 60 o 120 Hz. Solo se filtra el catálogo al terminar el giro.
    function settle(){
      position = mod(target);
      target = position;
      velocity = 0;
      render();
      if(commit) onSelect(rooms[shown][0]);
      commit = false;
    }
    function tick(now){
      frame = 0;
      const dt = clamp((now-last)/1000,0,.06);
      last = now;
      const delta = position-target, rate = 12.8;
      const c = velocity + rate*delta, damping = Math.exp(-rate*dt);
      position = target + (delta+c*dt)*damping;
      velocity = (velocity - rate*c*dt)*damping;
      if(Math.abs(position-target)<.001 && Math.abs(velocity)<.02) return settle();
      render();
      frame = requestAnimationFrame(tick);
    }
    function stop(){
      cancelAnimationFrame(frame);
      frame = 0;
      commit = false;
    }
    function turn(index,notify=true){
      stop();
      target = position + diff(Math.round(index),position);
      commit = notify;
      if(reduced.matches || Math.abs(position-target)<.001) return settle();
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function explore(){
      stop();
      target = Math.round(position);
      commit = true;
      settle();
      onExplore();
    }
    rooms.forEach(([id,name],i)=>{
      const scene = document.createElement("button");
      scene.className = "scene";
      scene.type = "button";
      scene.setAttribute("aria-label","Ver "+name);
      const img = document.createElement("img");
      img.src = "/icons/collections/stage-assets/"+id+"-arch-v3.png";
      img.alt = "";
      img.decoding = "async";
      img.draggable = false;
      img.fetchPriority = "low";
      scene.append(img);
      scene.addEventListener("click",event=>{
        if(blockClick && event.detail) return;
        if(i===shown) explore();
        else turn(i);
      });
      scenes.push(scene);
      stage.append(scene);
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label",name);
      button.title = name;
      button.textContent = String(i+1).padStart(2,"0");
      button.addEventListener("click",()=>turn(i));
      indicators.append(button);
      buttons.push(button);
    });
    prev.addEventListener("click",()=>turn(target-1));
    next.addEventListener("click",()=>turn(target+1));
    link.addEventListener("click",event=>{
      if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      explore();
    });
    root.addEventListener("keydown",event=>{
      const dest = {ArrowLeft:target-1,ArrowRight:target+1,Home:0,End:n-1}[event.key];
      if(dest===undefined || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      turn(dest);
      if(indicators.contains(event.target) || stage.contains(event.target)){
        buttons[mod(Math.round(dest))].focus({preventScroll:true});
      }
    });
    stage.addEventListener("pointerdown",event=>{
      if(!event.isPrimary || event.button!==0) return;
      blockClick = false;
      pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,time:event.timeStamp,prevX:event.clientX,drag:false};
    });
    stage.addEventListener("pointermove",event=>{
      if(!pointer || event.pointerId!==pointer.id) return;
      const dx=event.clientX-pointer.x, dy=event.clientY-pointer.y;
      if(!pointer.drag){
        if(Math.max(Math.abs(dx),Math.abs(dy))<7) return;
        if(Math.abs(dx)<Math.abs(dy)){ pointer=null; return; }
        stop();
        pointer.drag = blockClick = true;
        pointer.origin = position;
        stage.setPointerCapture(pointer.id);
        stage.classList.add("is-dragging");
      }
      const step = Math.max(132,radius*.94);
      const dt = Math.max(8,event.timeStamp-pointer.time);
      velocity = clamp((pointer.prevX-event.clientX)*1000/(step*dt),-5,5);
      position = pointer.origin-dx/step;
      pointer.time=event.timeStamp;
      pointer.prevX=event.clientX;
      if(!frame) frame=requestAnimationFrame(()=>{frame=0;render()});
    });
    function release(event){
      if(!pointer || event.pointerId!==pointer.id) return;
      const done = pointer;
      pointer=null;
      if(!done.drag) return;
      stage.classList.remove("is-dragging");
      if(stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      if(event.timeStamp-done.time>85 || event.type!=="pointerup") velocity=0;
      const distance = Math.abs(position-done.origin);
      const prediction = position + velocity*.075;
      const center = Math.round(done.origin);
      // Un gesto corto y rápido pasa una sola colección.
      const destination = distance < 1.4
        ? clamp(Math.round(prediction),center-1,center+1)
        : Math.round(position);
      turn(destination);
    }
    ["pointerup","pointercancel","lostpointercapture"].forEach(type=>stage.addEventListener(type,release));
    // El gesto vertical del trackpad siempre pertenece a la página.
    let travel = 0, lastWheel = 0, moved = false;
    stage.addEventListener("wheel",event=>{
      if(event.ctrlKey || pointer || Math.abs(event.deltaX) <= Math.abs(event.deltaY)*1.4) return;
      event.preventDefault();
      if(event.timeStamp-lastWheel>160){travel=0;moved=false;}
      lastWheel=event.timeStamp;
      travel+=event.deltaX * (event.deltaMode===1?16:1);
      if(!moved && Math.abs(travel)>34){
        moved=true;
        turn(target + Math.sign(travel));
      }
    },{passive:false});
    if("ResizeObserver" in window) new ResizeObserver(measure).observe(stage);
    else window.addEventListener("resize",measure);
    measure();
    return {
      choose(id,notify=true){
        const index=indexFor(id);
        if(index<0){stop(); turn(Math.round(position),false);return;}
        turn(index,notify);
      }
    };
  }
  return {initTour,revealProducts};
})();
