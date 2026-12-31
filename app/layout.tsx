import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Sora } from "next/font/google";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  display: "swap",
  weight: ["300", "400", "500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "PORTAL — Step Into My World",
  description:
    "PORTAL is the interactive 3D portfolio of Ramdas Hembram, Full Stack Developer. Explore a floating island, walk up to landmarks and discover skills, projects and more.",
  applicationName: "PORTAL",
  authors: [{ name: "Ramdas Hembram", url: "https://ramdashembram.vercel.app" }],
  keywords: [
    "PORTAL",
    "3D portfolio",
    "Ramdas Hembram",
    "Full Stack Developer",
    "Next.js",
    "React Three Fiber",
    "interactive portfolio",
  ],
  openGraph: {
    title: "PORTAL — Step Into My World",
    description:
      "An interactive 3D portfolio by Ramdas Hembram, Full Stack Developer. Step into the world and explore.",
    type: "website",
    siteName: "PORTAL",
  },
  twitter: {
    card: "summary_large_image",
    title: "PORTAL — Step Into My World",
    description: "An interactive 3D portfolio by Ramdas Hembram, Full Stack Developer.",
  },
};

export const viewport: Viewport = {
  themeColor: "#05070d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sora.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#05070d] font-sans text-slate-100 antialiased">{children}</body>
    </html>
  );
}
