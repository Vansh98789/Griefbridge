import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-6">
      <div className="text-center">
        <div className="text-6xl mb-4">🕯️</div>
        <h1 className="font-serif text-3xl gradient-text mb-2">GriefBridge</h1>
        <p className="text-muted-foreground">You don&apos;t have to do this alone.</p>
      </div>
      {/* New accounts go to onboarding; people who already have one go to the dashboard. */}
      <SignUp
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/onboarding"
        signInFallbackRedirectUrl="/dashboard"
      />
    </div>
  );
}
