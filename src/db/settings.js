/**
 * Settings database module
 */
function createSettingsModule(db) {
  const stmts = {
    get: db.prepare("SELECT value FROM settings WHERE key = ?"),
    set: db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)"),
  };

  return {
    getSetting(key) {
      const row = stmts.get.get(key);
      return row ? row.value : null;
    },
    setSetting(key, value) {
      stmts.set.run(key, value);
    },
    getStoreSettings() {
      return {
        storeName: this.getSetting("store_name") || "Blokpost",
        storePhone: this.getSetting("store_phone") || "",
        storeAddress: this.getSetting("store_address") || "",
        receiptFooter: this.getSetting("receipt_footer") || "Rahmat! Yana keling!",
        storeLogo: this.getSetting("store_logo"),
      };
    },
    setStoreSettings(settings) {
      if (settings.storeName !== undefined) this.setSetting("store_name", settings.storeName);
      if (settings.storePhone !== undefined) this.setSetting("store_phone", settings.storePhone);
      if (settings.storeAddress !== undefined) this.setSetting("store_address", settings.storeAddress);
      if (settings.receiptFooter !== undefined) this.setSetting("receipt_footer", settings.receiptFooter);
      if (settings.storeLogo !== undefined) this.setSetting("store_logo", settings.storeLogo);
    },
  };
}

module.exports = { createSettingsModule };
