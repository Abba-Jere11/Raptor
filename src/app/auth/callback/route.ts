import { createServerClient } from "@supabase/ssr";
import { type EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { routes } from "@/lib/routes";

function safePath(raw: string | null, fallback: string) {
  if (!raw) return fallback;
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
}

function resetErrorRedirect(request: NextRequest, message: string) {
  const url = request.nextUrl.clone();
  url.pathname = routes.reset;
  url.search = "";
  url.searchParams.set("error", message);
  return NextResponse.redirect(url);
}

/**
 * Completes Supabase email links (password recovery and staff invites).
 * Session cookies are written onto the redirect response so /sign-in/reset
 * sees the authenticated recovery session.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const next = safePath(request.nextUrl.searchParams.get("next"), routes.reset);

  const redirect = NextResponse.redirect(new URL(next, request.nextUrl.origin));
  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirect.cookies.set(name, value, options);
        });
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return resetErrorRedirect(
        request,
        "That reset link is invalid or has expired. Request a new one.",
      );
    }
    return redirect;
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) {
      return resetErrorRedirect(
        request,
        "That reset link is invalid or has expired. Request a new one.",
      );
    }
    return redirect;
  }

  return resetErrorRedirect(
    request,
    "That reset link is incomplete. Request a new password reset email.",
  );
}
