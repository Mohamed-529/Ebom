/** Seamless ticker showcasing the 100% free and open-source stack powering AegisOps. */
export const FREE_SERVICES = [
  "AssemblyAI Free Tier",
  "Web Speech API",
  "FastAPI",
  "Prometheus",
  "Grafana",
  "Kubernetes RBAC",
  "Docker",
  "Nginx Ingress",
  "PostgreSQL",
  "SQLite",
  "Ollama / Groq LLM",
  "GitHub Actions",
  "Telegram Bot",
  "Cloudflare Pages",
];

export function Marquee({ items = FREE_SERVICES, label = "Built with" }: { items?: string[]; label?: string }) {
  const track = (
    <>
      {items.map((it) => (
        <span key={it} className="mq-item">
          {it}
        </span>
      ))}
    </>
  );
  return (
    <div className="marquee" role="marquee" aria-label={`${label}: ${items.join(", ")}`}>
      {label ? <span className="mq-label">{label}</span> : null}
      <div className="mq-clip">
        <div className="mq-track">
          <div className="mq-half" aria-hidden="false">
            {track}
          </div>
          <div className="mq-half" aria-hidden="true">
            {track}
          </div>
        </div>
      </div>
    </div>
  );
}
