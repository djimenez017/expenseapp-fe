import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { supabase } from "../lib/supabase";
import ensureProfile from "../lib/ensureProfile";
import { PAY_SCHEDULES } from "../lib/expenseOptions";
import { SettingsRow } from "../profile/settingsGroup";

const valueField =
  "w-40 max-w-[55%] bg-transparent text-right text-[15px] text-ink outline-none placeholder:text-muted";

const selectField = `${valueField} appearance-none bg-[length:10px] bg-[right_center] bg-no-repeat pr-4 bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2012%208%27%3E%3Cpath%20fill=%27%236f6a62%27%20d=%27M1%201l5%205%205-5%27/%3E%3C/svg%3E')]`;

function FieldRow({ id, label, children }) {
  return (
    <SettingsRow>
      <label htmlFor={id} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2.5">
        <span className="text-[15px]">{label}</span>
        {children}
      </label>
    </SettingsRow>
  );
}

export default function PaycheckForm({ redirectTo = "/dashboard" }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [schedule, setSchedule] = useState("BIWEEKLY");
  const [nextPayday, setNextPayday] = useState("");
  const [paydayOne, setPaydayOne] = useState("");
  const [paydayTwo, setPaydayTwo] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    (async () => {
      const { data, error: queryError } = await supabase
        .from("paychecks")
        .select("amount, schedule, next_payday, payday_one, payday_two")
        .maybeSingle();

      if (!active) return;

      if (queryError) setError(queryError.message);
      if (data) {
        setAmount(data.amount);
        setSchedule(data.schedule);
        setNextPayday(data.next_payday ? String(data.next_payday).slice(0, 10) : "");
        setPaydayOne(data.payday_one ? String(data.payday_one) : "");
        setPaydayTwo(data.payday_two ? String(data.payday_two) : "");
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, []);

  const savePaycheck = async (e) => {
    e.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setSaving(false);
      router.push("/");
      return;
    }

    const profileError = await ensureProfile(user);
    if (profileError) {
      setSaving(false);
      setError(profileError.message);
      return;
    }

    const twiceAMonth = schedule === "SEMIMONTHLY";
    const firstDay = parseInt(paydayOne, 10);
    const secondDay = parseInt(paydayTwo, 10);
    if (
      twiceAMonth &&
      (firstDay === secondDay ||
        firstDay < 1 ||
        secondDay < 1 ||
        firstDay > 31 ||
        secondDay > 31)
    ) {
      setSaving(false);
      setError("Enter two different paydays between 1 and 31.");
      return;
    }

    const { error: saveError } = await supabase.from("paychecks").upsert(
      {
        user_id: user.id,
        amount: parseFloat(amount),
        schedule,
        next_payday: twiceAMonth ? null : nextPayday,
        payday_one: twiceAMonth ? firstDay : null,
        payday_two: twiceAMonth ? secondDay : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    if (redirectTo) {
      router.push(redirectTo);
      return;
    }

    setSaved(true);
  };

  return (
    <section className="space-y-2" aria-labelledby="paycheck-heading">
      <h2 id="paycheck-heading" className="px-4 text-sm font-semibold text-muted">
        Paycheck
      </h2>
      {error && <p className="px-4 text-sm text-danger">{error}</p>}
      {saved && <p className="px-4 text-sm font-semibold text-green">Paycheck saved.</p>}
      <form onSubmit={savePaycheck} autoComplete="off" className="overflow-hidden rounded-2xl border border-line bg-white">
        {loading ? (
          <p className="px-4 py-3 text-sm text-muted">Loading paycheck…</p>
        ) : (
          <>
            <FieldRow id="paycheckAmount" label="Take-home amount">
              <input
                id="paycheckAmount"
                type="number"
                name="amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                step="0.01"
                min="0"
                max="9999999999.99"
                required
                className={`${valueField} tabular-nums`}
              />
            </FieldRow>
            <FieldRow id="schedule" label="How often">
              <select
                name="schedule"
                id="schedule"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className={selectField}
              >
                {PAY_SCHEDULES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </FieldRow>
            {schedule === "SEMIMONTHLY" ? (
              <>
                <FieldRow id="paydayOne" label="First payday">
                  <input
                    id="paydayOne"
                    type="number"
                    name="paydayOne"
                    value={paydayOne}
                    min="1"
                    max="31"
                    step="1"
                    required
                    onChange={(e) => setPaydayOne(e.target.value)}
                    placeholder="5"
                    className={`${valueField} tabular-nums`}
                  />
                </FieldRow>
                <FieldRow id="paydayTwo" label="Second payday">
                  <input
                    id="paydayTwo"
                    type="number"
                    name="paydayTwo"
                    value={paydayTwo}
                    min="1"
                    max="31"
                    step="1"
                    required
                    onChange={(e) => setPaydayTwo(e.target.value)}
                    placeholder="20"
                    className={`${valueField} tabular-nums`}
                  />
                </FieldRow>
              </>
            ) : (
              <FieldRow id="nextPayday" label="Next payday">
                <input
                  id="nextPayday"
                  type="date"
                  name="nextPayday"
                  value={nextPayday}
                  required
                  onChange={(e) => setNextPayday(e.target.value)}
                  className={valueField}
                />
              </FieldRow>
            )}
            <SettingsRow>
              <button
                type="submit"
                disabled={saving}
                className="flex min-h-12 w-full items-center justify-center px-4 text-[15px] font-semibold text-green transition hover:bg-paper disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save paycheck"}
              </button>
            </SettingsRow>
          </>
        )}
      </form>
    </section>
  );
}
