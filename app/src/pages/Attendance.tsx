import { Fingerprint, Scale } from "lucide-react";
import { useState } from "react";
import { FingerprintImport } from "../components/records/FingerprintImport";
import { Button } from "../components/ui/button";
import { useI18n } from "../lib/i18n";
import { navigate } from "../lib/router";
import { useSession } from "../lib/session";
import { SimplePage } from "./_simple";

export default function Attendance({ route }: { route: string[] }) {
  const { t } = useI18n();
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  return (
    <>
      <SimplePage key={n} title="att.title" sub="att.sub" route={route} kind="attendance"
        actions={<>
          <Button onClick={() => navigate("leaves", "limits")}><Scale />{t("lim.tab")}</Button>
          {can("hr", "write") && <Button onClick={() => setOpen(true)}><Fingerprint />{t("fp.button")}</Button>}
        </>} />
      <FingerprintImport open={open} onClose={() => setOpen(false)} onDone={() => setN((x) => x + 1)} />
    </>
  );
}
