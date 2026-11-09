import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-6">
      <div className="text-center">
        <div className="text-6xl mb-4">🕯️</div>
        <h1 className="font-serif text-3xl gradient-text mb-2">Welcome back</h1>
        <p className="text-muted-foreground">We&apos;re here whenever you need us.</p>
      </div>
      <SignIn />
    </div>
  );
}
