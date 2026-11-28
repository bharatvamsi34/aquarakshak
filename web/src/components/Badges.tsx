import type { AppConfig } from "../../../shared/types.ts";

export function ProviderBadges({ config }: { config: AppConfig | null }) {
  if (!config) return null;
  return (
    <div className="badges" aria-label="Speech provider">
      {config.speechProvider === "sarvam" ? (
        <span className="badge badge-on">Sarvam</span>
      ) : (
        <span className="badge badge-on">Browser speech</span>
      )}
      {!config.sarvamKeySet && <span className="badge badge-off">Sarvam: key not set</span>}
    </div>
  );
}

export function SampleBadge() {
  return <span className="badge badge-sample">Sample data</span>;
}
