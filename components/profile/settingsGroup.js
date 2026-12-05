export function SettingsGroup({ label, labelId, footer, children }) {
  return (
    <section aria-labelledby={label ? labelId : undefined} className="space-y-2">
      {label && (
        <h2 id={labelId} className="px-4 text-sm font-semibold text-muted">
          {label}
        </h2>
      )}
      <div className="overflow-hidden rounded-2xl border border-line bg-white">{children}</div>
      {footer && <p className="px-4 text-sm leading-snug text-muted">{footer}</p>}
    </section>
  );
}

export function SettingsRow({ children }) {
  return <div className="border-t border-line first:border-t-0">{children}</div>;
}
