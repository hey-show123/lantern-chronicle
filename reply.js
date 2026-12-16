(() => {
  "use strict";
  const action = document.body.dataset.action;
  const title = document.querySelector("#t");
  const content = document.querySelector("#b");
  const retry = document.querySelector("#retry");
  const back = document.querySelector("#back");
  const token = new URLSearchParams(location.search).get("t");
  const confirm = action === "confirm";
  const api = "https://mxebwsikgdhzcfcwtljc.supabase.co/functions/v1/prereg/";
  let busy = false;
  function display(headline, text, again = false) {
    title.textContent = headline;
    content.textContent = text;
    retry.hidden = !again;
    back.classList.toggle("plate", !again);
    back.classList.toggle("secondary", again);
    document.body.classList.toggle("delivered", !again);
  }
  function invalid() {
    display("リンクが無効です", "メールのリンクをもう一度ご確認ください。うまくいかないときは運営窓口へお問い合わせください。");
  }
  function delivered() {
    if (confirm) {
      display("事前登録が完了しました", "ありがとうございます。配信開始の日に、お知らせのメールをお届けします。");
    } else {
      display("配信を停止しました", "今後、ご案内メールはお送りしません。ご登録のメールアドレスは削除の対象になります。");
    }
  }
  async function run() {
    if (!token && history.state?.receipt === action) return delivered();
    if (busy) return;
    if (!token || token.length < 20 || token.length > 80) return invalid();
    if (location.protocol === "file:" || !["confirm","unsubscribe"].includes(action)) return invalid();
    busy = retry.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const result = await fetch(api + action, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({token}), signal: controller.signal, referrerPolicy: "no-referrer"
      });
      if (result.status === 400 || result.status === 404) return invalid();
      if (!result.ok || (await result.json()).ok !== true) throw new Error("unavailable");
      delivered();
      // Avoid leaving a working email link in the browser's history.
      try { history.replaceState({receipt:action}, "", location.pathname); } catch {}
    } catch {
      display("通信できませんでした", "しばらく待って、もう一度お試しください。", true);
    } finally {
      busy = retry.disabled = false;
      clearTimeout(timeout);
    }
  }
  retry.addEventListener("click", run);
  run();
})();
