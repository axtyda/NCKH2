require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../mongodb");
const configService = require("../services/configService");
const Session = require("../models/Session");
const Lot = require("../models/Lot");

async function main() {
  try {
    await connectDB();
    await configService.init();

    const lots = await Lot.find({}).lean();
    const report = [];

    // Check lot.ongoing_count vs actual ongoing sessions per lot
    for (const lot of lots) {
      const count = await Session.countDocuments({ lot_id: lot.lot_id, status: "ongoing" });
      if (count !== (lot.ongoing_count || 0)) {
        report.push({
          type: "lot_count_drift",
          lot_id: lot.lot_id,
          lot_ongoing_count: lot.ongoing_count || 0,
          actual_ongoing_sessions: count,
        });
      }
    }

    // Find very old ongoing sessions (potentially stuck)
    const thresholdHours = Number(configService.get("session_stuck_threshold_hours")) || 24;
    const since = new Date(Date.now() - thresholdHours * 60 * 60 * 1000);
    const oldSessions = await Session.find({
      status: "ongoing",
      start_time: { $lte: since },
    })
      .select("session_id user_id lot_id start_time")
      .lean();

    if (oldSessions.length) {
      report.push({
        type: "stuck_sessions",
        threshold_hours: thresholdHours,
        sessions: oldSessions,
      });
    }

    console.log(JSON.stringify({ ok: true, report }, null, 2));
  } catch (err) {
    console.error("checkSessionLotDrift failed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

if (require.main === module) {
  main();
}

