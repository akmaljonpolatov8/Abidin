/**
 * Simple file-based logger for ABIDiN POS
 * Logs to both console and file
 */
const fs = require("fs");
const path = require("path");

const LOG_LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

class Logger {
  constructor(logDir, options = {}) {
    this.logDir = logDir;
    this.level = LOG_LEVELS[options.level || "info"];
    this.maxFileSize = options.maxFileSize || 5 * 1024 * 1024; // 5MB
    this.maxFiles = options.maxFiles || 5;

    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }

    this.logFile = path.join(this.logDir, "abidin.log");
  }

  _formatMessage(level, message, meta = null) {
    const timestamp = new Date().toISOString();
    let logLine = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    if (meta) {
      logLine += ` | ${JSON.stringify(meta)}`;
    }
    return logLine;
  }

  _write(level, message, meta) {
    if (LOG_LEVELS[level] > this.level) return;

    const logLine = this._formatMessage(level, message, meta);

    // Console output
    if (level === "error") console.error(logLine);
    else if (level === "warn") console.warn(logLine);
    else console.log(logLine);

    // File output
    try {
      this._rotateIfNeeded();
      fs.appendFileSync(this.logFile, logLine + "\n", "utf8");
    } catch (e) {
      // Silent fail for file write
    }
  }

  _rotateIfNeeded() {
    try {
      if (!fs.existsSync(this.logFile)) return;
      const stats = fs.statSync(this.logFile);
      if (stats.size >= this.maxFileSize) {
        // Rotate files
        for (let i = this.maxFiles - 1; i > 0; i--) {
          const oldFile = `${this.logFile}.${i}`;
          const newFile = `${this.logFile}.${i + 1}`;
          if (fs.existsSync(oldFile)) {
            if (i === this.maxFiles - 1) {
              fs.unlinkSync(oldFile);
            } else {
              fs.renameSync(oldFile, newFile);
            }
          }
        }
        fs.renameSync(this.logFile, `${this.logFile}.1`);
      }
    } catch (e) {
      // Silent fail
    }
  }

  error(message, meta) { this._write("error", message, meta); }
  warn(message, meta) { this._write("warn", message, meta); }
  info(message, meta) { this._write("info", message, meta); }
  debug(message, meta) { this._write("debug", message, meta); }
}

let instance = null;

function createLogger(logDir, options) {
  instance = new Logger(logDir, options);
  return instance;
}

function getLogger() {
  if (!instance) {
    // Fallback logger that only logs to console
    instance = {
      error: (msg, meta) => console.error(`[ERROR] ${msg}`, meta || ""),
      warn: (msg, meta) => console.warn(`[WARN] ${msg}`, meta || ""),
      info: (msg, meta) => console.log(`[INFO] ${msg}`, meta || ""),
      debug: (msg, meta) => console.log(`[DEBUG] ${msg}`, meta || ""),
    };
  }
  return instance;
}

module.exports = { createLogger, getLogger, Logger };
