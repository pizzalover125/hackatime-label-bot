require("dotenv").config();
const { App } = require("@slack/bolt");
const { generateNutritionLabel } = require("./labelGenerator");

const HACKATIME_BASE_URL =
  process.env.HACKATIME_BASE_URL || "https://hackatime.hackclub.com";

let cachedFetch;
const fetchImpl = global.fetch
  ? (...args) => global.fetch(...args)
  : async (...args) => {
      if (!cachedFetch) {
        const { default: fetch } = await import("node-fetch");
        cachedFetch = fetch;
      }
      return cachedFetch(...args);
    };

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
});

async function fetchHackatimeStats(slackId) {
  const url = `${HACKATIME_BASE_URL}/api/v1/users/${slackId}/stats`;
  const response = await fetchImpl(url);

  if (!response.ok) {
    throw new Error(`Hackatime API responded with ${response.status}`);
  }

  const payload = await response.json();
  const stats = payload?.data || payload;

  if (!stats || Object.keys(stats).length === 0) {
    throw new Error("No Hackatime stats were found for that Slack ID");
  }

  return stats;
}

app.event("app_mention", async ({ event, say, client, logger }) => {
  const threadTs = event.thread_ts || event.ts;
  const slackId = event.user;
  const channelId = event.channel;

  let statusMessage;
  try {
    statusMessage = await say({
      text: `Fetching your Hackatime nutrition facts, <@${slackId}>…`,
      thread_ts: threadTs,
    });

    const stats = await fetchHackatimeStats(slackId);
    const rawImageBuffer = await generateNutritionLabel({ stats, slackId });
    const imageBuffer = Buffer.isBuffer(rawImageBuffer)
      ? rawImageBuffer
      : Buffer.from(rawImageBuffer);
    const username = stats.username || slackId;

    await client.files.uploadV2({
      channel_id: channelId,
      thread_ts: threadTs,
      initial_comment: `Here’s your Hackatime nutrition label, <@${slackId}>!`,
      file_uploads: [
        {
          filename: `hackatime-${username}.png`,
          title: "Hackatime Nutrition Label",
          file: imageBuffer,
        },
      ],
    });

    if (statusMessage?.ts) {
      try {
        await client.chat.delete({ channel: channelId, ts: statusMessage.ts });
      } catch (deleteError) {
        logger?.warn("Unable to delete status message", deleteError);
      }
    }
  } catch (error) {
    logger?.error(error);

    const errorText =
      "I couldn’t generate your Hackatime label right now. " +
      `(${error.message})`;

    if (statusMessage?.ts) {
      try {
        await client.chat.update({
          channel: channelId,
          ts: statusMessage.ts,
          text: errorText,
        });
      } catch (updateError) {
        logger?.warn("Unable to update status message", updateError);
        await say({ text: errorText, thread_ts: threadTs });
      }
    } else {
      await say({ text: errorText, thread_ts: threadTs });
    }
  }
});

(async () => {
  await app.start(process.env.PORT || 3000);
  console.log("⚡️ Bolt app is running!");
})();
