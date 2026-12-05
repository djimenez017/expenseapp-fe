import React, { useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import ensureProfile from "../lib/ensureProfile";
import { syncSpendingTags } from "../lib/tags";
import {
  dateOnDisplayedCheck,
  formatDollars,
  formatDueDay,
  nextDueDate,
  paymentOnCurrentCheck,
} from "../lib/leftover";
import {
  EXPENSE_FREQUENCIES,
  EXPENSE_KINDS,
  aboveRecommendedUse,
  cardUtilization,
  formatUtilization,
  isPaymentApp,
  tracksBalance,
} from "../lib/expenseOptions";
import TagChips from "../tags/tagChips";

export function MetaLine({ parts }) {
  const shown = parts.filter((part) => part && part.text);
  if (shown.length === 0) return null;
  const onDesktop = shown.some((part) => !part.mobileOnly);
  const firstDesktop = shown.findIndex((part) => !part.mobileOnly);

  return (
    <p className={`mt-0.5 text-sm text-muted ${onDesktop ? "" : "md:hidden"}`}>
      {shown.map((part, index) => {
        const separatorOnDesktop = !part.mobileOnly && index !== firstDesktop;
        return (
          <span key={part.key} className={part.mobileOnly ? "md:hidden" : ""}>
            {index > 0 && <span className={separatorOnDesktop ? "" : "md:hidden"}> · </span>}
            <span className={`whitespace-nowrap ${part.className || ""}`}>{part.text}</span>
          </span>
        );
      })}
    </p>
  );
}

function entryName(name, suffix) {
  const base = String(name || "").trim() || "Expense";
  return `${base.slice(0, 120 - suffix.length).trimEnd()}${suffix}`;
}

function duePhrase(kind, frequency, date) {
  if (isPaymentApp(kind)) return "";
  if (frequency === "DAILY") return "Every day";
  if (!date) return "";
  const when = formatDueDay(date);
  if (kind === "SUBSCRIPTION") return `Renews ${when}`;
  if (tracksBalance(kind)) return `Next payment ${when}`;
  return `Due ${when}`;
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function noteText(value, max) {
  const text = String(value || "").trim().replace(/\s+/g, " ");
  if (!text) return null;
  return text.slice(0, max);
}

export default function ExpenseRow({ expense, paycheck, showKind, onTagSelect, onChanged }) {
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferWho, setTransferWho] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const busy = pending !== "";

  const kind = expense.kind || "BILL";
  const paymentApp = isPaymentApp(kind);
  const balance =
    expense.remaining_balance == null || expense.remaining_balance === ""
      ? null
      : Number(expense.remaining_balance);
  const hasBalance = tracksBalance(kind);
  const paidOff = hasBalance && balance != null && balance <= 0;
  const canRecordPayment = hasBalance && balance != null && balance > 0;
  const used = kind === "CREDIT_CARD" ? cardUtilization(balance, expense.credit_limit) : null;
  const highUse = aboveRecommendedUse(used);
  const kindLabel = EXPENSE_KINDS.find((item) => item.value === kind)?.label || "Bill";
  const schedule =
    EXPENSE_FREQUENCIES.find((item) => item.value === expense.frequency)?.label || expense.frequency;
  const due = duePhrase(kind, expense.frequency, nextDueDate(expense));

  const applyPayment = async (paid, pendingKey, suffix) => {
    const effect = paymentOnCurrentCheck({ paycheck, expense, payment: paid });
    setPending(pendingKey);
    setError("");

    let spendingId = null;

    if (effect.amount > 0) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setPending("");
        setError("Not signed in");
        return;
      }

      const profileError = await ensureProfile(user);
      if (profileError) {
        setPending("");
        setError(profileError.message);
        return;
      }

      const { data: created, error: insertError } = await supabase
        .from("spending")
        .insert({
          user_id: user.id,
          name: entryName(expense.name, suffix),
          amount: effect.amount,
          spent_on: effect.spentOn,
        })
        .select("id")
        .single();

      if (insertError) {
        setPending("");
        setError(insertError.message);
        return;
      }

      spendingId = created.id;
      const tagNames = (expense.tags || []).map((tag) => tag.name).filter(Boolean);
      if (tagNames.length > 0) {
        const tagError = await syncSpendingTags(user.id, spendingId, tagNames);
        if (tagError) {
          await supabase.from("spending").delete().eq("id", spendingId);
          setPending("");
          setError(tagError.message);
          return;
        }
      }
    }

    const { error: updateError } = await supabase
      .from("expenses")
      .update({ remaining_balance: effect.nextBalance })
      .eq("id", expense.id);

    if (updateError) {
      if (spendingId) await supabase.from("spending").delete().eq("id", spendingId);
      setPending("");
      setError(updateError.message);
      return;
    }

    setPending("");
    if (onChanged) onChanged();
  };

  const recordPayment = () => applyPayment(Number(expense.amount), "payment", " payment");

  const payOff = () => {
    const owed = Math.round(balance * 100) / 100;
    if (owed <= 0) return;

    const confirmed = window.confirm(
      `Pay off ${expense.name} for ${formatDollars(owed)}? This logs it in Spending and clears the balance.`
    );
    if (!confirmed) return;

    return applyPayment(owed, "payoff", " payoff");
  };

  const recordTransfer = async (direction) => {
    const amount = roundMoney(parseFloat(transferAmount));
    if (!amount || amount <= 0) {
      setError("Enter an amount.");
      return;
    }

    const current = balance == null ? 0 : balance;
    const nextBalance = roundMoney(direction === "SENT" ? current - amount : current + amount);
    if (nextBalance < 0) {
      setError("That is more than the balance.");
      return;
    }

    setPending(direction === "SENT" ? "sent" : "received");
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setPending("");
      setError("Sign in again to record this.");
      return;
    }

    const profileError = await ensureProfile(user);
    if (profileError) {
      setPending("");
      setError(profileError.message);
      return;
    }

    const { data: created, error: insertError } = await supabase
      .from("transfers")
      .insert({
        user_id: user.id,
        expense_id: expense.id,
        direction,
        amount,
        transferred_on: dateOnDisplayedCheck(paycheck),
        counterparty: noteText(transferWho, 80),
        reason: noteText(transferReason, 120),
      })
      .select("id")
      .single();

    if (insertError) {
      setPending("");
      setError(
        /counterparty|reason/i.test(insertError.message)
          ? "Run the latest SQL migration to save who this was with, then try again."
          : /transfers|schema cache/i.test(insertError.message)
            ? "Payment apps are not set up yet. Run the latest SQL migration, then try again."
            : insertError.message
      );
      return;
    }

    const { error: updateError } = await supabase
      .from("expenses")
      .update({ remaining_balance: nextBalance })
      .eq("id", expense.id);

    if (updateError) {
      await supabase.from("transfers").delete().eq("id", created.id);
      setPending("");
      setError(updateError.message);
      return;
    }

    setTransferAmount("");
    setTransferWho("");
    setTransferReason("");
    setPending("");
    if (onChanged) onChanged();
  };

  const balanceText = paymentApp
    ? `${formatDollars(balance || 0)} balance`
    : paidOff
    ? "Paid off"
    : balance == null
    ? null
    : kind === "CREDIT_CARD" && expense.credit_limit
    ? `${formatDollars(balance)} of ${formatDollars(expense.credit_limit)}`
    : `${formatDollars(balance)} left`;

  return (
    <li className="relative px-4 py-3 transition-colors hover:bg-paper/50 sm:px-5">
      <div className="flex items-start gap-4 md:grid md:grid-cols-[minmax(0,1fr)_11rem_9rem] md:items-center">
        <div className="min-w-0 flex-1">
          <Link
            href={`/edit/${expense.id}`}
            className="block truncate font-semibold text-ink after:absolute after:inset-0 after:content-['']"
          >
            {expense.name}
          </Link>
          <MetaLine
            parts={[
              showKind && { key: "kind", text: kindLabel },
              { key: "due", text: due, mobileOnly: true },
              balanceText && {
                key: "balance",
                text: balanceText,
                className: paidOff ? "font-bold text-green" : "",
              },
              used != null && {
                key: "used",
                text: `${formatUtilization(used)} used`,
                className: `font-bold ${highUse ? "text-danger" : "text-green"}`,
              },
            ]}
          />
          {(expense.tags?.length > 0 || canRecordPayment || paymentApp) && (
            <div className="relative z-10 mt-2 flex flex-wrap items-center gap-2">
              <TagChips tags={expense.tags} onSelect={onTagSelect} />
              {paymentApp && (
                <>
                  <input
                    type="number"
                    aria-label={`Amount for ${expense.name}`}
                    placeholder="0.00"
                    value={transferAmount}
                    onChange={(event) => setTransferAmount(event.target.value)}
                    step="0.01"
                    min="0"
                    className="w-24 rounded-full border border-line bg-white px-3 py-1 text-sm text-ink"
                  />
                  <input
                    type="text"
                    aria-label={`Who for ${expense.name}`}
                    placeholder="Who"
                    value={transferWho}
                    maxLength={80}
                    onChange={(event) => setTransferWho(event.target.value)}
                    className="w-36 rounded-full border border-line bg-white px-3 py-1 text-sm text-ink"
                  />
                  <input
                    type="text"
                    aria-label={`Reason for ${expense.name}`}
                    placeholder="Reason (optional)"
                    value={transferReason}
                    maxLength={120}
                    onChange={(event) => setTransferReason(event.target.value)}
                    className="w-44 rounded-full border border-line bg-white px-3 py-1 text-sm text-ink"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => recordTransfer("RECEIVED")}
                    className="rounded-full border border-green/30 px-3 py-1 text-xs font-bold text-green transition-colors hover:border-green hover:bg-green hover:text-white disabled:opacity-60"
                  >
                    {pending === "received" ? "Saving…" : "Received"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => recordTransfer("SENT")}
                    className="rounded-full border border-ink/20 px-3 py-1 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white disabled:opacity-60"
                  >
                    {pending === "sent" ? "Saving…" : "Sent"}
                  </button>
                </>
              )}
              {canRecordPayment && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={recordPayment}
                    className="rounded-full border border-green/30 px-3 py-1 text-xs font-bold text-green transition-colors hover:border-green hover:bg-green hover:text-white disabled:opacity-60"
                  >
                    {pending === "payment" ? "Saving…" : `Record ${formatDollars(expense.amount)} payment`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={payOff}
                    className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white disabled:opacity-60"
                  >
                    {pending === "payoff" ? "Saving…" : `Pay off ${formatDollars(balance)}`}
                  </button>
                </>
              )}
            </div>
          )}
          {error && <p className="relative z-10 mt-2 text-sm text-danger">{error}</p>}
        </div>
        <p className="hidden text-sm text-muted md:block">{due}</p>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums text-ink">
            {formatDollars(paymentApp ? balance || 0 : expense.amount)}
          </p>
          <p className="text-xs text-muted">{paymentApp ? "Balance" : schedule}</p>
        </div>
      </div>
    </li>
  );
}
