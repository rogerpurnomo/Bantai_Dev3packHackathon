import { Settings } from "lucide-react";
import { API_CONFIGURED } from "@/lib/api";
import { Banner } from "./ui";

export default function ConfigBanner() {
  if (API_CONFIGURED) return null;
  return (
    <Banner tone="error" icon={Settings} title="Configuration error">
      NEXT_PUBLIC_API_URL is not set, so this frontend cannot reach the Bantai backend. Set it (for example
      http://localhost:4000) and rebuild.
    </Banner>
  );
}
