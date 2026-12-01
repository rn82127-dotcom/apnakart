import { Header } from "./Header";
import { Footer } from "./Footer";
import { Toaster } from "./Toast";
import { AssistantPanel } from "./Assistant";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-shell">
      <Header />
      <main>{children}</main>
      <Footer />
      <Toaster />
      <AssistantPanel />
    </div>
  );
}
