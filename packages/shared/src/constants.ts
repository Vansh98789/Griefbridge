export const GRIEF_STAGES = [
  "shock",
  "denial",
  "anger",
  "bargaining",
  "depression",
  "acceptance",
  "integration",
] as const;

export const TASK_TIMELINES = {
  week1: "First Week",
  month1: "First Month",
  month3: "First 3 Months",
  month6: "First 6 Months",
  year1: "First Year",
} as const;

export const DOCUMENT_TYPES = {
  will: "Will / Testament",
  insurance_policy: "Insurance Policy",
  bank_statement: "Bank Statement",
  property_deed: "Property Deed",
  tax_return: "Tax Return",
  subscription: "Subscription / Service",
  other: "Other Document",
} as const;

export const TASK_CATEGORIES = {
  financial: "Financial",
  legal: "Legal",
  government: "Government",
  subscriptions: "Subscriptions",
  social_media: "Social Media",
  insurance: "Insurance",
  property: "Property",
  medical: "Medical",
  personal: "Personal",
} as const;

export const DEFAULT_TASKS: Array<{
  title: string;
  description: string;
  category: string;
  priority: string;
  timeline: string;
  legalContext: string;
}> = [
  {
    title: "Obtain certified copies of the death certificate",
    description:
      "You will need multiple certified copies (typically 10–12) for banks, insurance companies, government agencies, and property transfers.",
    category: "legal",
    priority: "critical",
    timeline: "week1",
    legalContext:
      "Death certificates are issued by the county/municipality where the death occurred. Each copy costs $10–25.",
  },
  {
    title: "Notify Social Security Administration",
    description:
      "Report the death to stop benefit payments. Surviving spouses and dependents may be eligible for survivor benefits.",
    category: "government",
    priority: "critical",
    timeline: "week1",
    legalContext: "Call 1-800-772-1213. Overpayments must be returned.",
  },
  {
    title: "Contact the deceased's employer",
    description:
      "Notify HR to stop payroll, collect final paycheck, and inquire about life insurance, pension, and 401(k) benefits.",
    category: "financial",
    priority: "high",
    timeline: "week1",
    legalContext: "COBRA continuation coverage must be elected within 60 days.",
  },
  {
    title: "File for probate if required",
    description:
      "If the estate exceeds your state's small estate threshold, you may need to open probate proceedings.",
    category: "legal",
    priority: "high",
    timeline: "month1",
    legalContext:
      "Probate thresholds vary by state ($50K–$180K). Assets with named beneficiaries bypass probate.",
  },
  {
    title: "Notify credit bureaus",
    description:
      "Contact Equifax, Experian, and TransUnion to place a deceased alert and prevent identity theft.",
    category: "financial",
    priority: "high",
    timeline: "month1",
    legalContext: "Send a certified copy of the death certificate to each bureau.",
  },
  {
    title: "Cancel or transfer subscriptions",
    description:
      "Cancel streaming services, magazines, memberships. Some may have refund policies.",
    category: "subscriptions",
    priority: "medium",
    timeline: "month1",
    legalContext: "Keep records of cancellation confirmations.",
  },
  {
    title: "File the final income tax return",
    description:
      "A final federal and state tax return must be filed for the year of death.",
    category: "financial",
    priority: "high",
    timeline: "month6",
    legalContext:
      "Deadline is April 15 of the following year. An extension can be filed.",
  },
  {
    title: "Memorialize or close social media accounts",
    description:
      "Facebook, Instagram, LinkedIn, and other platforms have memorialization or removal request processes.",
    category: "social_media",
    priority: "low",
    timeline: "month3",
    legalContext:
      "Facebook allows memorialization or removal. LinkedIn has a removal-only policy.",
  },
];
