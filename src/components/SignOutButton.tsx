'use client';

import { signOut } from "next-auth/react";

export default function SignOutButton() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/auth/signin" })}
      className="w-full bg-white/5 border border-white/10 hover:bg-white/10 text-white font-semibold rounded-xl py-3 transition duration-200"
    >
      Sign Out
    </button>
  );
}
