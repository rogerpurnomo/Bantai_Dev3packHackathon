import { API_CONFIGURED } from "@/lib/api";

export default function ConfigBanner() {
  if (API_CONFIGURED) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-100 p-4 text-sm text-red-800">
      Configuration error: NEXT_PUBLIC_API_URL is not set, so this frontend cannot reach the Bantai backend.
      Set it (for example http://localhost:4000) and rebuild.
    </div>
  );
}
