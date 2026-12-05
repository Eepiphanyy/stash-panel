// ============================================
// Stash 面板脚本：节点体检 v3（直观版）
// 一行一个服务，红绿灯 + 大白话状态，扫一眼就懂：
//   🟢 可用 / 🟡 部分可用 / 🔴 不可用 / ⚪ 检测失败
// 检测请求走 Stash 当前规则（AI 走 AI 组、流媒体走流媒体组）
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

function flag(code) {
  if (!code || code.length !== 2) return "🌐";
  return code
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

async function getIPInfo() {
  const start = Date.now();
  const { error, data } = await request("GET", "https://ipapi.co/json/");
  const ms = Date.now() - start;
  if (!error && data) {
    try {
      const j = JSON.parse(data);
      if (j && j.ip) {
        const place = [j.country_name, j.city].filter(Boolean).join(" · ");
        return `${flag(j.country_code)} ${place} · ${j.ip} · ${ms}ms`;
      }
    } catch (e) {}
  }
  const r = await request("GET", "https://www.cloudflare.com/cdn-cgi/trace");
  if (!r.error && r.data) {
    const m = {};
    r.data.split("\n").forEach((line) => {
      const i = line.indexOf("=");
      if (i > 0) m[line.slice(0, i)] = line.slice(i + 1);
    });
    if (m.ip) return `${flag(m.loc)} ${m.loc || ""} · ${m.ip}`;
  }
  return "⚪ 出口信息获取失败";
}

async function checkChatGPT() {
  const { error, data } = await request(
    "GET",
    "https://api.openai.com/compliance/cookie_requirements"
  );
  if (error || !data) return "⚪ ChatGPT 检测失败";
  if (data.toLowerCase().includes("unsupported_country"))
    return "🔴 ChatGPT 地区不支持";
  return "🟢 ChatGPT 可用";
}

async function checkClaude() {
  const { error, data } = await request("GET", {
    url: "https://claude.ai/",
    headers: { "User-Agent": UA },
  });
  if (error || !data) return "⚪ Claude 检测失败";
  const t = data.toLowerCase();
  if (
    t.includes("not available in your country") ||
    t.includes("not available in your region") ||
    t.includes("isn't available in your country")
  )
    return "🔴 Claude 地区不支持";
  return "🟢 Claude 可用";
}

async function checkYouTube() {
  const { error, data } = await request("GET", {
    url: "https://www.youtube.com/premium",
    headers: { "User-Agent": UA, "Accept-Language": "en" },
  });
  if (error || !data) return "⚪ YouTube 检测失败";
  if (data.includes("is not available in your country"))
    return "🔴 YouTube 该地区未开通";
  const m = data.match(/"countryCode"\s*:\s*"([A-Z]{2})"/);
  if (m) return `🟢 YouTube 可用 · ${m[1]} 区`;
  return "⚪ YouTube 检测失败";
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
  let c = await checkNetflixTitle(70143836); // 非自制剧，能开 = 全解锁
  if (c) return `🟢 Netflix 全解锁 · ${c} 区`;
  c = await checkNetflixTitle(80197526); // 自制剧，能开 = 仅自制剧
  if (c) return `🟡 Netflix 仅自制剧 · ${c} 区`;
  return "🔴 Netflix 不可用";
}

async function main() {
  const [ip, gpt, claude, yt, nf] = await Promise.all([
    getIPInfo(),
    checkChatGPT(),
    checkClaude(),
    checkYouTube(),
    checkNetflix(),
  ]);
  $done({
    content: [ip, gpt, claude, yt, nf].join("\n"),
    backgroundColor: "#2B3A4A",
  });
}

(async () => {
  main()
    .then((_) => {})
    .catch((error) => {
      $done({});
    });
})();
