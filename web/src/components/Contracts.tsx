import { Fragment, useState } from "react";
import { formatStamp } from "../hooks";
import type { Contract } from "../types";

function countdown(iso: string, now: Date): string {
  const ms = new Date(iso).getTime() - now.getTime();
  if (Number.isNaN(ms) || ms <= 0) return "expired";
  const h = Math.floor(ms / 3.6e6);
  const d = Math.floor(h / 24);
  return d >= 1 ? `${d}d ${h % 24}h left` : `${h}h ${Math.floor((ms % 3.6e6) / 6e4)}m left`;
}

export function Contracts({
  contracts,
  now,
  onRevoke,
  canRevoke,
  onReplay,
}: {
  contracts: Contract[];
  now: Date;
  onRevoke: (id: string) => void;
  canRevoke: boolean;
  onReplay?: () => void;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const onTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -5;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
    e.currentTarget.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const resetTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };
  return (
    <div className="stack">
      {contracts.length === 0 ? (
        <div className="empty">
          <h3>0 ACTIVE CONTRACTS</h3>
          {onReplay ? (
            <button type="button" className="btn primary" onClick={onReplay}>
              ▶ View the archived night
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid2">
          {contracts.map((c) => (
            <div key={c.contract_id} className="contract tilt-3d" onMouseMove={onTilt} onMouseLeave={resetTilt}>
              <div className="row">
                <span className="pill lilac">{countdown(c.expires_at, now)}</span>
                <span className="meter" aria-label={`${c.max_uses - c.uses} of ${c.max_uses} uses left`}>
                  {Array.from({ length: Math.max(1, Math.min(12, c.max_uses)) }, (_, i) => (
                    <span key={i} className={i < c.uses ? "used" : "left"} />
                  ))}
                </span>
                <span className="pill dim">
                  {c.max_uses - c.uses} of {c.max_uses} uses left
                </span>
              </div>
              <div className="contract-alarm">{c.alarm_name}</div>
              <div className="mono small dim">{c.action}</div>
              <dl className="kv">
                {Object.entries(c.scope ?? {}).map(([k, v]) => (
                  <Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{String(v)}</dd>
                  </Fragment>
                ))}
              </dl>
              <div className="quote">“{c.transcript_quote}”</div>
              <div className="faint small">
                granted via {c.granted_by} · {formatStamp(c.granted_at)} · expires {formatStamp(c.expires_at)}
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                {confirm === c.contract_id ? (
                  <>
                    <span className="small dim">Revoke this contract? The next repeat will page you.</span>
                    <button
                      className="btn danger"
                      onClick={() => {
                        setConfirm(null);
                        onRevoke(c.contract_id);
                      }}
                    >
                      Yes, revoke
                    </button>
                    <button className="btn ghost" onClick={() => setConfirm(null)}>
                      Keep it
                    </button>
                  </>
                ) : (
                  <button className="btn danger" onClick={() => setConfirm(c.contract_id)} disabled={!canRevoke} title={canRevoke ? "Revoke this contract" : "Enter the passcode to revoke"}>
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
