(() => {
  "use strict";
  const API = "https://mxebwsikgdhzcfcwtljc.supabase.co/functions/v1/prereg";
  const $ = selector => document.querySelector(selector);
  const form = $("#signup");
  const intro = $(".registration h2");
  const submit = form.querySelector("button");
  const message = $("#message");
  const email = $("#email");
  const consent = $("#consent");
  let beta;
  function activate(name, url) {
    let link;
    for (const template of document.querySelectorAll('template[data-site="' + name + '"]')) {
      link = template.content.querySelector("a");
      link.href = url;
      template.replaceWith(link);
    }
    return link;
  }
  let registered = false;
  const offline = location.protocol === "file:" || Boolean(window.lanternFiles);
  // The sheet and the chapter at #register share one form and one pending request.
  // Moving the whole element keeps native autofill, consent, and unsent text intact.
  const letter = $("#letter");
  const home = $("#register");
  const card = $(".registration");
  const closeButton = $("#fold");
  const sheet = $("#post-office");
  const moved = () => sheet.contains(card);
  let origin;
  let inBackground = false;

  function signal() {
    document.dispatchEvent(new Event("lantern-dialog"));
  }
  function putBack() {
    if (letter.open || !moved()) return;
    if (form.hasAttribute('aria-busy')) inBackground = true;
    home.append(card);
    home.style.removeProperty("min-height");
    origin?.focus({preventScroll: true});
    origin = null;
    signal();
  }
  function fold() {
    letter.close();
    putBack();
  }
  function showLetter(event) {
    if (event.defaultPrevented || event.metaKey || event.altKey || event.shiftKey || event.ctrlKey || event.button > 0) return;
    event.preventDefault();
    if (letter.open) return;
    if (inBackground) announce("");
    inBackground = false;
    origin = event.currentTarget.closest("#cinema") ? $("#movie") :
      event.currentTarget.closest("#battle") ? document.activeElement : event.currentTarget;
    if (!moved()) {
      home.style.minHeight = home.offsetHeight + "px";
      sheet.append(card);
    }
    if (!letter.querySelector(".letter-art img").hasAttribute("src")) {
      letter.querySelector(".letter-art img").src = window.chronicleAsset("img/voyage/letter.webp");
    }
    letter.showModal();
    letter.scrollTop = 0;
    (registered || offline ? message : closeButton).focus({preventScroll:true});
    signal();
  }
  if (typeof letter.showModal === "function") {
    for (const link of document.querySelectorAll('a[href="#register"]')) {
      link.setAttribute("aria-haspopup","dialog");
      link.setAttribute("aria-controls","letter");
      link.addEventListener("click",showLetter);
    }
    closeButton.addEventListener("click",fold);
    $("#letter-done").addEventListener("click",fold);
    letter.addEventListener("close",putBack);
    letter.addEventListener("click", event => {
      if (event.target !== letter) return;
      const box = letter.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) fold();
    });
  }

  // If the user dismisses a slow request, update the inline state and announce
  // its outcome without pulling them away from the part they returned to.
  function announce(detail) {
    document.dispatchEvent(new CustomEvent("lantern-notice", {detail}));
  }

  const networks = {
    x: ["https://x.com/", /^[a-z0-9_]{1,15}$/i],
    tiktok: ["https://www.tiktok.com/@", /^[a-z0-9_.]{2,24}$/i],
    instagram: ["https://www.instagram.com/", /^[a-z0-9_.]{1,30}$/i],
    youtube: ["https://www.youtube.com/@", /^[a-z0-9_.-]{3,30}$/i],
  };

  function configure(settings) {
    if (!settings) return;
    if (/^https:\/\/apps\.apple\.com\//.test(settings.app_store_url)) {
      activate("store", settings.app_store_url);
    }
    if (/^https:\/\/testflight\.apple\.com\/join\//.test(settings.beta_url)) {
      beta = activate("beta", settings.beta_url);
      beta.hidden = !registered;
      $("#beta").hidden = registered;
    }
    for (const [key, [base, valid]] of Object.entries(networks)) {
      const account = settings.sns?.[key];
      const handle = account?.handle?.replace(/^@/, "");
      if (account?.live !== true || !handle || !valid.test(handle)) continue;
      activate(key, base + handle);
    }
  }

  // メールアドレスの送信は、同意を伴うフォーム送信時の1回だけ。
  async function request(path, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(API + path, { ...options, signal: controller.signal });
      const data = await response.json().catch(() => null);
      return { response, data };
    } finally {
      clearTimeout(timeout);
    }
  }

  const number = n => n.toLocaleString("ja-JP");
  const tiers = [...document.querySelectorAll(".ladder li")];

  // Reuse the published thresholds and the existing count. No duplicate reward
  // table, no invented progress when the count is temporarily unavailable.
  function milestones() {
    const scene = $(".milestones");
    if (!scene) return;
    const ribbon = scene.querySelector(".seals");
    const detail = scene.querySelector(".discovery");
    const background = $(".treasure .keepsake");
    let actual = null, selected = 0, manual = false;
    const buttons = tiers.map((row, i) => {
      const button = document.createElement("button");
      button.type = "button";
      const icon = document.createElement("i");
      icon.setAttribute("aria-hidden", "true");
      const label = row.querySelector("b").textContent;
      button.append(icon, label.replace("人", ""));
      button.setAttribute("aria-label", label + "の特典を表示");
      button.addEventListener("click", () => { manual = true; select(i); });
      button.addEventListener("keydown", event => {
        const key = event.key;
        if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(key)) return;
        event.preventDefault();
        const next = key === "Home" ? 0 : key === "End" ? tiers.length - 1 :
          (i + (key === "ArrowRight" ? 1 : -1) + tiers.length) % tiers.length;
        buttons[next].focus({preventScroll:true});
        buttons[next].click();
      });
      ribbon.append(button);
      return button;
    });
    function select(index) {
      selected = index;
      buttons.forEach((button, i) => {
        button.setAttribute("aria-pressed", String(i === selected));
        button.classList.toggle("reached", actual !== null && actual >= Number(tiers[i].dataset.count));
      });
      const row = tiers[selected], total = Number(row.dataset.count);
      const reached = actual !== null && total <= actual;
      detail.firstElementChild.textContent = number(total) + (reached ? "人達成" : "人で");
      detail.lastElementChild.textContent = row.querySelector("span").textContent;
      detail.classList.toggle("reached", reached);
      const art = total === 3000;
      background?.parentElement.classList.toggle("memorial", art);
      background?.setAttribute("aria-hidden",String(!art));
    }
    select(0);
    scene.hidden = false;
    return (count, goal) => {
      actual = count;
      select(manual ? selected : goal ? tiers.indexOf(goal) : tiers.length - 1);
    };
  }
  const displayMilestone = milestones();

  async function showProgress() {
    try {
      const {response, data} = await request("/count", { cache: "no-store" });
      const n = data?.count;
      if (!response.ok || !Number.isSafeInteger(n) || n < 0) return;
      const goal = tiers.find(row => Number(row.dataset.count) > n);
      const max = Number((goal || tiers[tiers.length - 1]).dataset.count);
      const meter = $(".track");
      $("#total").textContent = n ? "事前登録 " + number(n) + "人" : "事前登録受付中";
      $("#target").textContent = goal ? "次の特典まであと" + number(max - n) + "人" : "全7段階を達成！";
      const reward = $(".next-reward");
      reward.hidden = !goal;
      reward.textContent = goal ? "次の特典　" + goal.querySelector("span").textContent : "";
      meter.setAttribute("aria-valuenow", Math.min(n, max));
      meter.setAttribute("aria-valuemax", max);
      meter.firstElementChild.style.width = Math.min(n / max, 1) * 100 + "%";
      for (const row of tiers) row.classList.toggle("done", n >= Number(row.dataset.count));
      displayMilestone?.(n,goal);
      $(".progress").hidden = false;
    } catch {
      // 取得できないときにも、特典の条件と登録は利用できる。
    }
  }

  function clearError() {
    message.textContent = "";
    message.classList.remove("error");
    if (message.parentElement === form) $("#welcome").after(message);
    for (const field of [email, consent]) {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
  }

  function showError(text, field) {
    message.classList.add("error");
    if (field) {
      (field === email ? email : $(".agree")).after(message);
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", "message");
    }
    message.textContent = text;
    if (inBackground) {
      announce(text);
      return;
    }
    const focus = field || message;
    focus.focus({preventScroll: true});
    // 短い画面とソフトキーボードでも直す欄と案内を並べて見せる。
    if (letter.open) {
      const box = letter.getBoundingClientRect();
      if (focus.getBoundingClientRect().top < box.top + 34 ||
          message.getBoundingClientRect().bottom > Math.min(box.bottom, window.visualViewport?.height || innerHeight) - 16) {
        focus.scrollIntoView({block:"center",behavior:"instant"});
      }
      return;
    }
    const top = focus.getBoundingClientRect().top;
    if (message.getBoundingClientRect().bottom > (window.visualViewport?.height || innerHeight) - 16 ||
        top < $(".masthead").getBoundingClientRect().bottom + 8) {
      focus.scrollIntoView({block: "center", behavior: "instant"});
    }
  }

  const reenter = $("#reenter");
  const captions = Array.from(document.querySelectorAll('a[href="#register"]'), link => {
    const el = link.querySelector("span") || link;
    return { el, original: el.textContent };
  });
  reenter.addEventListener("click", () => {
    if (reenter.hidden || !registered || offline) return;
    registered = inBackground = false;
    reenter.hidden = $("#waiting").hidden = $("#letter-done").hidden = true;
    intro.hidden = intro.nextElementSibling.hidden = form.hidden = false;
    if (beta) {
      beta.hidden = true;
      $("#beta").hidden = false;
    }
    message.classList.remove("receipt");
    clearError();
    for (const {el, original} of captions) el.textContent = original;
    $(".policy").open = false;
    if (letter.open) letter.scrollTop = 0;
    email.focus();
  });

  function receipt(mode) {
    const pending = mode === "double";
    registered = true;
    form.reset();
    form.hidden = true;
    $("#beta").hidden = true;
    intro.hidden = true;
    intro.nextElementSibling.hidden = true;
    const emblem = pending ? $("#waiting") : $("#welcome");
    emblem.hidden = false;
    const heading = document.createElement("strong");
    // The same reply is returned for new and already confirmed addresses.
    heading.textContent = pending ? "メールをご確認ください。" : "事前登録が完了しました。";
    const detail = document.createElement("span");
    detail.textContent = pending ? "確認メールのリンクを開くと、登録完了です。" :
      "配信日にメールでお知らせします。";
    message.classList.add("receipt");
    message.replaceChildren(heading, detail);
    if (pending) {
      const note = document.createElement("small");
      note.textContent = "見当たらないときは迷惑メールフォルダもご確認ください。登録済みの方に確認メールは再送されません。";
      message.append(note);
    }
    reenter.hidden = !pending;
    for (const {el} of captions) {
      el.textContent = el.classList.contains("compact")
        ? (pending ? "登録状況" : "登録済み") : "登録状況を見る";
    }
    if (beta) beta.hidden = false;
    $("#letter-done").hidden = false;
    if (inBackground) {
      announce(heading.textContent);
    } else {
      message.focus({preventScroll: true});
      if (letter.open) letter.scrollTop = 0;
      else home.scrollIntoView({block:"start", behavior:"instant"});
    }
    document.dispatchEvent(new Event("lantern-receipt"));
    if (!pending) showProgress();
  }

  async function register(event) {
    event.preventDefault();
    if (submit.disabled || registered || offline) return;
    inBackground = false;
    clearError();
    const address = email.value.trim();
    if (!email.validity.valid || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(address)) {
      showError("メールアドレスを確認してください。", email);
      return;
    }
    if (!consent.checked) {
      showError("内容をご確認のうえ、同意にチェックを入れてください。", consent);
      return;
    }
    // Attribution is the page plus an optional ?s=<tag> from the link that brought the visitor.
    // It only travels with a registration: nothing is stored or sent on a visit.
    const edition = document.body.dataset.edition === "lp" ? "lp" : "official";
    const tag = new URLSearchParams(location.search).get("s");
    const source = /^[a-z0-9-]{1,24}$/.test(tag ?? "") ? edition + ":" + tag : edition;
    const website = $("#website").value;
    const body = JSON.stringify({ email: address, consent: true, website, source });
    form.setAttribute("aria-busy","true");
    submit.disabled = email.disabled = consent.disabled = true;
    submit.textContent = "送信中…";
    try {
      const { response, data } = await request("/register", {
        method: "POST", headers: { "Content-Type": "application/json" }, body
      });
      if (response.status === 429 || data?.error === "rate_limited") {
        showError("登録の試行回数が上限に達しました。時間をおいてお試しください。");
      } else if (data?.error === "invalid_email") {
        email.disabled = false;
        showError("メールアドレスを確認してください。", email);
      } else if (!response.ok || data?.ok !== true || !["single", "double"].includes(data.mode)) {
        showError("登録結果を確認できませんでした。時間をおいてお試しください。");
      } else {
        receipt(data.mode);
      }
    } catch {
      showError("通信が途切れ、登録結果を確認できませんでした。時間をおいてお試しください。");
    } finally {
      form.removeAttribute("aria-busy");
      submit.disabled = email.disabled = consent.disabled = false;
      submit.textContent = "無料で事前登録する";
    }
  }

  if (offline) {
    configure(window.lanternSite);
    form.hidden = true;
    message.innerHTML = '<a class="plate cta" href="https://lanternchronicle.com/#register">公式サイトで事前登録</a>';
  } else {
    form.addEventListener("submit", register);
    for (const field of [email, consent]) {
      field.addEventListener("input", () => {
        if (field.hasAttribute("aria-invalid")) clearError();
      });
    }
    submit.disabled = false;
    fetch(window.chronicleAsset("site.json"), {cache: "no-cache"}).then(r => r.ok ? r.json() : null).then(configure).catch(() => {});
    showProgress();
  }
})();
