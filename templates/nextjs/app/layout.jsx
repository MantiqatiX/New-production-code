import "./globals.css";

export const metadata = {
  title: "Next.js Starter",
  description: "A reusable Next.js application foundation.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
