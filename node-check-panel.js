// ============================================
// Stash 面板脚本：节点体检
// 显示当前出口 IP / 地区 / 运营商，
// 并检测 ChatGPT 可用性与 Netflix 解锁情况。
// 检测请求走 Stash 当前规则：
//   ChatGPT 走「AI服务」组，Netflix 走「流媒体」组，
//   测到的就是你实际使用时的那条线。
// 配合 node-check-panel.stoverride 使用。
// ============================================

async function request(method, params) {
  return new Promise((resolve) => {
    $httpClient[method.toLowerCase()](params, (error, response, data) => {
      resolve({ error, response, data });
    });
  });
}

async function getIPInfo() {
  const { error, data } = await request("GET", "https://ipapi.co/json/");
  if (!error && data) {
    try {
      const j = JSON.parse(data);
      if (j && j.ip) {
        const place = [j.country_name, j.city].filter(Boolean).join(" ");
        const org = j.org ? ` · ${j.org}` : "";
        return `${j.ip} · ${place}${org}`;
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
    if (m.ip) return `${m.ip} · ${m.loc || ""}`;
  }
  return "出口 IP 获取失败";
}

async function checkChatGPT() {
  const { error, data } = await request(
    "GET",
    "https://api.openai.com/compliance/cookie_requirements"
  );
  if (error || !data) return "ChatGPT 检测失败";
  return data.toLowerCase().includes("unsupported_country")
    ? "ChatGPT 🚫 地区不支持"
    : "ChatGPT ✅ 可用";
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
  if (c) return `Netflix ✅ 全区 (${c})`;
  c = await checkNetflixTitle(80197526); // 自制剧，能开 = 仅自制剧
  if (c) return `Netflix ⚠️ 仅自制剧 (${c})`;
  return "Netflix 🚫 不可用";
}

async function main() {
  const results = await Promise.all([
    getIPInfo(),
    checkChatGPT(),
    checkNetflix(),
  ]);
  $done({
    content: `${results[0]}\n${results[1]} · ${results[2]}`,
    backgroundColor: "#3A6EA5",
  });
}

(async () => {
  main()
    .then((_) => {})
    .catch((error) => {
      $done({});
    });
})();
