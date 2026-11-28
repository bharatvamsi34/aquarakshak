import { DEMONSTRATIVE_NOTICE } from "../../../shared/safety.ts";

export function SafetyNotice() {
  return (
    <p className="safety-notice" role="note">
      <span lang="te">ఈ సూచనలు నిపుణులు సమీక్షించే వరకు ప్రదర్శన కోసం మాత్రమే.</span>
      <span lang="en">{DEMONSTRATIVE_NOTICE}</span>
    </p>
  );
}
