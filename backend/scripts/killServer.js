const { exec } = require("child_process");

const port = process.env.PORT || 3000;
const platform = process.platform;

function killOnWindows() {
  const cmd = `netstat -ano | findstr :${port}`;
  exec(cmd, (err, stdout) => {
    if (err || !stdout) {
      return;
    }

    const lines = stdout.split(/\r?\n/).filter(Boolean);
    const pids = new Set();

    for (const line of lines) {
      // Example line: TCP    0.0.0.0:3000      0.0.0.0:0      LISTENING       1234
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && !Number.isNaN(Number(pid))) {
        pids.add(pid);
      }
    }

    for (const pid of pids) {
      exec(`taskkill /PID ${pid} /F`, () => {
        // Ignore errors; process may already be gone.
      });
    }
  });
}

function killOnUnix() {
  const cmd = `lsof -ti tcp:${port}`;
  exec(cmd, (err, stdout) => {
    if (err || !stdout) {
      return;
    }
    const pids = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const pid of pids) {
      exec(`kill -9 ${pid}`, () => {});
    }
  });
}

if (platform === "win32") {
  killOnWindows();
} else {
  killOnUnix();
}

