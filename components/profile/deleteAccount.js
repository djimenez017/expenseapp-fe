import React, { useState } from "react";
import { useRouter } from "next/router";
import { supabase } from "../lib/supabase";
import { SettingsGroup, SettingsRow } from "./settingsGroup";

const confirmField =
  "mt-1 w-full bg-transparent py-1 text-[15px] font-normal text-ink outline-none placeholder:text-muted";

export default function DeleteAccount({ email }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const removeAccount = async (event) => {
    event.preventDefault();
    setError("");

    if (confirmEmail.trim().toLowerCase() !== String(email || "").toLowerCase()) {
      setError("Type your email exactly to confirm.");
      return;
    }

    setWorking(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setWorking(false);
      setPassword("");
      setError("That password does not match this account.");
      return;
    }

    const { error: deleteError } = await supabase.rpc("delete_own_account");

    if (deleteError) {
      setWorking(false);
      setError(
        deleteError.message.includes("delete_own_account")
          ? "Account deletion is not set up yet. Run the latest SQL migration, then try again."
          : deleteError.message
      );
      return;
    }

    await supabase.auth.signOut();
    router.replace("/");
  };

  return (
    <SettingsGroup footer="This removes your login, paycheck, bills, subscriptions, loans, and spending. Nothing is kept, and it cannot be undone.">
      {!open ? (
        <SettingsRow>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex min-h-12 w-full items-center px-4 text-[15px] font-semibold text-danger transition hover:bg-paper"
          >
            Delete account
          </button>
        </SettingsRow>
      ) : (
        <form onSubmit={removeAccount} autoComplete="off">
          <SettingsRow>
            <label htmlFor="confirmEmail" className="block px-4 py-2.5 text-sm font-semibold text-muted">
              Type {email} to confirm
              <input
                id="confirmEmail"
                type="email"
                value={confirmEmail}
                onChange={(event) => setConfirmEmail(event.target.value)}
                required
                className={confirmField}
              />
            </label>
          </SettingsRow>
          <SettingsRow>
            <label htmlFor="confirmPassword" className="block px-4 py-2.5 text-sm font-semibold text-muted">
              Password
              <input
                id="confirmPassword"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                className={confirmField}
              />
            </label>
          </SettingsRow>
          {error && <p className="px-4 py-2 text-sm text-danger">{error}</p>}
          <SettingsRow>
            <button
              type="button"
              disabled={working}
              onClick={() => {
                setOpen(false);
                setConfirmEmail("");
                setPassword("");
                setError("");
              }}
              className="flex min-h-12 w-full items-center justify-center px-4 text-[15px] font-semibold text-ink transition hover:bg-paper disabled:opacity-60"
            >
              Cancel
            </button>
          </SettingsRow>
          <SettingsRow>
            <button
              type="submit"
              disabled={working}
              className="flex min-h-12 w-full items-center justify-center px-4 text-[15px] font-semibold text-danger transition hover:bg-paper disabled:opacity-60"
            >
              {working ? "Deleting account…" : "Delete account forever"}
            </button>
          </SettingsRow>
        </form>
      )}
    </SettingsGroup>
  );
}
