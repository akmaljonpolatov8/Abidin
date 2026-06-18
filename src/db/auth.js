/**
 * Authentication database module
 */
const { hashPassword, verifyPassword } = require("../utils/crypto");
const { validateUser } = require("../utils/validator");
const { getLogger } = require("../utils/logger");

function createAuthModule(db) {
  const stmts = {
    getUserByUsername: db.prepare("SELECT * FROM users WHERE username = ? LIMIT 1"),
    createUser: db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)"),
    listUsers: db.prepare("SELECT id, username, role, created_at FROM users ORDER BY created_at DESC"),
    deleteUser: db.prepare("DELETE FROM users WHERE id = ?"),
    updatePassword: db.prepare("UPDATE users SET password = ? WHERE username = ?"),
    getAdminUser: db.prepare("SELECT * FROM users WHERE role = 'admin' LIMIT 1"),
    insertAuditLog: db.prepare("INSERT INTO audit_log (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)"),
  };

  return {
    login(username, password) {
      const logger = getLogger();
      const user = stmts.getUserByUsername.get(String(username).trim().toLowerCase());
      if (!user) {
        logger.warn("Login failed: user not found", { username });
        return null;
      }

      const isValid = verifyPassword(String(password), user.password);
      if (!isValid) {
        logger.warn("Login failed: wrong password", { username });
        return null;
      }

      logger.info("Login successful", { username, role: user.role });
      return { id: user.id, username: user.username, role: user.role };
    },

    verifyAdminPassword(password) {
      const admin = stmts.getAdminUser.get();
      if (!admin) return false;
      return verifyPassword(String(password), admin.password);
    },

    createUser(username, password, role) {
      const validated = validateUser(username, password, role);
      const existing = stmts.getUserByUsername.get(validated.username);
      if (existing) throw new Error("Bunday foydalanuvchi mavjud");

      const hashedPassword = hashPassword(validated.password);
      const result = stmts.createUser.run(validated.username, hashedPassword, validated.role);

      const logger = getLogger();
      logger.info("User created", { username: validated.username, role: validated.role });

      return { id: result.lastInsertRowid, username: validated.username, role: validated.role };
    },

    listUsers() {
      return stmts.listUsers.all();
    },

    deleteUser(id) {
      const user = db.prepare("SELECT id, role FROM users WHERE id = ?").get(Number(id));
      if (!user) throw new Error("Foydalanuvchi topilmadi");
      if (user.role === "admin") {
        const adminCount = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get();
        if (adminCount.cnt <= 1) throw new Error("Oxirgi adminni o'chirib bo'lmaydi");
      }
      stmts.deleteUser.run(Number(id));
      return { success: true };
    },

    changePassword(username, currentPassword, newPassword) {
      const user = stmts.getUserByUsername.get(String(username).trim().toLowerCase());
      if (!user) throw new Error("Foydalanuvchi topilmadi");

      const isValid = verifyPassword(String(currentPassword), user.password);
      if (!isValid) throw new Error("Joriy parol noto'g'ri");

      if (!newPassword || newPassword.length < 4) {
        throw new Error("Yangi parol kamida 4 ta belgi bo'lishi kerak");
      }

      const hashedNew = hashPassword(String(newPassword));
      stmts.updatePassword.run(hashedNew, user.username);

      const logger = getLogger();
      logger.info("Password changed", { username });

      return { success: true };
    },

    addAuditLog(userId, action, entityType, entityId, details) {
      stmts.insertAuditLog.run(userId, action, entityType, entityId, details ? JSON.stringify(details) : null);
    },
  };
}

module.exports = { createAuthModule };
