/**
 * Secure password hashing using Node.js built-in crypto module (scrypt)
 * No external dependencies required
 */
const crypto = require("crypto");

const SALT_LENGTH = 16;
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

/**
 * Hash a password using scrypt
 * @param {string} password - Plain text password
 * @returns {string} - Format: "salt:hash" (hex encoded)
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LENGTH).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, KEY_LENGTH, SCRYPT_OPTIONS).toString("hex");
  return `${salt}:${hash}`;
}

/**
 * Verify a password against a stored hash
 * @param {string} password - Plain text password to verify
 * @param {string} storedHash - Stored hash in format "salt:hash"
 * @returns {boolean} - True if password matches
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) {
    // Legacy plain text comparison (for migration)
    return password === storedHash;
  }
  const [salt, hash] = storedHash.split(":");
  const derivedHash = crypto.scryptSync(String(password), salt, KEY_LENGTH, SCRYPT_OPTIONS).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derivedHash, "hex"));
}

/**
 * Check if a stored password is already hashed
 * @param {string} storedPassword - The stored password string
 * @returns {boolean} - True if it looks like a hashed password
 */
function isHashed(storedPassword) {
  if (!storedPassword) return false;
  const parts = storedPassword.split(":");
  return parts.length === 2 && parts[0].length === SALT_LENGTH * 2 && parts[1].length === KEY_LENGTH * 2;
}

module.exports = {
  hashPassword,
  verifyPassword,
  isHashed,
};
