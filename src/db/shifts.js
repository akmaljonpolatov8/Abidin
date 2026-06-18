/**
 * Shifts database module
 */
function createShiftsModule(db) {
  const stmts = {
    insert: db.prepare("INSERT INTO shifts (cashier_id, started_at, status) VALUES (@cashier_id, @started_at, 'open')"),
    getOpen: db.prepare("SELECT * FROM shifts WHERE status = 'open' LIMIT 1"),
    getById: db.prepare("SELECT * FROM shifts WHERE id = ? LIMIT 1"),
    close: db.prepare("UPDATE shifts SET ended_at=@ended_at, total_sales=@total_sales, naqt=@naqt, plastik=@plastik, click=@click, nasiya=@nasiya, transaction_count=@transaction_count, profit=@profit, status=@status WHERE id=@id"),
    history: db.prepare("SELECT * FROM shifts WHERE status = 'closed' ORDER BY ended_at DESC LIMIT ?"),
  };

  function mapShift(s) {
    if (!s) return null;
    return {
      id: s.id, cashierId: s.cashier_id, startedAt: s.started_at, endedAt: s.ended_at,
      totalSales: s.total_sales, naqt: s.naqt, plastik: s.plastik, click: s.click,
      nasiya: s.nasiya, transactionCount: s.transaction_count, profit: s.profit, status: s.status,
      started_at: s.started_at, // backward compat
    };
  }

  return {
    createShift(cashierId) {
      const result = stmts.insert.run({ cashier_id: cashierId, started_at: new Date().toISOString() });
      return mapShift(stmts.getById.get(result.lastInsertRowid));
    },
    getOpenShift() {
      return mapShift(stmts.getOpen.get());
    },
    getShiftById(id) {
      return mapShift(stmts.getById.get(Number(id)));
    },
    closeShift(shiftId, totals) {
      const shift = stmts.getById.get(Number(shiftId));
      if (!shift) throw new Error("Smena topilmadi");
      stmts.close.run({
        ended_at: new Date().toISOString(),
        total_sales: totals.totalSales || totals.total_sales || 0,
        naqt: totals.naqt || 0,
        plastik: totals.plastik || 0,
        click: totals.click || 0,
        nasiya: totals.nasiya || 0,
        transaction_count: totals.transactionCount || totals.transaction_count || 0,
        profit: totals.profit || 0,
        status: "closed",
        id: Number(shiftId),
      });
      return mapShift(stmts.getById.get(Number(shiftId)));
    },
    getShiftHistory(limit = 20) {
      return stmts.history.all(Number(limit)).map(mapShift);
    },
  };
}

module.exports = { createShiftsModule };
