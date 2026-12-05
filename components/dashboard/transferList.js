import { useState } from "react";
import { supabase } from "../lib/supabase";
import { checksThisMonth, formatDollars, formatShortDate, parseSpentOn } from "../lib/leftover";

function onDisplayedCheck(row, check) {
  if (!row?.transferred_on || !check) return false;
  const date = parseSpentOn(row.transferred_on);
  return date >= check.received && date < check.payday;
}

export default function TransferList({ transfers, expenses, paycheck, onChanged }) {
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState(null);
  const checks = checksThisMonth(paycheck, expenses, new Date(), [], transfers);
  const current = checks.find((check) => check.current) || checks[0];
  const rows = (transfers || [])
    .filter((row) => onDisplayedCheck(row, current))
    .sort((a, b) => {
      const byDate = String(b.transferred_on).localeCompare(String(a.transferred_on));
      if (byDate !== 0) return byDate;
      return Number(b.id) - Number(a.id);
    });

  const removeTransfer = async (row) => {
    const expense = expenses.find((item) => item.id === row.expense_id);
    if (!expense) {
      setError("That payment app is no longer here.");
      return;
    }

    const amount = Math.round(Number(row.amount) * 100) / 100;
    const balance =
      expense.remaining_balance == null || expense.remaining_balance === ""
        ? 0
        : Number(expense.remaining_balance);
    const nextBalance = Math.round((row.direction === "RECEIVED" ? balance - amount : balance + amount) * 100) / 100;
    if (nextBalance < 0) {
      setError("Deleting that would take the balance below zero.");
      return;
    }

    setPendingId(row.id);
    setError("");

    const { error: updateError } = await supabase
      .from("expenses")
      .update({ remaining_balance: nextBalance })
      .eq("id", expense.id);

    if (updateError) {
      setPendingId(null);
      setError(updateError.message);
      return;
    }

    const { error: deleteError } = await supabase.from("transfers").delete().eq("id", row.id);
    if (deleteError) {
      await supabase.from("expenses").update({ remaining_balance: balance }).eq("id", expense.id);
      setPendingId(null);
      setError(deleteError.message);
      return;
    }

    setPendingId(null);
    if (onChanged) onChanged();
  };

  return (
    <section aria-label="Money in and out" className="space-y-3">
      <h2 className="text-lg font-semibold">Money in and out</h2>
      {error && <p className="text-sm text-danger">{error}</p>}
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          Nothing has come in or gone out this paycheck.
        </p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((row) => {
            const app = expenses.find((item) => item.id === row.expense_id);
            const received = row.direction === "RECEIVED";
            const who = row.counterparty ? `${received ? "From" : "To"} ${row.counterparty}` : null;
            return (
              <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{who || (received ? "Money in" : "Money out")}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {received ? "Received" : "Sent"}
                    {app?.name ? ` · ${app.name}` : ""}
                    {row.transferred_on ? ` · ${formatShortDate(row.transferred_on)}` : ""}
                  </p>
                  {row.reason && <p className="mt-0.5 text-sm text-muted">{row.reason}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className={`font-semibold tabular-nums ${received ? "text-green" : "text-ink"}`}>
                    {received ? "+" : "−"}
                    {formatDollars(row.amount)}
                  </span>
                  <button
                    type="button"
                    disabled={pendingId === row.id}
                    onClick={() => removeTransfer(row)}
                    className="rounded-full px-2 py-1 text-sm font-bold text-clay hover:bg-paper hover:text-ink disabled:opacity-60"
                  >
                    {pendingId === row.id ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
