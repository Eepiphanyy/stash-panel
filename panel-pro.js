// ============================================
// Stash 综合面板脚本（四合一 · v4）
// 内容：默认出口 + AI 出口（IP 与类型分开测）
//       / 网络质量 / 解锁总览 / 到期倒计时
// 注意：AI 出口的测量依赖覆写 v3 里 ipapi.co 走 AI 组的规则，
//       覆写没更新到 v3 时，AI 出口会和默认出口相同。
// 建议把面板「超时」设为 30 秒。
// ============================================

// ===== 配置区：到期提醒（想加别的到期日，照着加一行）=====
const CONFIG = {
  expiries: [
    { name: "✈️ 机场 CokeCloud", date: "2027-03-10" },
    // { name: "Google AI Pro", date: "2027-01-15" },
  ],
};
// =======================================================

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

// ---------- 默认出口（不经过任何专线组，走机场默认路由）----------
async function getDefaultIP() {
  const start = Date.now();
  const { error, data } = await request(
    "GET",
    "https://www.cloudflare.com/cdn-cgi/trace"
  );
  const ms = Date.now() - start;
  if (!error && data) {
    const m = {};
    data.split("\n").forEach((line) => {
      const i = line.indexOf("=");
      if (i > 0) m[line.slice(0, i)] = line.slice(i + 1);
    });
    if (m.ip)
      return {
        ip: m.ip,
        line: `🌐 默认出口 ${flag(m.loc)} ${m.loc || ""} · ${m.ip} · ${ms}ms`,
      };
  }
  return { ip: "", line: "🌐 默认出口 获取失败" };
}

// ---------- AI 出口（ipapi.co 被覆写规则强制走 AI 组）----------
async function getAIIP() {
  const start = Date.now();
  const { error, data } = await request("GET", "https://ipapi.co/json/");
  const ms = Date.now() - start;
  if (!error && data) {
    try {
      const j = JSON.parse(data);
      if (j && j.ip) {
        const place = [j.country_name, j.city].filter(Boolean).join(" · ");
        return {
          ip: j.ip,
          line: `🤖 AI 出口 ${flag(j.country_code)} ${place} · ${j.ip} · ${ms}ms`,
        };
      }
    } catch (e) {}
  }
  return { ip: "", line: "🤖 AI 出口 获取失败" };
}

// ---------- IP 类型（机房 / 住宅 / 移动，仅供参考）----------
async function getIPType(ip) {
  if (!ip) return null;
  const { error, data } = await request(
    "GET",
    `http://ip-api.com/json/${ip}?fields=status,proxy,hosting,mobile`
  );
  if (error || !data) return null;
  try {
    const j = JSON.parse(data);
    if (j.status !== "success") return null;
    if (j.mobile) return "📱 移动网络";
    if (j.hosting) return "🖥️ 机房 IP";
    if (j.proxy) return "⚠️ 被标记为代理";
    return "🏠 住宅 IP";
  } catch (e) {
    return null;
  }
}

// ---------- 网络质量 ----------
async function ping(url) {
  const start = Date.now();
  const { error } = await request("GET", url);
  if (error) return "超时";
  return `${Date.now() - start}ms`;
}

// ---------- 解锁检测 ----------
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

async function checkGemini() {
  const { error, data } = await request("GET", {
    url: "https://gemini.google.com/app",
    headers: { "User-Agent": UA },
  });
  if (error || !data) return "⚪ Gemini 检测失败";
  const t = data.toLowerCase();
  if (
    t.includes("not available in your country") ||
    t.includes("isn't available in your country") ||
    t.includes("not available in your region")
  )
    return "🔴 Gemini 地区不支持";
  return "🟢 Gemini 可用";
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
  let c = await checkNetflixTitle(70143836);
  if (c) return `🟢 Netflix 全解锁 · ${c} 区`;
  c = await checkNetflixTitle(80197526);
  if (c) return `🟡 Netflix 仅自制剧 · ${c} 区`;
  return "🔴 Netflix 不可用";
}

async function checkDisney() {
  const { error, data } = await request("POST", {
    url: "https://global.edge.bamgrid.com/devices",
    headers: {
      Authorization:
        "Bearer ZGlzbmV5JmJyb3dzZXImMS4wLjA.Cu56AgSfBTDag5NiRA81oLHkDZfu5L3CKadnefEAY84",
      "Content-Type": "application/json; charset=UTF-8",
      "User-Agent": UA,
    },
    body: JSON.stringify({
      deviceFamily: "browser",
      applicationRuntime: "chrome",
      deviceProfile: "windows",
      attributes: {},
    }),
  });
  if (error || !data) return "⚪ Disney+ 检测失败";
  if (data.includes("forbidden-location")) return "🔴 Disney+ 地区不支持";
  if (data.includes("assertion")) return "🟢 Disney+ 可用";
  return "⚪ Disney+ 检测失败";
}

async function checkSpotify() {
  const { error, data } = await request("GET", {
    url: "https://open.spotify.com/",
    headers: { "User-Agent": UA },
  });
  if (error || !data) return "⚪ Spotify 检测失败";
  if (data.toLowerCase().includes("not available in your country"))
    return "🔴 Spotify 地区不支持";
  return "🟢 Spotify 可用";
}

async function checkTikTok() {
  const { error, data } = await request("GET", {
    url: "https://www.tiktok.com/",
    headers: { "User-Agent": UA },
  });
  if (error || !data) return "⚪ TikTok 检测失败";
  const t = data.toLowerCase();
  if (
    t.includes("not available in your country") ||
    t.includes("not available in your region")
  )
    return "🔴 TikTok 地区不支持";
  const m =
    data.match(/"region"\s*:\s*"([A-Z]{2})"/) ||
    data.match(/"storeRegion"\s*:\s*"([a-z]{2})"/);
  if (m) return `🟢 TikTok 可用 · ${m[1].toUpperCase()} 区`;
  return "🟢 TikTok 可用";
}

// ---------- 到期倒计时 ----------
function expiryLines() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return CONFIG.expiries.map((e) => {
    const d = new Date(`${e.date}T00:00:00`);
    const days = Math.round((d - today) / 86400000);
    if (days > 0) return `⏳ ${e.name} · 剩 ${days} 天`;
    if (days === 0) return `⏳ ${e.name} · 今天到期`;
    return `⏳ ${e.name} · 已过期 ${-days} 天`;
  });
}

// ---------- 主流程 ----------
async function main() {
  const [def, ai] = await Promise.all([getDefaultIP(), getAIIP()]);
  const [
    defType,
    aiType,
    pingGoogle,
    pingYouTube,
    pingGitHub,
    pingNetflix,
    gpt,
    claude,
    gemini,
    netflix,
    youtube,
    disney,
    spotify,
    tiktok,
  ] = await Promise.all([
    getIPType(def.ip),
    getIPType(ai.ip),
    ping("https://www.google.com/generate_204"),
    ping("https://www.youtube.com/generate_204"),
    ping("https://github.com/favicon.ico"),
    ping("https://www.netflix.com/favicon.ico"),
    checkChatGPT(),
    checkClaude(),
    checkGemini(),
    checkNetflix(),
    checkYouTube(),
    checkDisney(),
    checkSpotify(),
    checkTikTok(),
  ]);

  const lines = [def.line];
  if (defType) lines.push(`　 默认 IP 类型：${defType}`);
  lines.push(ai.line);
  if (aiType) lines.push(`　 AI IP 类型：${aiType}`);
  lines.push("──────");
  lines.push(`⚡ 谷歌 ${pingGoogle} · YouTube ${pingYouTube}`);
  lines.push(`⚡ GitHub ${pingGitHub} · Netflix ${pingNetflix}`);
  lines.push("──────");
  lines.push(gpt, claude, gemini, netflix, youtube, disney, spotify, tiktok);
  lines.push("──────");
  lines.push(...expiryLines());

  $done({
    content: lines.join("\n"),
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
