import { Header } from "./Header";
import { Footer } from "./Footer";
import { Toaster } from "./Toast";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main>{children}</main>
      <Footer />
      <Toaster />
    </>
  );
}
