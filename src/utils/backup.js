/**
 * Automatic database backup system for ABIDiN POS
 * Creates daily backups and manages retention
 */
const fs = require("fs");
const path = require("path");

const MAX_BACKUPS = 7; // Keep last 7 backups
const BACKUP_INTERVAL = 4 * 60 * 60 * 1000; // Every 4 hours

class BackupManager {
  constructor(dbPath, backupDir) {
    this.dbPath = dbPath;
    this.backupDir = backupDir || path.join(path.dirname(dbPath), "backups");
    this.intervalId = null;

    // Ensure backup directory exists
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  /**
   * Create a backup of the database
   * @returns {{ success: boolean, path?: string, error?: string }}
   */
  createBackup() {
    try {
      if (!fs.existsSync(this.dbPath)) {
        return { success: false, error: "Database file not found" };
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const backupFileName = `abidin-backup-${timestamp}.sqlite`;
      const backupPath = path.join(this.backupDir, backupFileName);

      // Copy the database file
      fs.copyFileSync(this.dbPath, backupPath);

      // Also copy WAL file if exists
      const walPath = this.dbPath + "-wal";
      if (fs.existsSync(walPath)) {
        fs.copyFileSync(walPath, backupPath + "-wal");
      }

      // Clean old backups
      this.cleanOldBackups();

      return { success: true, path: backupPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Remove old backups, keeping only MAX_BACKUPS most recent
   */
  cleanOldBackups() {
    try {
      const files = fs.readdirSync(this.backupDir)
        .filter((f) => f.startsWith("abidin-backup-") && f.endsWith(".sqlite"))
        .sort()
        .reverse();

      if (files.length > MAX_BACKUPS) {
        const toDelete = files.slice(MAX_BACKUPS);
        for (const file of toDelete) {
          const filePath = path.join(this.backupDir, file);
          fs.unlinkSync(filePath);
          // Also remove WAL if exists
          const walPath = filePath + "-wal";
          if (fs.existsSync(walPath)) {
            fs.unlinkSync(walPath);
          }
        }
      }
    } catch (error) {
      // Silent fail for cleanup
    }
  }

  /**
   * Get list of available backups
   * @returns {Array<{ name: string, date: Date, size: number }>}
   */
  listBackups() {
    try {
      return fs.readdirSync(this.backupDir)
        .filter((f) => f.startsWith("abidin-backup-") && f.endsWith(".sqlite"))
        .map((f) => {
          const filePath = path.join(this.backupDir, f);
          const stats = fs.statSync(filePath);
          return {
            name: f,
            path: filePath,
            date: stats.mtime,
            size: stats.size,
          };
        })
        .sort((a, b) => b.date - a.date);
    } catch (error) {
      return [];
    }
  }

  /**
   * Start automatic backup schedule
   */
  startAutoBackup() {
    // Create initial backup
    this.createBackup();

    // Schedule periodic backups
    this.intervalId = setInterval(() => {
      this.createBackup();
    }, BACKUP_INTERVAL);
  }

  /**
   * Stop automatic backup schedule
   */
  stopAutoBackup() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /**
   * Restore from a backup file
   * @param {string} backupPath - Path to backup file
   * @returns {{ success: boolean, error?: string }}
   */
  restoreFromBackup(backupPath) {
    try {
      if (!fs.existsSync(backupPath)) {
        return { success: false, error: "Backup file not found" };
      }

      // Create a backup of current state before restoring
      const preRestoreBackup = this.createBackup();

      // Copy backup over current database
      fs.copyFileSync(backupPath, this.dbPath);

      // Remove WAL file to force fresh start
      const walPath = this.dbPath + "-wal";
      const shmPath = this.dbPath + "-shm";
      if (fs.existsSync(walPath)) fs.unlinkSync(walPath);
      if (fs.existsSync(shmPath)) fs.unlinkSync(shmPath);

      return { success: true, previousBackup: preRestoreBackup.path };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

module.exports = { BackupManager };
