const puppeteer = require("puppeteer");

const TEMPLATE_STYLES = `
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: "Helvetica", "Arial", sans-serif;
    background: #ffffff;
    min-height: 100vh;
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 20px;
  }

  .nutrition-label {
    background: white;
    border: 4px solid black;
    padding: 0;
    font-family: "Helvetica", "Arial", sans-serif;
    box-shadow: none;
    width: 100%;
    max-width: 520px;
  }

  .label-title {
    border-bottom: 8px solid black;
    padding: 5px 10px;
  }

  .label-title h1 {
    font-size: 40px;
    font-weight: 900;
    margin: 0;
  }

  .label-subtitle {
    border-bottom: 1px solid black;
    padding: 2px 10px;
    font-size: 12px;
  }

  .serving-size {
    border-bottom: 4px solid black;
    padding: 5px 10px;
  }

  .serving-size-text {
    font-size: 14px;
    font-weight: bold;
  }

  .amount-per-serving {
    border-bottom: 1px solid black;
    padding: 5px 10px;
    font-size: 10px;
    font-weight: bold;
  }

  .calories {
    border-bottom: 8px solid black;
    padding: 5px 10px;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }

  .calories-label {
    font-size: 14px;
    font-weight: bold;
  }

  .calories-value {
    font-size: 36px;
    font-weight: 900;
  }

  .daily-value-header {
    border-bottom: 4px solid black;
    padding: 2px 10px;
    text-align: right;
    font-size: 10px;
    font-weight: bold;
  }

  .nutrient-row {
    border-bottom: 1px solid #999;
    padding: 3px 10px;
    display: flex;
    justify-content: space-between;
  }

  .nutrient-row.thick-border {
    border-bottom: 4px solid black;
  }

  .nutrient-row.medium-border {
    border-bottom: 2px solid black;
  }

  .nutrient-name {
    font-weight: bold;
    font-size: 14px;
  }

  .nutrient-name.indent {
    padding-left: 20px;
    font-weight: normal;
  }

  .nutrient-value {
    font-weight: bold;
    font-size: 14px;
  }

  .footer {
    padding: 10px;
    font-size: 11px;
    line-height: 1.4;
    border-top: 2px solid black;
  }
`;

function formatNumber(value) {
  const numeric = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-US").format(numeric);
}

function formatHours(seconds) {
  const hours = Math.round((Number(seconds) || 0) / 3600);
  return `${hours}h`;
}

function formatPercent(partial, total) {
  const part = Number(partial) || 0;
  const whole = Number(total) || 0;
  if (whole === 0) return "0%";
  return `${Math.round((part / whole) * 100)}%`;
}

function formatDuration(seconds) {
  const totalSeconds = Number(seconds) || 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function sanitize(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createLanguageBlock(language, totalSeconds) {
  if (!language) {
    return {
      name: "N/A",
      hours: "0h",
      percent: "0%",
    };
  }

  const seconds = Number(language.total_seconds) || 0;
  return {
    name: language.name || "Unknown",
    hours: formatHours(seconds),
    percent: formatPercent(seconds, totalSeconds),
  };
}

function prepareLabelData(stats = {}, slackId = "Unknown") {
  const totalSeconds = Number(stats.total_seconds) || 0;
  const languages = Array.isArray(stats.languages) ? stats.languages : [];

  const [topLanguage, secondLanguage, thirdLanguage] = [
    createLanguageBlock(languages[0], totalSeconds),
    createLanguageBlock(languages[1], totalSeconds),
    createLanguageBlock(languages[2], totalSeconds),
  ];

  return {
    username: stats.username || slackId,
    totalHours: formatNumber(Math.round(totalSeconds / 3600)),
    totalTime: stats.human_readable_total || formatDuration(totalSeconds),
    totalSeconds: formatNumber(totalSeconds),
    timeRange: stats.human_readable_range || "All Time",
    languagesCount: formatNumber(languages.length),
    topLanguage,
    secondLanguage,
    thirdLanguage,
  };
}

function buildLabelHtml(data) {
  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Hackatime Nutrition Label</title>
    <style>${TEMPLATE_STYLES}</style>
  </head>
  <body>
    <div class="nutrition-label">
      <div class="label-title">
        <h1>Coding Facts</h1>
      </div>
      <div class="label-subtitle">Amount Per Developer</div>
      <div class="serving-size">
        <span class="serving-size-text">Username:</span>
        <span>${sanitize(data.username)}</span>
      </div>
      <div class="amount-per-serving">ALL-TIME STATISTICS</div>
      <div class="calories">
        <span class="calories-label">Total Hours</span>
        <span class="calories-value">${sanitize(data.totalHours)}</span>
      </div>
      <div class="daily-value-header">% Daily Value*</div>

      <div class="nutrient-row medium-border">
        <span class="nutrient-name">Time Range</span>
        <span class="nutrient-value">${sanitize(data.timeRange)}</span>
      </div>

      <div class="nutrient-row">
        <span class="nutrient-name">Total Time</span>
        <span class="nutrient-value">${sanitize(data.totalTime)}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name">Total Seconds</span>
        <span class="nutrient-value">${sanitize(data.totalSeconds)}</span>
      </div>

      <div class="nutrient-row medium-border">
        <span class="nutrient-name">Top Language</span>
        <span class="nutrient-value">${sanitize(data.topLanguage.name)}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name indent">Time in Top Language</span>
        <span class="nutrient-value">${sanitize(data.topLanguage.hours)}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name indent">Languages Used</span>
        <span class="nutrient-value">${sanitize(data.languagesCount)}</span>
      </div>
      <div class="nutrient-row medium-border">
        <span class="nutrient-name indent">% of Total Time</span>
        <span class="nutrient-value">${sanitize(
          data.topLanguage.percent
        )}</span>
      </div>

      <div class="nutrient-row">
        <span class="nutrient-name">2nd Language</span>
        <span class="nutrient-value">${sanitize(
          data.secondLanguage.name
        )}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name indent">Time in 2nd Language</span>
        <span class="nutrient-value">${sanitize(
          data.secondLanguage.hours
        )}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name indent">% of Total Time</span>
        <span class="nutrient-value">${sanitize(
          data.secondLanguage.percent
        )}</span>
      </div>
      <div class="nutrient-row">
        <span class="nutrient-name">3rd Language</span>
        <span class="nutrient-value">${sanitize(data.thirdLanguage.name)}</span>
      </div>
      <div class="nutrient-row medium-border">
        <span class="nutrient-name indent">% of Total Time</span>
        <span class="nutrient-value">${sanitize(
          data.thirdLanguage.percent
        )}</span>
      </div>

      <div class="footer">
        <strong>*</strong> Values based on your Hackatime data. Your daily values may be higher or lower depending on your caffeine intake.
        <br /><br />
        <strong>Ingredients:</strong> Dedication, Curiosity, Caffeine, Late Night Sessions, Hacker Philosophy.
        <br /><br />
        Generated from <a href="https://hackatime.hackclub.com" target="_blank">Hackatime</a> data.
      </div>
    </div>
  </body>
</html>`;
  return html;
}

async function renderHtmlToPng(html) {
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 1200, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "networkidle0" });
    const elementHandle = await page.$(".nutrition-label");

    if (!elementHandle) {
      throw new Error("Unable to locate nutrition label in the rendered HTML");
    }

    const buffer = await elementHandle.screenshot({ omitBackground: false });
    await elementHandle.dispose();
    return buffer;
  } finally {
    await browser.close();
  }
}

async function generateNutritionLabel({ stats, slackId }) {
  const data = prepareLabelData(stats, slackId);
  const html = buildLabelHtml(data);
  return renderHtmlToPng(html);
}

module.exports = {
  buildLabelHtml,
  prepareLabelData,
  renderHtmlToPng,
  generateNutritionLabel,
};
