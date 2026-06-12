import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import SignOutButton from "../../components/SignOutButton";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-[#e8e6e0] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111113] border border-white/5 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#f0c060] to-transparent opacity-50" />

        <div className="text-center mb-8">
          <h1 className="font-sans font-extrabold text-2xl tracking-tight text-white mb-2">
            Shift<span className="text-[#f0c060]">Bridge</span> Dashboard
          </h1>
          <p className="text-sm text-[#8a8880]">
            Authenticated session details placeholder
          </p>
        </div>

        <div className="space-y-4 text-sm bg-[#18181c] p-4 rounded-xl border border-white/5">
          <div className="flex justify-between border-b border-white/5 pb-2">
            <span className="text-[#8a8880]">Email:</span>
            <span className="font-mono text-white">{session?.user?.email}</span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-2">
            <span className="text-[#8a8880]">Organization ID:</span>
            <span className="font-mono text-[#f0c060]">{session?.user?.orgId || "N/A"}</span>
          </div>
          <div className="flex justify-between border-b border-white/5 pb-2">
            <span className="text-[#8a8880]">Staff ID:</span>
            <span className="font-mono text-[#40c8a0]">{session?.user?.staffId || "N/A"}</span>
          </div>
          <div className="flex justify-between pb-1">
            <span className="text-[#8a8880]">Role:</span>
            <span className="font-medium text-white">
              {session?.user?.isManager ? "Manager 👑" : "Staff Member 👤"}
            </span>
          </div>
        </div>

        <div className="mt-8">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
