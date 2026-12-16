(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const asset = window.chronicleAsset;
  const canPlaySound = () => $("#sound").getAttribute("aria-pressed") === "true";
  function notice(text) {
    document.dispatchEvent(new CustomEvent("lantern-notice", { detail: text }));
  }


  const voice = new Audio();
  const effect = new Audio();
  const reader = $("#reader");
  const battle = $("#battle");
  const prefersStill = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => prefersStill.matches || document.documentElement.classList.contains("still");
  function chime(name) {
    if (!canPlaySound() || document.hidden) return;
    effect.src = asset("audio/sfx_" + name + ".m4a");
    effect.volume = .65;
    effect.play().catch(() => {});
  }
  function pronounce(english, dialog) {
    const errorLine = dialog?.querySelector(".audio-alert");
    if (errorLine) errorLine.textContent = "";
    voice.src = asset("audio/w_" + english + ".m4a");
    voice.play().catch(error => {
      if (error.name === "AbortError") return;
      const message = "発音を再生できませんでした。";
      if (errorLine) errorLine.textContent = message;
      else notice(message);
    });
  }
  function hush() {
    voice.pause();
    effect.pause();
  }

  function lightUp(source, target) {
    if (still()) return;
    const layer = source.closest(".quiz, .duel");
    const from = source.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const box = layer.getBoundingClientRect();
    const x = from.left + from.width / 2;
    const y = from.top + from.height / 2;
    const dx = to.left + to.width / 2 - x;
    const dy = to.top + to.height / 2 - y;
    const mote = document.createElement("i");
    mote.className = "shooting-light";
    mote.style.left = (x - box.left) + "px";
    mote.style.top = (y - box.top) + "px";
    layer.append(mote);
    const move = (a, b, size) => "translate(" + a + "px," + b + "px) scale(" + size + ")";
    const arc = mote.animate([
      {transform: move(0, 0, .36), opacity: .7},
      {transform: move(dx * .62, dy * .78, 1), opacity: 1, offset: .53},
      {transform: move(dx, dy, .65), opacity: .95, offset: .85},
      {transform: move(dx, dy, 1.48), opacity: 0}
    ], {duration: 390, easing: "ease-out"});
    arc.finished.finally(() => mote.remove()).catch(() => {});
    target.animate([{scale: "1"}, {scale: "1.13"}, {scale: "1"}], {delay: 250, duration: 290});
  }

  // 制限時間のない3問。正解した数だけランタンを灯す。
  const questions = [
    {en: "light", meaning: "光", choices: ["空", "光", "風", "本"]},
    {en: "story", meaning: "物語", choices: ["手紙", "旅", "地図", "物語"]},
    {en: "journey", meaning: "旅", choices: ["旅", "仲間", "灯台", "勇気"]}
  ];
  const choices = $(".quiz .answers");
  const next = $("#advance");
  const verdict = $("#verdict");
  const word = $("#word");
  const wicks = $("#wicks");
  function charge(n) {
    wicks.src = asset("img/ui/charge-" + n + ".webp");
    wicks.alt = "集めた光は" + n + "個";
  }
  let index = 0;
  let missed = [];
  let answered = false;

  function showQuestion() {
    $(".feedback").classList.remove("lit");
    const question = questions[index];
    answered = false;
    next.hidden = true;
    $("#quiz-join").hidden = true;
    $("#round").textContent = (index + 1) + " / " + questions.length;
    word.textContent = question.en;
    verdict.textContent = "時間制限なし。ぴったりの意味を選ぼう。";
    choices.replaceChildren();
    for (const choice of question.choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice;
      button.addEventListener("click", () => answer(choice, button));
      choices.append(button);
    }
  }

  function answer(choice, selected) {
    if (answered) return;
    answered = true;
    const {en, meaning} = questions[index];
    const correct = choice === meaning;
    $(".feedback").classList.toggle("lit", correct && !missed.length);
    if (!correct) missed.push({en, meaning});
    chime(correct ? "correct" : "miss");
    if (correct) {
      charge(index + 1 - missed.length);
      lightUp(selected, wicks);
    }
    for (const button of choices.children) {
      button.disabled = true;
      button.classList.toggle("correct", button.textContent === meaning);
      button.classList.toggle("wrong", !correct && button.textContent === choice);
    }
    const last = index === questions.length - 1;
    if (!last) {
      verdict.textContent = correct ? "正解！　" + en + " は「" + meaning + "」。" : "正解は「" + meaning + "」。";
    } else {
      const hits = questions.length - missed.length;
      const summary = document.createElement("span");
      summary.textContent = hits ? "3問中" + hits + "問正解！" : "発音を聞いて、もう一度。";
      verdict.replaceChildren(summary);
      if (missed.length) {
        const review = document.createElement("span");
        review.className = "quick-review";
        for (const item of missed) {
          const again = document.createElement("button");
          again.type = "button";
          const english = document.createElement("span");
          english.lang = "en";
          english.textContent = item.en;
          again.append($(".pronounce svg").cloneNode(true), english, "（" + item.meaning + "）");
          again.title = "発音を聞く";
          again.addEventListener("click", () => pronounce(item.en));
          review.append(again);
        }
        verdict.append(review);
      }
    }
    $("#quiz-join").hidden = !last;
    next.hidden = false;
    next.textContent = last ? "もう一度" : "次の問題へ";
    next.focus({preventScroll: true});
  }

  next.addEventListener("click", () => {
    voice.pause();
    index = (index + 1) % questions.length;
    if (!index) { missed = []; charge(0); }
    showQuestion();
    word.focus({preventScroll: true});
  });
  $(".pronounce").addEventListener("click", () => pronounce(questions[index].en));
  showQuestion();

  function openFolio(folio) {
    hush();
    folio.querySelector(".audio-alert").textContent = "";
    folio.showModal();
    document.dispatchEvent(new Event("lantern-dialog"));
  }
  for (const folio of [reader, battle].filter(Boolean)) {
    folio.querySelector(".dismiss").addEventListener("click", () => folio.close());
    folio.addEventListener("click", event => {
      if (event.target !== folio) return;
      const {left, right, top, bottom} = folio.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) folio.close();
    });
    folio.addEventListener("close", () => {
      hush();
      document.dispatchEvent(new Event("lantern-dialog"));
    });
  }

  if (reader) {
    // 改稿中の content/story/rebuild/prologue.txt「床の下の声」より。原文と訳文をテストで照合する。
    const lines = [
      {"who": "語り", "en": "Thump! Something hits the floor from below.", "ja": "ドン！　床の下から、何かがぶつかる音がした。", "word": "floor", "scene": "shop"},
      {"who": "ミナ", "en": "Grandpa, is there a room under the shop?", "ja": "おじいちゃん、うちって地下あったっけ？", "word": "room", "scene": "shop"},
      {"who": "語り", "en": "Grandpa's cup stops in the air.", "ja": "おじいちゃんの湯のみが、口の手前で止まった。", "word": "cup", "scene": "shop"},
      {"who": "おじいちゃん", "en": "...No. There is nothing down there.", "ja": "……ない。下には、なんにもない。", "word": "nothing", "scene": "shop"},
      {"who": "語り", "en": "Thump, thump! In the back room, Mina pulls away an old carpet. There is a door in the floor.", "ja": "ドン、ドン！　奥の物置で、古いじゅうたんをめくる。床に、扉があった。", "word": "door", "scene": "cellar"},
      {"who": "ミナ", "en": "That doesn't look like nothing.", "ja": "……なんにもなく、ないじゃん。", "word": "look", "scene": "cellar"},
      {"who": "語り", "en": "She goes down the stairs. On a desk, an old book is shaking hard.", "ja": "階段を下りる。机の上で、一冊の古い本が、ガタガタガタガタ、ふるえていた。", "word": "book", "scene": "cellar"},
      {"who": "語り", "en": "It moves to the edge of the desk, and... thump! It falls to the floor.", "ja": "本は、机のはしまでずれていって……ゴトン！　床に落ちた。", "word": "desk", "scene": "volume"},
      {"who": "語り", "en": "Mina picks it up and cleans off the dust. There are gold letters on the cover.", "ja": "ミナはひろい上げて、ほこりを袖でふいた。表紙に、金色の文字がある。", "word": "gold", "scene": "volume"},
      {"who": "ミナ", "en": "\"Lantern Chronicle.\" I don't know this one.", "ja": "「Lantern Chronicle」。……こんな本、うちにあったっけ。", "word": "one", "scene": "volume"},
      {"who": "語り", "en": "She opens the first page.", "ja": "最初の一頁を、めくってみる。", "word": "first", "scene": "unbound"},
      {"who": "語り", "en": "The next page turns by itself. Then the next one. Faster and faster.", "ja": "すると、次の頁が勝手にめくれた。その次も。その次も。どんどん速くなる。", "word": "page", "scene": "unbound"},
      {"who": "語り", "en": "Light comes out of the book and covers Mina. Somewhere in the light, there is a voice.", "ja": "本から光があふれて、ミナを包んだ。ガサガサ鳴る頁の奥で、声がする。", "word": "light", "scene": "unbound"},
      {"who": "どこかの声", "en": "Let go of me! Is someone there? Help me!", "ja": "はなして！　ねえ、だれかいるの！？　たすけて！", "word": "help", "scene": "unbound"}
    ];
    const dictionary = {
      floor: "床", room: "部屋", cup: "カップ", nothing: "何もない", door: "扉",
      look: "見える", book: "本", desk: "机", gold: "金色の", one: "一つ",
      first: "最初の", page: "ページ", light: "光", help: "助ける"
    };
    const hints = $("#show-translation");
    hints.addEventListener("click", () => {
      const show = $("#translation").classList.toggle("obscured");
      hints.textContent = show ? "訳を見る" : "訳を隠す";
      hints.setAttribute("aria-expanded", String(!show));
    });
    const artwork = $("#scene-art");
    const text = $("#english");
    const prevPage = $("#page-prev");
    const nextPage = $("#page-next");
    const vocab = $("#vocab");
    let page = 0;
    function read(i) {
      if (i < 0 || i >= lines.length) return;
      page = i;
      const line = lines[i];
      voice.pause();
      reader.querySelector(".audio-alert").textContent = "";
      if (reader.open) chime("book");
      if (artwork.dataset.location !== line.scene) {
        artwork.dataset.location = line.scene;
        artwork.src = asset("img/world/" + line.scene + ".webp");
      }
      artwork.classList.toggle("closer", i === 2 || i === 6 || i === 9 || i >= 12);
      $("#speaker").textContent = line.who;
      const pattern = new RegExp("\\b" + line.word + "\\b", "i");
      const token = line.en.match(pattern);
      const mark = document.createElement("mark");
      mark.textContent = token[0];
      text.replaceChildren(line.en.slice(0, token.index), mark, line.en.slice(token.index + token[0].length));
      $("#translation").textContent = line.ja;
      vocab.querySelector("[lang=en]").textContent = line.word;
      vocab.querySelector(".meaning").textContent = dictionary[line.word];
      $("#page-no").textContent = (page + 1) + " / " + lines.length;
      prevPage.disabled = i === 0;
      nextPage.textContent = i === lines.length - 1 ? "バトルへ" : "次へ";
      if (reader.open && i === 0) nextPage.focus({preventScroll: true});
      if (!still()) {
        $("#line").animate([{opacity: .25, translate: "8px 0"}, {opacity: 1, translate: "0 0"}], {duration: 200});
      }
    }
    $(".reader-open")?.addEventListener("click", () => {
      read(0);
      openFolio(reader);
      chime("book");
      reader.scrollTop = 0;
    });
    vocab.addEventListener("click", () => pronounce(lines[page].word, reader));
    prevPage.addEventListener("click", () => read(page - 1));
    nextPage.addEventListener("click", () => {
      if (page < lines.length - 1) return read(page + 1);
      reader.close();
      challenge(true);
    });
    reader.addEventListener("keydown", event => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        read(page + (event.key === "ArrowRight" ? 1 : -1));
      }
    });
    let touch;
    const pages = $(".panels");
    pages.addEventListener("touchstart", event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive: true});
    pages.addEventListener("touchend", event => {
      if (!touch) return;
      const dx = touch.clientX - event.changedTouches[0].clientX;
      const dy = touch.clientY - event.changedTouches[0].clientY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) read(page + Math.sign(dx));
      touch = null;
    });
    pages.addEventListener("touchcancel", () => { touch = null; });
  }

  // このページ用の15秒体験。学習履歴や得点は端末にもサーバーにも保存しない。
  const words = {
    help: "助ける", read: "読む", light: "光", story: "物語", journey: "旅", book: "本",
    friend: "友だち", sky: "空", shadow: "影", night: "夜",
    island: "島", moon: "月", star: "星", map: "地図",
    time: "時間", hand: "手", bird: "鳥", sea: "海",
    wind: "風", city: "都市", magic: "魔法", water: "水",
    bridge: "橋", morning: "朝", cloud: "雲", hope: "希望",
    heart: "心", rain: "雨", world: "世界", tree: "木",
    word: "単語", letter: "手紙", paper: "紙", sun: "太陽"
  };
  const keys = Object.keys(words);
  const limit = 15000;
  const pool = $("#match");
  const tiles = [...pool.children];
  const bar = $(".duration div");
  const counter = $("#time-left");
  const prompt = $("#battle-word");
  const judgement = $(".judgement");
  const field = $(".field");
  const power = $("#power");
  const target = $(".vessel");
  const screens = {start: $(".demo-start"), playing: $(".duel"), paused: $(".rest"), result: $(".tally")};
  let fromReader = false;
  let state, deck, score, attempts, review, current, frame, deadline, remaining, waitUntil, lockTime;

  function shuffled(input) {
    const list = [...input];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function changeView(name) {
    state = name;
    for (const [key, view] of Object.entries(screens)) {
      view.hidden = name !== key && !(key === "playing" && name === "finish");
    }
    battle.scrollTop = 0;
  }

  function draw() {
    if (!deck.length) {
      deck = shuffled(keys);
      if (deck.at(-1) === current) deck.reverse();
    }
    current = deck.pop();
    prompt.textContent = current;
    const options = shuffled([current, ...shuffled(keys.filter(key => key !== current)).slice(0, 3)]);
    judgement.textContent = "意味を選ぼう";
    judgement.classList.remove("mistake");
    tiles.forEach((button, i) => {
      button.className = "";
      button.textContent = words[options[i]];
      button.removeAttribute("aria-disabled");
    });
  }

  function pick(button) {
    const now = performance.now();
    if (state !== "playing" || !battle.open || waitUntil || now >= deadline) return;
    const answer = words[current];
    const hit = button.textContent === answer;
    attempts++;
    if (hit) {
      score++;
      power.textContent = score;
      lightUp(button, target);
    } else {
      review.add(current);
    }
    chime(hit ? "correct" : "miss");
    judgement.textContent = hit ? "正解！　光がたまった" : "正解は「" + answer + "」";
    judgement.classList.toggle("mistake", !hit);
    tiles.forEach(tile => {
      tile.setAttribute("aria-disabled", "true");
      tile.classList.toggle("correct", tile.textContent === answer);
      tile.classList.toggle("wrong", tile === button && !hit);
    });
    waitUntil = now + (hit ? 350 : 640);
  }

  function results() {
    changeView("result");
    const list = $(".missed ul");
    list.replaceChildren();
    for (const en of review) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      const name = document.createElement("span");
      name.lang = "en";
      name.textContent = en;
      button.append($(".pronounce svg").cloneNode(true), name, "　" + words[en]);
      const cue = document.createElement("span");
      cue.className = "sr";
      cue.textContent = "　発音を聞く";
      button.append(cue);
      button.addEventListener("click", () => pronounce(en, battle));
      item.append(button);
      list.append(item);
    }
    $(".missed").hidden = !review.size;
    $("#cheer").src = asset("img/ui/filo-" + (score ? "happy" : "surprised") + ".webp");
    $(".result-title").textContent = score ? score + "問正解！" : "時間切れ";
    $("#feedback-summary").textContent = !attempts ? "最初の一問から、もう一度。" :
      score === attempts ? "全問正解。すべての光を集めたよ！" :
      score ? attempts + "問に挑戦して、光を" + score + "個集めたよ。" : "発音を聞いて、もう一度挑戦しよう。";
    $(".result-title").focus({preventScroll: true});
    if (score) chime("win");
  }

  function tick() {
    if (!battle.open) return;
    const now = performance.now();
    if (state === "finish") {
      if (now >= waitUntil) return results();
    } else if (state === "playing") {
      const ms = Math.max(0, deadline - now);
      const seconds = String(Math.ceil(ms / 1000));
      if (counter.textContent !== seconds) counter.textContent = seconds;
      bar.style.transform = "scaleX(" + ms / limit + ")";
      if (!ms) {
        if (still() || !score) return results();
        changeView("finish");
        $(".suspend").disabled = true;
        field.classList.add("finishing");
        judgement.textContent = "集めた光を放つ！";
        chime("charge");
        waitUntil = now + 850;
      } else if (waitUntil && now >= waitUntil) {
        waitUntil = 0;
        draw();
      }
    } else return;
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    changeView("playing");
    prompt.focus({preventScroll: true});
    const now = performance.now();
    waitUntil = lockTime ? now + lockTime : 0;
    deadline = now + remaining;
    tick();
  }

  function start() {
    hush();
    attempts = score = lockTime = 0;
    remaining = limit;
    deck = fromReader ? [...shuffled(keys.filter(key => key !== "help")), "help"] : [];
    fromReader = false;
    review = new Set();
    field.classList.remove("finishing");
    power.textContent = "0";
    battle.querySelector(".audio-alert").textContent = "";
    $(".suspend").disabled = false;
    chime("book");
    draw();
    run();
  }

  function pause() {
    if (state !== "playing" || !battle.open) return;
    cancelAnimationFrame(frame);
    hush();
    const now = performance.now();
    remaining = Math.max(0, deadline - now);
    lockTime = waitUntil ? Math.max(1, waitUntil - now) : 0;
    if (!remaining) return results();
    changeView("paused");
    $("#remaining").textContent = "残り" + Math.ceil(remaining / 1000) + "秒　集めた光 " + score + "個";
    $("#resume").focus({preventScroll: true});
  }

  function challenge(story) {
    fromReader = story;
    $(".demo-start h3").textContent = story ? "フィロを助けよう！" : "15秒で、何語わかる？";
    $(".demo-start p").firstChild.textContent = story
      ? "まずは「help」の意味を選んで、光を届けよう。"
      : "英単語の意味を選んで、光を集めよう。";
    changeView("start");
    openFolio(battle);
    battle.scrollTop = 0;
  }
  for (const button of document.querySelectorAll(".challenge-link,.battle-open")) {
    button.addEventListener("click", () => challenge(false));
  }
  $("#start").addEventListener("click", start);
  $("#retry").addEventListener("click", start);
  $(".suspend").addEventListener("click", pause);
  $("#resume").addEventListener("click", run);
  tiles.forEach(tile => tile.addEventListener("click", () => pick(tile)));
  battle.addEventListener("keydown", event => {
    if (state !== "playing" || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (/^[1-4]$/.test(event.key)) pick(tiles[Number(event.key) - 1]);
    if (event.key.toLowerCase() === "p") pause();
  });
  $(".play-again a").addEventListener("click", () => battle.close());
  battle.addEventListener("close", () => {
    cancelAnimationFrame(frame);
    state = "closed";
  });
  function leave() {
    pause();
    hush();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
  window.addEventListener("pagehide", leave);
  $("#movie").addEventListener("click",hush);
  document.addEventListener("lantern-dialog",()=>{if ($("#letter").open) hush();});
})();
