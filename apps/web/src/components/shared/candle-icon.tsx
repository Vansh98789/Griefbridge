import { cn } from "@/lib/utils";

interface CandleIconProps {
  className?: string;
}

export function CandleIcon({ className }: CandleIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("w-6 h-6", className)}
    >
      {/* Flame */}
      <path
        d="M12 2C12 2 10 5 10 7C10 8.1 10.9 9 12 9C13.1 9 14 8.1 14 7C14 5 12 2 12 2Z"
        fill="currentColor"
        opacity="0.9"
      />
      {/* Candle body */}
      <rect x="9" y="10" width="6" height="12" rx="1" fill="currentColor" opacity="0.7" />
      {/* Wick */}
      <line
        x1="12"
        y1="9"
        x2="12"
        y2="11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Wax drip */}
      <path
        d="M9 14C8 14 7.5 15 7.5 16H9V14Z"
        fill="currentColor"
        opacity="0.5"
      />
    </svg>
  );
}
