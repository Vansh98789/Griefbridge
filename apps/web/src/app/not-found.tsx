import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background text-center px-6">
      <div className="text-7xl mb-6">🕯️</div>
      <h1 className="font-serif text-4xl font-semibold mb-4">Page not found</h1>
      <p className="text-muted-foreground text-lg mb-8 max-w-sm">
        This page doesn&apos;t exist. Let&apos;s get you back to somewhere safe.
      </p>
      <Link
        href="/"
        className="text-candle-400 hover:text-candle-300 underline underline-offset-4 text-sm"
      >
        Return home
      </Link>
    </div>
  );
}
