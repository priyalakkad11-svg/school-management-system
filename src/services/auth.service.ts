import { DEMO_USERS, ROLE_HOME } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import {
  getShellTenantContextAction,
  signInAction,
  signOutAction,
  sendRecoveryOtpAction,
  verifyOtpAction,
  resetPasswordAction,
  setupPasswordAction,
  updateAccountAction,
} from "@/app/actions/auth.actions";
import type { SessionUser, StaffSubRole, UserRole } from "@/types/domain";

export type ShellTenantContext = Awaited<ReturnType<typeof getShellTenantContextAction>>;

export interface ClientAuthSnapshot {
  user: SessionUser | null;
  resolved: boolean;
}

export interface TenantContextSnapshot {
  ctx: ShellTenantContext;
  resolved: boolean;
}

const SERVER_AUTH_SNAPSHOT: ClientAuthSnapshot = { user: null, resolved: false };
const SERVER_TENANT_SNAPSHOT: TenantContextSnapshot = { ctx: null, resolved: false };

let cachedAuthUserId: string | null = null;
let cachedAuthSnapshot: ClientAuthSnapshot = { user: null, resolved: false };
let cachedTenantSnapshot: TenantContextSnapshot = { ctx: null, resolved: false };
let listenerInitialized = false;
let inFlightHydration: Promise<SessionUser | null> | null = null;
let inFlightTenant: Promise<ShellTenantContext> | null = null;
let lastTenantFetchAt = 0;
const TENANT_CTX_TTL_MS = 30_000;

const listeners = new Set<() => void>();
const tenantListeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function notifyTenantListeners() {
  tenantListeners.forEach((fn) => fn());
}

function setAuthSnapshot(user: SessionUser | null, resolved: boolean) {
  cachedAuthSnapshot = { user, resolved };
  notifyListeners();
}

function setTenantSnapshot(ctx: ShellTenantContext, resolved: boolean) {
  if (!ctx) lastTenantFetchAt = 0;
  cachedTenantSnapshot = { ctx, resolved };
  notifyTenantListeners();
}

function refreshTenantContextInternal(force = true): Promise<ShellTenantContext> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (
    !force &&
    cachedTenantSnapshot.resolved &&
    Date.now() - lastTenantFetchAt < TENANT_CTX_TTL_MS
  ) {
    return Promise.resolve(cachedTenantSnapshot.ctx);
  }
  if (inFlightTenant) return inFlightTenant;
  inFlightTenant = getShellTenantContextAction()
    .then((ctx) => {
      lastTenantFetchAt = Date.now();
      setTenantSnapshot(ctx, true);
      return ctx;
    })
    .catch(() => {
      // Keep last known tenant context on transient failures, but mark resolved so nav does not hang
      setTenantSnapshot(cachedTenantSnapshot.ctx, true);
      return cachedTenantSnapshot.ctx;
    })
    .finally(() => {
      inFlightTenant = null;
    });
  return inFlightTenant;
}

async function hydrateCurrentUser(): Promise<SessionUser | null> {
  if (typeof window === "undefined") return null;
  if (inFlightHydration) return inFlightHydration;

  inFlightHydration = (async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        cachedAuthUserId = null;
        setAuthSnapshot(null, true);
        setTenantSnapshot(null, true);
        return null;
      }

      const authChanged = cachedAuthUserId !== null && cachedAuthUserId !== user.id;
      cachedAuthUserId = user.id;
      if (authChanged) {
        setTenantSnapshot(null, false);
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("id, user_code, full_name, email, role, subtitle, initials, school_id, sub_role")
        .eq("id", user.id)
        .is("deleted_at", null)
        .maybeSingle();

      if (profile) {
        const nextUser: SessionUser = {
          id: profile.user_code ?? profile.id,
          name: profile.full_name,
          email: profile.email,
          role: profile.role as UserRole,
          initials: profile.initials,
          subtitle: profile.subtitle || profile.role,
          schoolId: profile.school_id,
          subRole: (profile.sub_role as StaffSubRole | null) ?? null,
        };
        setAuthSnapshot(nextUser, true);
        if (authChanged) {
          void refreshTenantContextInternal();
        }
        return nextUser;
      }

      setAuthSnapshot(cachedAuthSnapshot.user, true);
      return cachedAuthSnapshot.user;
    } catch {
      setAuthSnapshot(cachedAuthSnapshot.user, true);
      return cachedAuthSnapshot.user;
    } finally {
      inFlightHydration = null;
    }
  })();

  return inFlightHydration;
}

function ensureClientListeners() {
  if (typeof window === "undefined" || listenerInitialized) return;
  listenerInitialized = true;
  const supabase = createClient();
  supabase.auth.onAuthStateChange((_event, session) => {
    const nextUid = session?.user?.id ?? null;
    if (nextUid !== cachedAuthUserId) {
      cachedAuthUserId = nextUid;
      setTenantSnapshot(null, nextUid === null);
    }
    void hydrateCurrentUser();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void hydrateCurrentUser();
    }
  });
  void hydrateCurrentUser();
}

export const AuthService = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    ensureClientListeners();
    return () => {
      listeners.delete(listener);
    };
  },

  subscribeTenantContext(listener: () => void): () => void {
    tenantListeners.add(listener);
    ensureClientListeners();
    return () => {
      tenantListeners.delete(listener);
    };
  },

  getAuthSnapshot(): ClientAuthSnapshot {
    return cachedAuthSnapshot;
  },

  getServerAuthSnapshot(): ClientAuthSnapshot {
    return SERVER_AUTH_SNAPSHOT;
  },

  getTenantContextSnapshot(): TenantContextSnapshot {
    return cachedTenantSnapshot;
  },

  getServerTenantContextSnapshot(): TenantContextSnapshot {
    return SERVER_TENANT_SNAPSHOT;
  },

  refreshTenantContext(): Promise<ShellTenantContext> {
    lastTenantFetchAt = 0;
    return refreshTenantContextInternal(true);
  },

  ensureFreshTenantContext(): Promise<ShellTenantContext> {
    return refreshTenantContextInternal(false);
  },

  async signInWithCredentials(params: {
    role: UserRole;
    schoolCode?: string;
    identifier: string;
    password: string;
    rememberDevice?: boolean;
  }): Promise<{ ok: boolean; user?: SessionUser; redirectTo?: string; error?: string }> {
    const res = await signInAction({
      role: params.role,
      schoolCode: params.schoolCode,
      identifier: params.identifier,
      password: params.password,
      rememberDevice: params.rememberDevice ?? true,
    });
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error ?? "Sign in failed." };
    }
    cachedAuthUserId = null;
    setAuthSnapshot(res.data.user, true);
    setTenantSnapshot(null, false);
    void refreshTenantContextInternal();
    return {
      ok: true,
      user: res.data.user,
      redirectTo: res.data.redirectTo,
    };
  },

  signIn(role: import("@/types/domain").PortalLoginRole): { user: SessionUser; redirectTo: string } {
    return {
      user: DEMO_USERS[role],
      redirectTo: ROLE_HOME[role],
    };
  },

  async signOut(): Promise<void> {
    cachedAuthUserId = null;
    setAuthSnapshot(null, true);
    setTenantSnapshot(null, true);
    if (typeof window !== "undefined") {
      const supabase = createClient();
      await supabase.auth.signOut({ scope: "local" });
    }
    await signOutAction();
  },

  getCurrentClientUser(): SessionUser {
    return cachedAuthSnapshot.user ?? DEMO_USERS.admin;
  },

  async refreshClientUser(): Promise<SessionUser | null> {
    return hydrateCurrentUser();
  },

  sendRecoveryOtp: sendRecoveryOtpAction,
  verifyOtp: verifyOtpAction,
  resetPassword: resetPasswordAction,
  setupPassword: setupPasswordAction,
  updateAccount: updateAccountAction,
};
