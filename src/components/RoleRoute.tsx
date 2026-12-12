import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { getMessage, isUserRole, type UserRole } from "../lib/profiles";
import { supabase } from "../lib/supabase";

export default function RoleRoute({ role, children }: { role: UserRole; children: ReactNode }) {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [verifiedRole, setVerifiedRole] = useState<UserRole | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId || !supabase) {
      setChecking(false);
      return;
    }

    let active = true;
    const client = supabase;
    async function verifyRole() {
      setChecking(true);
      setError("");
      try {
        const { data, error: roleError } = await client
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .single();
        if (roleError) throw roleError;
        if (!data || !isUserRole(data.role)) throw new Error("Your account role could not be verified.");
        if (active) setVerifiedRole(data.role);
      } catch (cause) {
        if (active) setError(getMessage(cause));
      } finally {
        if (active) setChecking(false);
      }
    }
    void verifyRole();
    return () => { active = false; };
  }, [userId]);

  if (loading || checking) return <p role="status" className="py-12 text-center text-slate-600">Verifying account permissions...</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (error) return <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">Access could not be verified: {error}</p>;
  if (verifiedRole !== role) return <Navigate to="/dashboard" replace />;
  return children;
}
