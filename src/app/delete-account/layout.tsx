import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "Permanently remove your The King's Path account and every stored record.",
};

export default function DeleteAccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
