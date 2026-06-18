/**
 * Data validation utilities for ABIDiN POS
 */

class ValidationError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

/**
 * Validate product payload
 */
function validateProduct(payload) {
  const errors = [];

  const name = String(payload?.name || "").trim();
  if (!name) errors.push("Mahsulot nomi kiritilmagan");
  if (name.length > 200) errors.push("Mahsulot nomi juda uzun (max 200)");

  const barcode = String(payload?.barcode || "").trim();
  if (!barcode) errors.push("Shtrix-kod kiritilmagan");
  if (barcode.length > 50) errors.push("Shtrix-kod juda uzun (max 50)");

  const price = Number(payload?.price);
  if (!Number.isFinite(price) || price < 0) errors.push("Narx noto'g'ri");
  if (price > 999999999) errors.push("Narx juda katta");

  const stock = Number(payload?.stock ?? 0);
  if (!Number.isFinite(stock) || stock < 0) errors.push("Qoldiq miqdori noto'g'ri");

  const unit = payload?.unit;
  if (unit && !["dona", "kg"].includes(unit)) errors.push("Birlik noto'g'ri (dona yoki kg)");

  const costPrice = Number(payload?.cost_price ?? 0);
  if (!Number.isFinite(costPrice) || costPrice < 0) errors.push("Tannarx noto'g'ri");

  const discountPercent = Number(payload?.discount_percent ?? 0);
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    errors.push("Chegirma foizi 0-100 orasida bo'lishi kerak");
  }

  if (payload?.expiry_date) {
    const date = new Date(payload.expiry_date);
    if (isNaN(date.getTime())) errors.push("Muddat sanasi noto'g'ri");
  }

  if (errors.length > 0) {
    throw new ValidationError(errors.join("; "));
  }

  return {
    name,
    barcode,
    price: Number(price.toFixed(2)),
    stock: unit === "kg" ? Number(stock.toFixed(3)) : Math.floor(stock),
    unit: unit === "kg" ? "kg" : "dona",
    cost_price: Number(costPrice.toFixed(2)),
    discount_percent: Math.min(100, Math.max(0, discountPercent)),
    expiry_date: payload?.expiry_date || null,
  };
}

/**
 * Validate sale cart items
 */
function validateCartItems(cartItems) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new ValidationError("Savat bo'sh");
  }

  if (cartItems.length > 100) {
    throw new ValidationError("Savatda juda ko'p mahsulot (max 100)");
  }

  return cartItems.map((item, index) => {
    const productId = Number(item.product_id ?? item.id);
    if (!productId || !Number.isInteger(productId)) {
      throw new ValidationError(`Mahsulot #${index + 1}: ID noto'g'ri`);
    }

    const quantity = Number(item.quantity ?? 0);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new ValidationError(`Mahsulot #${index + 1}: Miqdor noto'g'ri`);
    }

    const priceAtSale = Number(item.price_at_sale ?? item.price ?? 0);
    if (!Number.isFinite(priceAtSale) || priceAtSale < 0) {
      throw new ValidationError(`Mahsulot #${index + 1}: Narx noto'g'ri`);
    }

    const discountPercent = Number(item.discount_percent ?? 0);
    if (discountPercent < 0 || discountPercent > 100) {
      throw new ValidationError(`Mahsulot #${index + 1}: Chegirma noto'g'ri`);
    }

    return {
      productId,
      quantity,
      priceAtSale,
      discountPercent,
      unit: item.unit || "dona",
      saleType: item.sale_type || "cash",
      customerName: item.customer_name || null,
      customerPhone: item.customer_phone || null,
      customerId: item.customer_id || null,
      paidAmount: Number(item.paid_amount || 0),
      paymentType: item.payment_type || "naqt",
    };
  });
}

/**
 * Validate user creation
 */
function validateUser(username, password, role) {
  const errors = [];

  const cleanUsername = String(username || "").trim().toLowerCase();
  if (!cleanUsername) errors.push("Foydalanuvchi nomi kiritilmagan");
  if (cleanUsername.length < 3) errors.push("Foydalanuvchi nomi kamida 3 ta belgi bo'lishi kerak");
  if (cleanUsername.length > 30) errors.push("Foydalanuvchi nomi juda uzun");
  if (!/^[a-z0-9_]+$/.test(cleanUsername)) errors.push("Foydalanuvchi nomi faqat lotin harflari, raqamlar va _ bo'lishi mumkin");

  if (!password) errors.push("Parol kiritilmagan");
  if (password && password.length < 4) errors.push("Parol kamida 4 ta belgi bo'lishi kerak");
  if (password && password.length > 100) errors.push("Parol juda uzun");

  if (role && !["admin", "kassir"].includes(role)) errors.push("Rol noto'g'ri");

  if (errors.length > 0) {
    throw new ValidationError(errors.join("; "));
  }

  return {
    username: cleanUsername,
    password,
    role: role || "kassir",
  };
}

/**
 * Validate credit payment
 */
function validateCreditPayment(amount, remaining) {
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    throw new ValidationError("To'lov miqdori musbat bo'lishi kerak");
  }
  if (numAmount > remaining) {
    throw new ValidationError("To'lov miqdori qarz summasidan oshmasligi kerak");
  }
  return numAmount;
}

/**
 * Validate customer data
 */
function validateCustomer(name, phone) {
  const errors = [];

  const cleanName = String(name || "").trim();
  if (!cleanName) errors.push("Mijoz ismi kiritilmagan");
  if (cleanName.length > 100) errors.push("Ism juda uzun");

  let cleanPhone = null;
  if (phone) {
    cleanPhone = String(phone).trim().replace(/\s+/g, "");
    if (cleanPhone.length > 0 && cleanPhone.length < 9) {
      errors.push("Telefon raqami juda qisqa");
    }
    if (cleanPhone.length > 20) {
      errors.push("Telefon raqami juda uzun");
    }
  }

  if (errors.length > 0) {
    throw new ValidationError(errors.join("; "));
  }

  return { name: cleanName, phone: cleanPhone };
}

module.exports = {
  ValidationError,
  validateProduct,
  validateCartItems,
  validateUser,
  validateCreditPayment,
  validateCustomer,
};
