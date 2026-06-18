/**
 * ESC/POS Thermal Printer Integration for ABIDiN POS
 * Supports USB thermal printers via serial port or raw USB
 */

// ESC/POS Command Constants
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

const COMMANDS = {
  INIT: Buffer.from([ESC, 0x40]), // Initialize printer
  CUT: Buffer.from([GS, 0x56, 0x00]), // Full cut
  PARTIAL_CUT: Buffer.from([GS, 0x56, 0x01]), // Partial cut
  ALIGN_CENTER: Buffer.from([ESC, 0x61, 0x01]),
  ALIGN_LEFT: Buffer.from([ESC, 0x61, 0x00]),
  ALIGN_RIGHT: Buffer.from([ESC, 0x61, 0x02]),
  BOLD_ON: Buffer.from([ESC, 0x45, 0x01]),
  BOLD_OFF: Buffer.from([ESC, 0x45, 0x00]),
  DOUBLE_HEIGHT: Buffer.from([ESC, 0x21, 0x10]),
  DOUBLE_WIDTH: Buffer.from([ESC, 0x21, 0x20]),
  DOUBLE_SIZE: Buffer.from([ESC, 0x21, 0x30]),
  NORMAL_SIZE: Buffer.from([ESC, 0x21, 0x00]),
  UNDERLINE_ON: Buffer.from([ESC, 0x2d, 0x01]),
  UNDERLINE_OFF: Buffer.from([ESC, 0x2d, 0x00]),
  FEED_LINE: Buffer.from([LF]),
  FEED_3_LINES: Buffer.from([ESC, 0x64, 0x03]),
  FEED_5_LINES: Buffer.from([ESC, 0x64, 0x05]),
};

/**
 * Generate receipt buffer for ESC/POS printer
 */
function generateReceiptBuffer(receipt, storeSettings = {}) {
  const buffers = [];

  const push = (buf) => buffers.push(buf);
  const text = (str) => push(Buffer.from(str + "\n", "utf8"));
  const line = (char = "-", length = 32) => text(char.repeat(length));

  // Initialize
  push(COMMANDS.INIT);

  // Store header
  push(COMMANDS.ALIGN_CENTER);
  push(COMMANDS.DOUBLE_SIZE);
  text(storeSettings.storeName || "ABIDIN");
  push(COMMANDS.NORMAL_SIZE);

  if (storeSettings.storeAddress) {
    text(storeSettings.storeAddress);
  }
  if (storeSettings.storePhone) {
    text(`Tel: ${storeSettings.storePhone}`);
  }

  line("=");
  push(COMMANDS.ALIGN_LEFT);

  // Sale info
  push(COMMANDS.BOLD_ON);
  text(`Chek #${receipt.sale.id}`);
  push(COMMANDS.BOLD_OFF);

  const saleDate = new Date(receipt.sale.sold_at);
  text(`Sana: ${saleDate.toLocaleDateString("uz-UZ")}`);
  text(`Vaqt: ${saleDate.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}`);

  if (receipt.sale.payment_type) {
    const paymentLabels = { naqt: "Naqd", karta: "Karta", click: "Click" };
    text(`To'lov: ${paymentLabels[receipt.sale.payment_type] || receipt.sale.payment_type}`);
  }

  line("-");

  // Items
  for (const item of receipt.items) {
    const name = item.name.length > 20 ? item.name.substring(0, 20) + "..." : item.name;
    text(name);
    const qty = item.quantity;
    const price = formatMoney(item.price_at_sale);
    const total = formatMoney(item.subtotal);
    text(`  ${qty} x ${price} = ${total}`);
    if (item.discount_percent > 0) {
      text(`  Chegirma: -${item.discount_percent}%`);
    }
  }

  line("-");

  // Totals
  push(COMMANDS.BOLD_ON);
  if (receipt.sale.discount_total > 0) {
    text(`Chegirma: -${formatMoney(receipt.sale.discount_total)} so'm`);
  }
  push(COMMANDS.DOUBLE_HEIGHT);
  text(`JAMI: ${formatMoney(receipt.sale.total)} so'm`);
  push(COMMANDS.NORMAL_SIZE);
  push(COMMANDS.BOLD_OFF);

  line("=");

  // Footer
  push(COMMANDS.ALIGN_CENTER);
  text(storeSettings.receiptFooter || "Rahmat! Yana keling!");
  text(`${saleDate.toLocaleDateString("uz-UZ")} ${saleDate.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}`);

  // Feed and cut
  push(COMMANDS.FEED_5_LINES);
  push(COMMANDS.CUT);

  return Buffer.concat(buffers);
}

/**
 * Generate receipt as plain text (for preview/fallback)
 */
function generateReceiptText(receipt, storeSettings = {}) {
  const lines = [];
  const WIDTH = 32;
  const center = (str) => {
    const pad = Math.max(0, Math.floor((WIDTH - str.length) / 2));
    return " ".repeat(pad) + str;
  };
  const rightAlign = (left, right) => {
    const spaces = Math.max(1, WIDTH - left.length - right.length);
    return left + " ".repeat(spaces) + right;
  };

  // Header
  lines.push(center(storeSettings.storeName || "ABIDIN"));
  if (storeSettings.storeAddress) lines.push(center(storeSettings.storeAddress));
  if (storeSettings.storePhone) lines.push(center(`Tel: ${storeSettings.storePhone}`));
  lines.push("=".repeat(WIDTH));

  // Sale info
  lines.push(`Chek #${receipt.sale.id}`);
  const saleDate = new Date(receipt.sale.sold_at);
  lines.push(`Sana: ${saleDate.toLocaleDateString("uz-UZ")} ${saleDate.toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })}`);

  const paymentLabels = { naqt: "Naqd", karta: "Karta", click: "Click" };
  if (receipt.sale.payment_type) {
    lines.push(`To'lov: ${paymentLabels[receipt.sale.payment_type] || receipt.sale.payment_type}`);
  }

  lines.push("-".repeat(WIDTH));

  // Items
  for (const item of receipt.items) {
    lines.push(item.name);
    const detail = `  ${item.quantity} x ${formatMoney(item.price_at_sale)}`;
    const total = `${formatMoney(item.subtotal)}`;
    lines.push(rightAlign(detail, total));
    if (item.discount_percent > 0) {
      lines.push(`  Chegirma: -${item.discount_percent}%`);
    }
  }

  lines.push("-".repeat(WIDTH));

  // Totals
  if (receipt.sale.discount_total > 0) {
    lines.push(rightAlign("Chegirma:", `-${formatMoney(receipt.sale.discount_total)}`));
  }
  lines.push(rightAlign("JAMI:", `${formatMoney(receipt.sale.total)} so'm`));
  lines.push("=".repeat(WIDTH));

  // Footer
  lines.push("");
  lines.push(center(storeSettings.receiptFooter || "Rahmat! Yana keling!"));
  lines.push("");

  return lines.join("\n");
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("uz-UZ");
}

/**
 * Print receipt using system default printer (Windows)
 * Falls back to file write if no printer available
 */
async function printReceipt(receipt, storeSettings, printerName = null) {
  try {
    const text = generateReceiptText(receipt, storeSettings);

    // On Windows, we can use raw printing via child_process
    const { execSync } = require("child_process");
    const fs = require("fs");
    const path = require("path");
    const os = require("os");

    const tempFile = path.join(os.tmpdir(), `abidin-receipt-${Date.now()}.txt`);
    fs.writeFileSync(tempFile, text, "utf8");

    if (process.platform === "win32") {
      const printer = printerName || getDefaultPrinter();
      if (printer) {
        execSync(`print /D:"${printer}" "${tempFile}"`, { windowsHide: true });
      } else {
        // Fallback: open with notepad for manual printing
        execSync(`notepad /p "${tempFile}"`, { windowsHide: true });
      }
    }

    // Cleanup temp file after a delay
    setTimeout(() => {
      try { fs.unlinkSync(tempFile); } catch (e) { /* ignore */ }
    }, 5000);

    return { success: true, text };
  } catch (error) {
    return { success: false, error: error.message, text: generateReceiptText(receipt, storeSettings) };
  }
}

function getDefaultPrinter() {
  try {
    if (process.platform === "win32") {
      const { execSync } = require("child_process");
      const output = execSync(
        'wmic printer where "Default=True" get Name /value',
        { encoding: "utf8", windowsHide: true }
      );
      const match = output.match(/Name=(.+)/);
      return match ? match[1].trim() : null;
    }
    return null;
  } catch (e) {
    return null;
  }
}

module.exports = {
  generateReceiptBuffer,
  generateReceiptText,
  printReceipt,
  getDefaultPrinter,
  COMMANDS,
};
