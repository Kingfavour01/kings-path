import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Begin The King's Path at Level 1 with five starter quests and an honest ledger.",
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
