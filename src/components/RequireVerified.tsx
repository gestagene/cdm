import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { isVerified } from "@/utils/verification";
import { UnverifiedFallback } from "./fallback";

export function RequireVerified({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated) return <Redirect href="/verification" />;
  if (!isVerified(user)) return <UnverifiedFallback />;
  return <>{children}</>;
}
