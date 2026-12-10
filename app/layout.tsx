import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PosloviHR | Pronađi posao koji odgovara tvom životu",
  description: "Pretraži poslove u Hrvatskoj prema radnom vremenu, lokaciji, plaći i drugim uvjetima."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hr"><body>{children}</body></html>;
}
