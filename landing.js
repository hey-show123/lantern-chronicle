(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const base = document.body.dataset.edition === "lp" ? "../" : "";
  const asset = path => window.lanternFiles?.[path] || (base + path);
  window.chronicleAsset = asset;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // A shared chapter link can be positioned before fonts, reward counts or
  // the hand-drawn illustrations have sized the preceding sections. Follow
  // those changes only for a fresh navigation, and yield on the first gesture.
  function locateChapter() {
    const html = document.documentElement;
    const chapter = document.getElementById(location.hash.slice(1));
    if (!chapter?.matches("main > section") || performance.getEntriesByType("navigation")[0]?.type === "back_forward") {
      html.classList.add("smooth");
      return;
    }
    const controller = new AbortController();
    const {signal} = controller;
    function align() {
      if (signal.aborted) return;
      const delta = chapter.getBoundingClientRect().top - $(".masthead").offsetHeight;
      if (Math.abs(delta) > 1) chapter.scrollIntoView({block:"start", behavior:"instant"});
    }
    const observer = new ResizeObserver(align);
    const deadline = setTimeout(finish, 12500);
    function finish() {
      controller.abort();
      observer.disconnect();
      clearTimeout(deadline);
      html.classList.add("smooth");
    }
    for (const event of ["pointerdown", "wheel", "touchstart", "keydown", "click", "hashchange", "pagehide"]) {
      window.addEventListener(event, finish, {signal, passive:true, capture:true});
    }
    window.addEventListener("load", align, {signal});
    document.querySelectorAll(".masthead, .hero, main > section").forEach(el => observer.observe(el));
    align();
  }
  locateChapter();

  const menu = $("#menu");
  const navigation = $("#navigation");
  const links = navigation.querySelectorAll("a");

  function setMenu(open) {
    menu.setAttribute("aria-expanded", String(open));
    navigation.classList.toggle("open", open);
  }
  menu.addEventListener("click", () => setMenu(!navigation.classList.contains("open")));
  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (!navigation.classList.contains("open")) return;
    // 狭い画面のメニューボタンは、DOMではリンクの後に並ぶ。
    if (event.key === "Tab" && !event.shiftKey && event.target === menu) {
      event.preventDefault();
      links[0].focus();
    } else if (event.key === "Escape") {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener("focusin", event => {
    if (!navigation.contains(event.target) && !menu.contains(event.target)) setMenu(false);
  });
  matchMedia("(max-width: 990px)").addEventListener("change", () => setMenu(false));
  const highlight = new IntersectionObserver(entries => {
    for (const item of entries) {
      const link = [...links].find(a => a.hash === "#" + item.target.id);
      if (item.isIntersecting) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }, {rootMargin: "-22% 0px -72%"});
  links.forEach(link => highlight.observe($(link.hash)));

  // Keep background scenes out of the initial request set, without delaying the video poster.
  const reveal = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      if (!target.hasAttribute("src")) target.src = target.dataset.scene;
      reveal.unobserve(target);
    }
  }, {rootMargin: "600px 0px"});
  for (const image of document.querySelectorAll("[data-scene]")) {
    if (!image.closest("#voyage")) reveal.observe(image);
  }

  const sky = $(".sky");
  const cover = sky.querySelector("img");
  function coverState() {
    if (!cover.complete) return;
    const ready = cover.naturalWidth > 0;
    sky.classList.toggle("painted", ready);
    sky.classList.toggle("missing", !ready);
    // A supported AVIF that fails in transit won't trigger picture's WebP fallback.
    if (!ready) {
      for (const item of sky.querySelectorAll('source[type="image/avif"]')) item.remove();
    }
  }
  cover.addEventListener("load", coverState);
  cover.addEventListener("error", coverState);
  coverState();

  const hero = $(".hero");
  const motion = $("#motion");
  const paused = () => reduce.matches || document.documentElement.classList.contains("still");
  function syncHeader() {
    $(".masthead").classList.toggle("scrolled", scrollY > 18);
  }
  syncHeader();
  window.addEventListener("scroll", syncHeader, { passive: true });
  window.addEventListener("pageshow", syncHeader);
  motion.addEventListener("click", () => {
    const y = scrollY;
    const disabled = document.documentElement.classList.toggle("still");
    motion.setAttribute("aria-pressed", String(disabled));
    motion.title = disabled ? "演出を再開" : "演出を一時停止";
    motion.setAttribute("aria-label",motion.title);
    document.dispatchEvent(new CustomEvent("lantern-motion", {detail:{y}}));
  });
  new IntersectionObserver(([entry]) => {
    hero.classList.toggle("away", !entry.isIntersecting);
  }).observe(hero);

  const sparks = $(".sparks");
  const points = [[5, 28], [28, 14], [41, 33], [49, 40], [78, 55], [87, 50], [44, 45], [51, 54],
    [58, 49], [67, 14], [7, 85], [83, 83], [30, 87], [74, 71], [46, 87], [14, 17], [38, 59], [95, 67],
    [41, 79], [57, 33], [94, 29], [49, 72], [64, 86], [4, 59], [21, 74], [87, 73], [73, 92]];
  points.forEach(([x, y], i) => {
    const mote = document.createElement("i");
    mote.className = "mote";
    mote.style.cssText = `--x:${x}%;--y:${y}%;--size:${8 + (i * 7) % 16}px;--period:${4 + i % 6}s;--offset:-${i * 1.37}s`;
    sparks.append(mote);
  });
  const music = $("#music");
  const sound = $("#sound");
  const cinema = $("#cinema");
  const pv = $("#pv");
  const turn = $("#turn");
  const play = $("#replay");
  turn.controls = false;
  let soundOn = false;
  let toastTimer;
  function notice(text) {
    $(".notice").textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $(".notice").textContent = ""; }, 4200);
  }
  function soundState(on) {
    soundOn = on;
    sound.setAttribute("aria-pressed", String(on));
    sound.setAttribute("aria-label", (on ? "Sound On" : "Sound Off") + "　BGMと効果音");
    sound.querySelector("b").textContent = on ? "On" : "Off";
  }
  function syncMusic() {
    if (!soundOn || cinema.open || document.hidden) return music.pause();
    music.volume = .32;
    music.play().catch(error => {
      if (error.name === "AbortError") return;
      soundState(false);
      notice("BGMを再生できませんでした。");
    });
  }
  sound.addEventListener("click", () => {
    soundState(!soundOn);
    syncMusic();
  });

  // 設定が読めない場合も、配布した動画で動く。単独プレビューには設定を埋め込む。
  let media = {
    video: {file: "img/chronicle.mp4", poster: "img/chronicle.webp"},
    turn: {file: "img/turn.mp4", poster: "img/world/preview.webp"}
  };
  let demoVisible = false;
  let demoWanted = false;
  let demoReady = false;
  const mediaConfig = location.protocol === "file:" || window.lanternMedia
    ? Promise.resolve(window.lanternMedia)
    : fetch(asset("media.json")).then(response => response.ok ? response.json() : null);
  const configured = mediaConfig.catch(() => null).then(settings => {
    if (settings?.video?.file && settings?.turn?.file) media = settings;
  });

  function prepareDemo() {
    if (demoReady) return;
    if (media.turn.poster) turn.poster = asset(media.turn.poster);
    turn.src = asset(media.turn.file);
    if (media.turn.alt) turn.setAttribute("aria-label", media.turn.alt);
    demoReady = true;
  }
  function drawControls() {
    const playing = !turn.paused;
    play.setAttribute("aria-pressed", String(playing));
    play.setAttribute("aria-label", playing ? "バトル映像を一時停止" : "バトル映像を再生");
    play.querySelector("img").hidden = playing;
    play.querySelector("span").hidden = !playing;
  }
  function syncDemo() {
    if (!demoWanted || !demoVisible || document.querySelector('dialog[open]') || document.hidden) return turn.pause();
    prepareDemo();
    turn.play().catch(error => {
      if (error.name === "AbortError") return;
      demoWanted = false;
      notice("バトル映像を再生できませんでした。");
    });
  }
  document.addEventListener("lantern-dialog", syncDemo);
  const minimumVisible = .2;
  new IntersectionObserver(([entry]) => {
    demoVisible = entry.isIntersecting && entry.intersectionRatio >= minimumVisible;
    if (demoVisible) configured.then(prepareDemo);
    syncDemo();
  }, {threshold: minimumVisible}).observe(turn);
  play.addEventListener("click", () => {
    demoWanted = turn.paused;
    if (turn.error) demoReady = false;
    syncDemo();
  });
  turn.addEventListener("play", drawControls);
  turn.addEventListener("pause", drawControls);
  turn.addEventListener("ended", () => { demoWanted = false; });

  // The timestamps and closed captions belong to this specific cut of the PV.
  const movie = $("#movie");
  const filmBody = $(".film-body");
  const filmIndex = $("#film-index");
  const filmRead = $("#film-read");
  const filmText = $("#film-text");
  const filmEnd = $("#film-end");
  const subtitles = $("#film-sounds");
  const scenes = [...filmIndex.querySelectorAll("[data-at]")];
  const times = scenes.map(scene => Number(scene.dataset.at));
  let resumeFilm = false;

  function updateIndex() {
    if (filmIndex.hidden || !cinema.open) return;
    const t = pv.currentTime;
    for (let i = 0; i < scenes.length; i++) {
      const end = times[i+1] || pv.duration || 45;
      const progress = Math.min(1, Math.max(0, (t - times[i]) / (end - times[i])));
      const scene = scenes[i];
      if (t >= times[i] && (t < end || i === times.length-1)) scene.setAttribute("aria-current","true");
      else scene.removeAttribute("aria-current");
      scene.style.setProperty("--progress", progress.toFixed(4));
    }
  }
  function startFilm() {
    $("#movie-error").hidden = true;
    pv.play().catch(error => {
      if (cinema.open && error.name === "NotSupportedError") $("#movie-error").hidden = false;
    });
  }
  function credits(show) {
    filmEnd.hidden = !show;
    pv.inert = show;
    if (show && cinema.open && !filmBody.hidden) $("#film-join").focus({preventScroll:true});
  }
  function jumpTo(t) {
    const atEnd = !filmEnd.hidden;
    credits(false);
    if (pv.error) pv.load();
    pv.currentTime = t;
    updateIndex();
    if (atEnd && t === 0) pv.focus({preventScroll:true});
    startFilm();
  }
  scenes.forEach((b,i) => b.addEventListener("click", () => jumpTo(times[i])));
  $("#film-replay").addEventListener("click", () => jumpTo(0));
  $("#film-join").addEventListener("click", event => {
    if (!event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey && !event.button) cinema.close();
  });
  function transcript(on) {
    filmRead.setAttribute("aria-expanded", String(on));
    filmRead.textContent = on ? "映像に戻る" : "映像を読む";
    filmText.hidden = !on;
    filmBody.hidden = on;
    if (on) {
      resumeFilm = !pv.paused;
      pv.pause();
      filmText.scrollTop = 0;
      filmText.focus({preventScroll:true});
    } else if (resumeFilm && cinema.open && !document.hidden) {
      startFilm();
    }
    cinema.scrollTop = 0;
  }
  filmRead.addEventListener("click", () => transcript(filmText.hidden));
  movie.addEventListener("click", event => {
    event.preventDefault();
    const original = media.video.file === "img/chronicle.mp4";
    filmIndex.hidden = filmRead.hidden = !original;
    if (original) {
      if (!subtitles.hasAttribute("src")) subtitles.src = asset("img/chronicle.ja.vtt");
    } else {
      subtitles.removeAttribute("src");
    }
    credits(false);
    resumeFilm = false;
    transcript(false);
    cinema.showModal();
    syncMusic();
    syncDemo();
    if (media.video.poster) pv.poster = asset(media.video.poster);
    pv.src = asset(media.video.file);
    updateIndex();
    startFilm();
  });
  pv.addEventListener("timeupdate", updateIndex);
  pv.addEventListener("seeked", updateIndex);
  pv.addEventListener("ended", () => credits(true));
  pv.addEventListener("play", () => credits(false));
  pv.addEventListener("error", () => { if (cinema.open) $("#movie-error").hidden = false; });
  $(".close").addEventListener("click", () => cinema.close());
  cinema.addEventListener("click", event => {
    if (event.target === cinema) cinema.close();
  });
  cinema.addEventListener("close", () => {
    if (cinema.open) return;
    resumeFilm = false;
    pv.pause();
    pv.removeAttribute("src");
    pv.removeAttribute("poster");
    pv.load();
    syncMusic();
    syncDemo();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pv.pause();
    syncMusic();
    syncDemo();
  });
  window.addEventListener("pagehide", () => {
    music.pause();
    turn.pause();
    pv.pause();
  });
  window.addEventListener("pageshow", () => { syncMusic(); syncDemo(); });

  function characters() {
    if (!$("#characters")) return;
    const cast = [
      ["mina-vale", "ミナ・ヴェイル", "星図師見習い", $("#profile").textContent],
      ["filo", "フィロ", "ランタンの中の司書", "小さなランタンに住む、ミナの案内役。ミナが英単語の意味を当てると、ぱっと明るくなる。ちょっとお調子者。"],
      ["cleopatra", "クレオパトラ", "星灯りの港の女王", "大切な巻物が次々と消えていく大図書館。閉館を食い止めようと、女王はミナのために港を開けて待っている。"],
      ["murasaki", "紫式部", "物語の書き手", "雨の降りやまない写本室で、文字がにじみ始めたことに気づく。消えそうな物語を守るため、ミナに力を貸す。"],
      ["leonardo", "レオナルド・ダ・ヴィンチ", "万能の画家", "不思議なことに出会うと、何でも手帳に描き留める。その鋭い観察眼で、本のページに起きた異変を追う。"],
      ["brann", "ブラン", "灯台の火を守る灯守", "小さなランタンを携え、灯台の火を守り続ける。ミナたちの行く先を照らす、頼もしい旅の仲間。"]
    ];
    const roman = ["Mina Vale", "Filo", "Cleopatra", "Murasaki Shikibu", "Leonardo da Vinci", "Brann"];
    const roster = $(".roster");
    const art = $("#heroine");
    const portrait = $(".portrait");
    let selected = 0;
    // Load the game's square portraits when their controls are close to the viewport.
    const portraits = cast.map(([id, name], i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", name);
      button.setAttribute("aria-pressed", String(i === 0));
      const image = new Image(256, 256);
      image.alt = "";
      image.dataset.scene = asset("img/cast/face-" + id + ".webp");
      const frame = document.createElement("span");
      frame.append(image);
      button.append(frame);
      button.addEventListener("click", () => select(i));
      roster.append(button);
      reveal.observe(image);
      return button;
    });
    function select(i) {
      const old = selected;
      selected = (i + cast.length) % cast.length;
      if (old === selected) return;
      $(".folio-number b").textContent = String(selected+1).padStart(2,"0");
      const [id, name, role, biography] = cast[selected];
      $("#role").textContent = role;
      $("#name").textContent = name;
      $("#roman").textContent = roman[selected];
      $("#profile").textContent = biography;
      reveal.unobserve(art);
      art.src = asset("img/cast/" + id + ".webp");
      art.alt = name;
      portraits.forEach((button, j) => button.setAttribute("aria-pressed", String(selected === j)));
      document.dispatchEvent(new CustomEvent("lantern-portrait", {
        detail: {from:old, to:selected, direction: Math.sign(i-old)}
      }));
      if (!paused()) {
        for (const element of [art, $(".bio")]) {
          element.animate([{opacity: .35, transform: "translateY(10px)"}, {opacity: 1}], {duration: 350, easing: "ease-out"});
        }
      }
    }
    $(".prev").addEventListener("click", () => select(selected - 1));
    $(".next").addEventListener("click", () => select(selected + 1));
    roster.addEventListener("keydown", event => {
      if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
      event.preventDefault();
      select(selected + (event.key === "ArrowRight" ? 1 : -1));
      portraits[selected].focus({preventScroll: true});
    });
    // Native vertical scroll wins until a clear horizontal pull. The same
    // gesture works on a trackpad click, a touchscreen and a pen.
    let swipe;
    portrait.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button!==0 || event.target.closest("button")) return;
      swipe = {id:event.pointerId,x:event.clientX,y:event.clientY};
      portrait.setPointerCapture(event.pointerId);
    });
    portrait.addEventListener("pointerup", event => {
      if (!swipe || swipe.id!==event.pointerId) return;
      const dx = swipe.x - event.clientX;
      const dy = swipe.y - event.clientY;
      swipe = null;
      if (Math.abs(dx)>33 && Math.abs(dx)>Math.abs(dy)*1.2) select(selected + Math.sign(dx));
      else if (Math.hypot(dx,dy)<8) {
        const r=portrait.getBoundingClientRect();
        select(selected + (event.clientX<r.x+r.width*.39?-1:1));
      }
    });
    for (const type of ["pointercancel","lostpointercapture"]) portrait.addEventListener(type, () => { swipe=null; });
    portrait.addEventListener("keydown", event => {
      if (!["ArrowRight","ArrowLeft"].includes(event.key)) return;
      event.preventDefault();
      select(selected + (event.key === "ArrowRight" ? 1 : -1));
    });
    portrait.dataset.leaves=cast.map(row=>row[0]).join(" ");
  }
  characters();

  const share = $(".share");
  const url = $('link[rel="canonical"]').href;
  share.hidden = false;
  share.addEventListener("click", async () => {
    if (navigator.share) {
      try {
        await navigator.share({title: document.title, url});
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      notice("公式サイトのURLをコピーしました。");
    } catch {
      $(".copy-link").hidden = false;
      notice("下のURLをコピーできます。");
    }
  });

  document.addEventListener("lantern-notice", event => notice(event.detail));
})();
