// ============================================
// Stash 面板脚本：节点体检 v2
// 显示：出口 IP / 地区 / 运营商 / 延迟
// 检测：ChatGPT、Claude、YouTube Premium、Netflix
// 面板背景色随结果变化：
//   绿 = 全部正常 / 橙 = 有一项异常 / 红 = 多项异常
// 检测请求走 Stash 当前规则（AI 走 AI 组、流媒体走流媒体组），
// 测到的就是实际使用时的那条线。
// ============================================

async function request(method, params) {
  return new Promise((resolve) => {
    $httpClient[method.toLowerCase()](params, (error, response, data) => {
      resolve({ error, response, data });
    });
  });
}

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function getIPInfo() {
  const start = Date.now();
  const { error, data } = await request("GET", "https://ipapi.co/json/");
  const ms = Date.now() - start;
  if (!error && data) {
    try {
      const j = JSON.parse(data);
      if (j && j.ip) {
        const place = [j.country_name, j.city].filter(Boolean).join(" ");
        const org = j.org ? ` · ${j.org}` : "";
        return { text: `${j.ip} · ${place}${org} · ${ms}ms`, ok: true };
      }
    } catch (e) {}
  }
  // 备用源：Cloudflare trace
  const r = await request("GET", "https://www.cloudflare.com/cdn-cgi/trace");
  if (!r.error && r.data) {
    const m = {};
    r.data.split("\n").forEach((line) => {
      const i = line.indexOf("=");
      if (i > 0) m[line.slice(0, i)] = line.slice(i + 1);
    });
    if (m.ip) return { text: `${m.ip} · ${m.loc || ""}`, ok: true };
  }
  return { text: "出口 IP 获取失败", ok: false };
}

async function checkChatGPT() {
  const { error, data } = await request(
    "GET",
    "https://api.openai.com/compliance/cookie_requirements"
  );
  if (error || !data) return { text: "ChatGPT ❔", ok: null };
  if (data.toLowerCase().includes("unsupported_country"))
    return { text: "ChatGPT 🚫", ok: false };
  return { text: "ChatGPT ✅", ok: true };
}

async function checkClaude() {
  const { error, data } = await request("GET", {
    url: "https://claude.ai/",
    headers: { "User-Agent": UA },
  });
  if (error || !data) return { text: "Claude ❔", ok: null };
  const t = data.toLowerCase();
  if (
    t.includes("not available in your country") ||
    t.includes("not available in your region") ||
    t.includes("isn't available in your country")
  )
    return { text: "Claude 🚫", ok: false };
  return { text: "Claude ✅", ok: true };
}

async function checkYouTube() {
  const { error, data } = await request("GET", {
    url: "https://www.youtube.com/premium",
    headers: { "User-Agent": UA, "Accept-Language": "en" },
  });
  if (error || !data) return { text: "YouTube ❔", ok: null };
  if (data.includes("is not available in your country"))
    return { text: "YouTube 🚫", ok: false };
  const m = data.match(/"countryCode"\s*:\s*"([A-Z]{2})"/);
  if (m) return { text: `YouTube ✅ ${m[1]}`, ok: true };
  return { text: "YouTube ❔", ok: null };
}

async function checkNetflixTitle(id) {
  const { error, response } = await request(
    "GET",
    `https://www.netflix.com/title/${id}`
  );
  if (error || !response || !response.headers) return "";
  const url =
    response.headers["X-Originating-Url"] ||
    response.headers["x-originating-url"];
  if (!url) return "";
  const loc = url.split("/")[3];
  if (!loc) return "";
  if (loc === "title") return "US";
  return loc.split("-")[0].toUpperCase();
}

async function checkNetflix() {
  let c = await checkNetflixTitle(70143836); // 非自制剧，能开 = 全区解锁
  if (c) return { text: `Netflix ✅ 全区 ${c}`, ok: true };
  c = await checkNetflixTitle(80197526); // 自制剧，能开 = 仅自制剧
  if (c) return { text: `Netflix ⚠️ 仅自制 ${c}`, ok: false };
  return { text: "Netflix 🚫", ok: false };
}

async function main() {
  const [ip, gpt, claude, yt, nf] = await Promise.all([
    getIPInfo(),
    checkChatGPT(),
    checkClaude(),
    checkYouTube(),
    checkNetflix(),
  ]);
  const fails = [gpt, claude, yt, nf].filter((p) => p.ok === false).length;
  const color = fails === 0 ? "#2E7D32" : fails === 1 ? "#C77D0A" : "#B03A2E";
  $done({
    content: `${ip.text}\n${gpt.text} · ${claude.text} · ${yt.text}\n${nf.text}`,
    backgroundColor: color,
  });
}

(async () => {
  main()
    .then((_) => {})
    .catch((error) => {
      $done({});
    });
})();
