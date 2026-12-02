export type HelpFaq = {
  id: string;
  question: string;
  answer: string;
};

export const HELP_FAQS: HelpFaq[] = [
  {
    id: "add-expense",
    question: "How do I add an expense or income?",
    answer:
      "Tap the + button in the bottom navigation, then choose Expense or Income. Enter the amount, category, payment method, and merchant or source. You can also attach an optional note or event before saving.",
  },
  {
    id: "add-work",
    question: "How do I record daily work expenses?",
    answer:
      "Tap + and choose Add Work, or open Work from Home. Set a start date, add workers with daily rates, and turn on Auto Charge. Expensia saves each worker's pay as a Work expense for every day from the start date through today (or the end date), and stores it in Convex.",
  },
  {
    id: "activity",
    question: "Where can I see all my transactions?",
    answer:
      "Open the Activity tab to browse income, expenses, and credit activity. Use the search icon to find entries by name or note, and the filter icon to group by type, month, or category.",
  },
  {
    id: "events",
    question: "What are Events?",
    answer:
      "Events let you group related spending and income for a trip, wedding, project, or any shared context. Create an event, then link transactions or credits to it so you can track totals in one place.",
  },
  {
    id: "purchases",
    question: "How do purchase lists work?",
    answer:
      "From Home, open Purchases to create shopping lists with item name, quantity, unit (kg, L, pcs, and more), and unit price. Tap a list to see details and edit items later.",
  },
  {
    id: "credits",
    question: "How do I track loans or credit cards?",
    answer:
      "Use Credit from quick add to log a loan or credit card. For loans, enter the provider name, amount, and remaining balance. For cards, add the card name, lender, limit, and balance to keep balances in view.",
  },
  {
    id: "saved-names",
    question: "What are Saved Names?",
    answer:
      "Saved Names store merchants, income sources, lenders, and list names you use often. Manage them under Profile → Lists → Saved Names, or add a new name from the search picker while creating a transaction.",
  },
  {
    id: "budget",
    question: "Can I set a monthly budget?",
    answer:
      "Yes. Set an overall monthly limit and optional category budgets so Insights can show how your spending compares to your targets.",
  },
  {
    id: "dark-mode",
    question: "How do I switch between light and dark mode?",
    answer:
      "Go to Profile → Preferences and choose Light, Dark, or System. System follows your device appearance automatically.",
  },
  {
    id: "security",
    question: "Is my data private?",
    answer:
      "Your expense data stays tied to your signed-in account. Use Profile → Security to manage password and account protection options available for your sign-in method.",
  },
  {
    id: "delete-data",
    question: "How do I edit or delete an entry?",
    answer:
      "Open the transaction, credit, or purchase from Activity, Events, or Purchases, then use Edit. From the edit sheet you can update details or delete the item permanently.",
  },
];
