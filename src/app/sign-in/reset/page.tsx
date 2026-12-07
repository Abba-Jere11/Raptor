import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/portal/AuthFrame";
import { ResetRequestForm } from "@/app/sign-in/SignInForm";
import { UpdatePasswordForm } from "@/app/sign-in/reset/UpdatePasswordForm";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false, nocache: true } };

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    return (
      <AuthFrame title="Choose a new password" note="You are signed in with a recovery link. Set a new password, then complete two-step verification.">
        <UpdatePasswordForm />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Reset password" note="We will email a link if the address has an account.">
      {error && (
        <p role="alert" className="mb-4 text-sm text-crimson">
          {error}
        </p>
      )}
      <ResetRequestForm />
      <p className="mt-4 text-sm">
        <Link href={routes.signIn} className="font-semibold underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
