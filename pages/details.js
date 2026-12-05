import { useEffect, useState } from "react";
import NavigationBar from "../components/Navigation/navigationBar";
import Footer from "../components/Navigation/footer";
import Session from "../components/hoc/session";
import Loading from "../components/UI/Loading";
import Title from "../components/UI/Title";
import BackLink from "../components/UI/BackLink";
import { PaycheckCheck } from "../components/dashboard/paycheckSummary";
import { supabase } from "../components/lib/supabase";
import { formatDollars, formatDueDay, formatShortDate, nextDueDate } from "../components/lib/leftover";
import { EXPENSE_FREQUENCIES, isPaymentApp, tracksBalance } from "../components/lib/expenseOptions";
import { loadTransfers } from "../components/lib/tags";

const GROUPS = [
  { kind: "BILL", title: "Bills", empty: "No bills yet." },
  { kind: "SUBSCRIPTION", title: "Subscriptions", empty: "No subscriptions yet." },
  { kind: "CREDIT_CARD", title: "Credit cards", empty: "No credit cards yet." },
  { kind: "LOAN", title: "Loans", empty: "No loans yet." },
];

function frequencyLabel(frequency) {
  return EXPENSE_FREQUENCIES.find((item) => item.value === frequency)?.label || frequency;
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

function CategoryList({ title, empty, expenses }) {
  const rows = [...expenses].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <h2 className="px-4 py-3 text-lg font-semibold sm:px-5">{title}</h2>
      {rows.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-sm text-muted sm:px-5">{empty}</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((expense) => {
            const balance =
              expense.remaining_balance == null || expense.remaining_balance === ""
                ? null
                : Number(expense.remaining_balance);
            const due = duePhrase(expense.kind || "BILL", expense.frequency, nextDueDate(expense));
            return (
              <li key={expense.id} className="flex items-baseline justify-between gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{expense.name}</span>
                  <span className="block text-sm text-muted">
                    {frequencyLabel(expense.frequency)}
                    {due ? ` · ${due}` : ""}
                    {balance != null ? ` · ${formatDollars(balance)} left` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatDollars(expense.amount)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AppTransactions({ transfers, expenses }) {
  const rows = [...(transfers || [])].sort((a, b) => {
    const byDate = String(b.transferred_on).localeCompare(String(a.transferred_on));
    if (byDate !== 0) return byDate;
    return Number(b.id) - Number(a.id);
  });
  const received = rows
    .filter((row) => row.direction === "RECEIVED")
    .reduce((total, row) => total + Number(row.amount || 0), 0);
  const sent = rows
    .filter((row) => row.direction !== "RECEIVED")
    .reduce((total, row) => total + Number(row.amount || 0), 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-baseline justify-between gap-3 px-4 py-3 sm:px-5">
        <h2 className="text-lg font-semibold">App transactions</h2>
        {rows.length > 0 && (
          <p className="text-sm text-muted">
            <span className="font-semibold text-green">+{formatDollars(received)}</span>
            <span> · </span>
            <span className="font-semibold text-ink">−{formatDollars(sent)}</span>
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-sm text-muted sm:px-5">No app transactions yet.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((row) => {
            const incoming = row.direction === "RECEIVED";
            const app = expenses.find((expense) => expense.id === row.expense_id);
            const who = row.counterparty
              ? `${incoming ? "From" : "To"} ${row.counterparty}`
              : incoming
                ? "Money in"
                : "Money out";
            return (
              <li key={row.id} className="flex items-baseline justify-between gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{who}</span>
                  <span className="block text-sm text-muted">
                    {incoming ? "Received" : "Sent"}
                    {app?.name ? ` · ${app.name}` : ""}
                    {row.transferred_on ? ` · ${formatShortDate(row.transferred_on)}` : ""}
                    {row.reason ? ` · ${row.reason}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${incoming ? "text-green" : "text-ink"}`}>
                  {incoming ? "+" : "−"}
                  {formatDollars(row.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DetailsBody() {
  const [expenses, setExpenses] = useState(null);
  const [paycheck, setPaycheck] = useState(null);
  const [spending, setSpending] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    (async () => {
      const [expensesResult, paycheckResult, spendingResult, transfersResult] = await Promise.all([
        supabase
          .from("expenses")
          .select("id, name, amount, frequency, date_due, kind, remaining_balance"),
        supabase
          .from("paychecks")
          .select("amount, schedule, next_payday, payday_one, payday_two")
          .maybeSingle(),
        supabase.from("spending").select("id, amount, spent_on"),
        loadTransfers(),
      ]);

      if (!active) return;

      const queryError =
        expensesResult.error ||
        paycheckResult.error ||
        spendingResult.error ||
        transfersResult.error;

      if (queryError) {
        setError(queryError.message);
        setExpenses([]);
        return;
      }

      setExpenses(expensesResult.data || []);
      setPaycheck(paycheckResult.data);
      setSpending(spendingResult.data || []);
      setTransfers(transfersResult.data || []);
    })();

    return () => {
      active = false;
    };
  }, []);

  if (!expenses) return <Loading />;
  if (error) return `Could not load expenses. ${error}`;

  return (
    <div className="w-full ">
      <NavigationBar />

      <main className="board space-y-5">
        <div>
          <BackLink />
          <Title>Details</Title>
        </div>
        {GROUPS.map((group) => (
          <CategoryList
            key={group.kind}
            title={group.title}
            empty={group.empty}
            expenses={expenses.filter((expense) => (expense.kind || "BILL") === group.kind)}
          />
        ))}
        <AppTransactions transfers={transfers} expenses={expenses} />
        {paycheck && (
          <div className="panel">
            <PaycheckCheck
              paycheck={paycheck}
              expenses={expenses}
              spending={spending}
              transfers={transfers}
            />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function Details() {
  return (
    <Session>
      <DetailsBody />
    </Session>
  );
}
