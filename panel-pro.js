// ============================================
// Stash 综合面板脚本（精简版）
// 内容：出口信息 + IP 类型 / 网络质量 / 到期倒计时
// 检测请求走 Stash 当前规则，测的是实际使用的那条线。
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

function flag(code) {
  if (!code || code.length !== 2) return "🌐";
  return code
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

// ---------- 出口信息 ----------
async function getIPInfo() {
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
          line: `${flag(j.country_code)} ${place} · ${j.ip} · ${ms}ms`,
        };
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
    if (m.ip) return { ip: m.ip, line: `${flag(m.loc)} ${m.loc || ""} · ${m.ip}` };
  }
  return { ip: "", line: "⚪ 出口信息获取失败" };
}

// ---------- IP 类型（机房 / 住宅 / 移动，仅供参考）----------
async function getIPType(ip) {
  if (!ip) return "";
  const { error, data } = await request(
    "GET",
    `http://ip-api.com/json/${ip}?fields=status,proxy,hosting,mobile`
  );
  if (error || !data) return "";
  try {
    const j = JSON.parse(data);
    if (j.status !== "success") return "";
    if (j.mobile) return "📱 IP 类型：移动网络";
    if (j.hosting) return "🖥️ IP 类型：机房 IP";
    if (j.proxy) return "⚠️ IP 类型：被标记为代理";
    return "🏠 IP 类型：住宅 IP";
  } catch (e) {
    return "";
  }
}

// ---------- 网络质量 ----------
async function ping(url) {
  const start = Date.now();
  const { error } = await request("GET", url);
  if (error) return "超时";
  return `${Date.now() - start}ms`;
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
  const ip = await getIPInfo();
  const [ipType, pingGoogle, pingYouTube, pingGitHub, pingNetflix] =
    await Promise.all([
      getIPType(ip.ip),
      ping("https://www.google.com/generate_204"),
      ping("https://www.youtube.com/generate_204"),
      ping("https://github.com/favicon.ico"),
      ping("https://www.netflix.com/favicon.ico"),
    ]);

  const lines = [ip.line];
  if (ipType) lines.push(ipType);
  lines.push("──────");
  lines.push(`⚡ 谷歌 ${pingGoogle} · YouTube ${pingYouTube}`);
  lines.push(`⚡ GitHub ${pingGitHub} · Netflix ${pingNetflix}`);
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
