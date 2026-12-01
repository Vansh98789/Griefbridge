import { ClerkProvider } from "@clerk/nextjs";

export const dynamic = "force-dynamic";

export default function ClerkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Clerk Core 3: where to go after signing out is set here (UserButton no longer takes it).
  return (
    <ClerkProvider
      afterSignOutUrl="/"
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/onboarding"
    >
      {children}
    </ClerkProvider>
  );
}
