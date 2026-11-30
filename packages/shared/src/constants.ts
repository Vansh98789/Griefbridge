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

/** How the user relates to the person they lost, as shown in onboarding. */
export const RELATIONSHIPS = {
  parent: "Parent",
  spouse: "Spouse / Partner",
  child: "Child",
  sibling: "Sibling",
  grandparent: "Grandparent",
  friend: "Friend",
  other: "Other",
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
