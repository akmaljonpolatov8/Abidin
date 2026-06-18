/**
 * Credits/Nasiya database module
 */
function createCreditsModule(db) {
  const stmts = {
    list: db.prepare("SELECT * FROM credits ORDER BY created_at DESC"),
    getById: db.prepare("SELECT * FROM credits WHERE id = ? LIMIT 1"),
    insert: db.prepare("INSERT INTO credits (customer_name, customer_phone, total_amount, paid_amount, remaining, sale_id, status) VALUES (@customer_name, @customer_phone, @total_amount, @paid_amount, @remaining, @sale_id, 'active')"),
    update: db.prepare("UPDATE credits SET paid_amount=@paid_amount, remaining=@remaining, status=@status, total_amount=@total_amount WHERE id=@id"),
    insertTransaction: db.prepare("INSERT INTO credit_transactions (credit_id, type, amount, balance_after, note) VALUES (@credit_id, @type, @amount, @balance_after, @note)"),
    getTransactions: db.prepare("SELECT * FROM credit_transactions WHERE credit_id = ? ORDER BY created_at DESC"),
    getLastCode: db.prepare("SELECT customer_code FROM credits WHERE customer_code IS NOT NULL ORDER BY id DESC LIMIT 1"),
    updateCode: db.prepare("UPDATE credits SET customer_code = ? WHERE id = ?"),
  };

  function mapCredit(row) {
    if (!row) return null;
    return {
      id: row.id, customerCode: row.customer_code, customerName: row.customer_name,
      customerPhone: row.customer_phone, totalAmount: row.total_amount,
      paidAmount: row.paid_amount, remaining: row.remaining,
      saleId: row.sale_id, createdAt: row.created_at, status: row.status,
    };
  }

  function generateNextCode() {
    const lastCode = stmts.getLastCode.get();
    if (lastCode && lastCode.customer_code) {
      const num = parseInt(lastCode.customer_code.replace("#", ""), 10);
      return "#" + String(num + 1).padStart(4, "0");
    }
    return "#0001";
  }

  return {
    getCreditList() {
      return stmts.list.all().map(mapCredit);
    },

    getCreditById(id) {
      return mapCredit(stmts.getById.get(Number(id)));
    },

    addCreditPayment(id, amount) {
      const credit = stmts.getById.get(Number(id));
      if (!credit) throw new Error("Nasiya topilmadi");
      const numAmount = Number(amount);
      if (numAmount <= 0) throw new Error("To'lov miqdori musbat bo'lishi kerak");
      if (numAmount > credit.remaining) throw new Error("To'lov qarz summasidan oshmasligi kerak");

      const newPaid = credit.paid_amount + numAmount;
      const newRemaining = credit.total_amount - newPaid;
      const newStatus = newRemaining <= 0 ? "paid" : "active";
      stmts.update.run({ id: Number(id), paid_amount: newPaid, remaining: newRemaining, status: newStatus, total_amount: credit.total_amount });
      stmts.insertTransaction.run({ credit_id: Number(id), type: "payment", amount: numAmount, balance_after: newRemaining, note: "To'lov" });
      return mapCredit(stmts.getById.get(Number(id)));
    },

    addCreditDebt(id, amount, note = "") {
      const credit = stmts.getById.get(Number(id));
      if (!credit) throw new Error("Nasiya topilmadi");
      const numAmount = Number(amount);
      if (numAmount <= 0) throw new Error("Qarz miqdori musbat bo'lishi kerak");

      const newTotal = credit.total_amount + numAmount;
      const newRemaining = newTotal - credit.paid_amount;
      stmts.update.run({ id: Number(id), paid_amount: credit.paid_amount, remaining: newRemaining, status: "active", total_amount: newTotal });
      stmts.insertTransaction.run({ credit_id: Number(id), type: "debt", amount: numAmount, balance_after: newRemaining, note: note || "Yangi qarz" });
      return mapCredit(stmts.getById.get(Number(id)));
    },

    getCreditTransactions(creditId) {
      return stmts.getTransactions.all(Number(creditId)).map((r) => ({
        id: r.id, creditId: r.credit_id, type: r.type, amount: r.amount,
        balanceAfter: r.balance_after, note: r.note, createdAt: r.created_at,
      }));
    },

    getOrCreateCredit(customerName, customerPhone, saleId) {
      if (customerPhone) {
        const existing = db.prepare("SELECT * FROM credits WHERE customer_phone = ? AND status = 'active' LIMIT 1").get(String(customerPhone));
        if (existing) return mapCredit(existing);
      }
      const newCode = generateNextCode();
      const result = stmts.insert.run({ customer_name: customerName, customer_phone: customerPhone || null, total_amount: 0, paid_amount: 0, remaining: 0, sale_id: saleId });
      const creditId = result.lastInsertRowid;
      stmts.updateCode.run(newCode, creditId);
      return mapCredit(stmts.getById.get(creditId));
    },

    createNewCredit(customerName, customerPhone, initialAmount, note = "") {
      const newCode = generateNextCode();
      const amount = Number(initialAmount) || 0;
      const result = stmts.insert.run({ customer_name: customerName, customer_phone: customerPhone || null, total_amount: amount, paid_amount: 0, remaining: amount, sale_id: null });
      const creditId = result.lastInsertRowid;
      stmts.updateCode.run(newCode, creditId);
      if (amount > 0) {
        stmts.insertTransaction.run({ credit_id: creditId, type: "debt", amount, balance_after: amount, note: note || "Yangi nasiya" });
      }
      return mapCredit(stmts.getById.get(creditId));
    },
  };
}

module.exports = { createCreditsModule };
