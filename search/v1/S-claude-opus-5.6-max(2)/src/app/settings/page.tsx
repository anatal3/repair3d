import type { Metadata } from "next";
import { SettingsView } from "@/components/settings-view";
import { listOverrides } from "@/lib/queries";
import { loadSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "تنظیمات" };

export default async function SettingsPage() {
  const [settings, overrides] = await Promise.all([loadSettings(), listOverrides()]);
  return <SettingsView initial={settings} decisions={overrides} />;
}
