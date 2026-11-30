import type { Metadata } from "next";
import "./globals.css";
import Nav, { Frame, MobileBar } from "@/components/Nav";
import SideAgent from "@/components/SideAgent";
import TourRunner from "@/components/TourRunner";
import OnboardingGate from "@/components/OnboardingGate";
import TabStripFx from "@/components/TabStripFx";
import TableFx from "@/components/TableFx";
import ThemeRuntime from "@/components/ThemeRuntime";
import { THEME_BOOT } from "@/lib/theme";

export const metadata: Metadata = { title: "Agent Studio", description: "Model-agnostic agent workbench" };

// Applied before first paint so the saved look never flashes (the desktop app's server also injects the saved look into the page).

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-skin="claude" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body>
        <a className="skip-link" href="#main">Skip to the page</a>
        <div className="app">
          <MobileBar />
          <Nav />
          <main className="main" id="main" tabIndex={-1}><Frame>{children}</Frame></main>
        </div>
        <SideAgent />
        <TourRunner />
        <OnboardingGate />
        <TabStripFx />
        <TableFx />
        <ThemeRuntime />
      </body>
    </html>
  );
}
