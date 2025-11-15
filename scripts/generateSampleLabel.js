const fs = require("fs");
const path = require("path");
const { generateNutritionLabel } = require("../labelGenerator");

const sampleStats = {
  username: "Sample Hacker",
  total_seconds: 456789,
  human_readable_total: "126h 53m",
  human_readable_range: "All Time",
  languages: [
    { name: "JavaScript", total_seconds: 210000 },
    { name: "Python", total_seconds: 150000 },
    { name: "C++", total_seconds: 80000 },
  ],
};

(async () => {
  try {
    const buffer = await generateNutritionLabel({
      stats: sampleStats,
      slackId: "U12345678",
    });

    const outputPath = path.join(__dirname, "..", "sample-label.png");
    await fs.promises.writeFile(outputPath, buffer);
    console.log(`Saved sample nutrition label to ${outputPath}`);
  } catch (error) {
    console.error("Unable to create sample label:", error);
    process.exit(1);
  }
})();
