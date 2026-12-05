import React, { useEffect, useState } from "react";
import Navigation from "../components/Navigation/navigationBar";
import Footer from "../components/Navigation/footer";
import Session from "../components/hoc/session";
import Title from "../components/UI/Title";
import Loading from "../components/UI/Loading";
import BackLink from "../components/UI/BackLink";
import PaycheckForm from "../components/forms/paycheckForm";
import DeleteAccount from "../components/profile/deleteAccount";
import RenameTags from "../components/profile/renameTags";
import { SettingsGroup, SettingsRow } from "../components/profile/settingsGroup";
import { supabase } from "../components/lib/supabase";

function initials(name, email) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(email || "?").slice(0, 2).toUpperCase();
}

export default function Profile() {
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    (async () => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (userError || !user) {
        setError(userError?.message || "Not signed in");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        setError(profileError.message);
        return;
      }

      setAccount({
        fullName: profile?.full_name || user.email,
        email: profile?.email || user.email,
      });
    })();

    return () => {
      active = false;
    };
  }, []);

  return (
    <Session>
      <Navigation />
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6 sm:py-8">
        <BackLink />
        <Title>Profile</Title>
        {error && <p className="mt-6 rounded-2xl border border-line bg-white px-4 py-3 text-danger">{error}</p>}
        {!account && !error && <Loading />}
        {account && (
          <div className="mt-6 space-y-8">
            <SettingsGroup>
              <SettingsRow>
                <div className="flex items-center gap-3 px-4 py-3">
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-green text-lg font-semibold text-white"
                  >
                    {initials(account.fullName, account.email)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{account.fullName}</p>
                    <p className="truncate text-sm text-muted">{account.email}</p>
                  </div>
                </div>
              </SettingsRow>
            </SettingsGroup>
            <PaycheckForm redirectTo={null} />
            <RenameTags />
            <DeleteAccount email={account.email} />
          </div>
        )}
      </main>
      <Footer />
    </Session>
  );
}
