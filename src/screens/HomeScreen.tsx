import { motion } from "framer-motion";
import { useState } from "react";
import { HomeHeader } from "../components/home/HomeHeader";
import { BalanceCard } from "../components/home/BalanceCard";
import { QuickActions } from "../components/home/QuickActions";
import { PurchasesHomeCard } from "../components/home/PurchasesHomeCard";
import { WorkHomeCard } from "../components/home/WorkHomeCard";
import { ManageWorksHomeCard } from "../components/home/ManageWorksHomeCard";
import { TodayOverview } from "../components/home/TodayOverview";
import { RecentTransactions } from "../components/home/RecentTransactions";
import type { TransactionRowData } from "../lib/transaction-types";
import { AddTransactionSheet } from "../components/sheets/AddTransactionSheet";
import { AddCreditSheet } from "../components/sheets/AddCreditSheet";
import { useFinanceDashboard } from "../hooks/useFinanceDashboard";
import { mapTransactionRow } from "../lib/convex-mappers";
import type { CreditActivityRowData } from "../lib/activity-types";
import type { DashboardSummary } from "../lib/types";

const EMPTY_SUMMARY: DashboardSummary = {
  totalBalance: 0,
  monthIncome: 0,
  monthExpenses: 0,
  monthNet: 0,
  todayIncome: 0,
  todayExpenses: 0,
  todayNet: 0,
  todayCredit: 0,
  yesterdayNet: 0,
  transactionCount: 0,
};

export function HomeScreen() {
  const { userId, dashboard, transactions, isLoading } = useFinanceDashboard();
  const [editingTransaction, setEditingTransaction] = useState<TransactionRowData | null>(null);
  const [editingCredit, setEditingCredit] = useState<CreditActivityRowData | null>(null);
  const summary = dashboard ?? EMPTY_SUMMARY;
  const rows = (transactions ?? []).map(mapTransactionRow);

  const closeEditSheet = () => {
    setEditingTransaction(null);
  };

  const openEditTransaction = (tx: TransactionRowData) => {
    setEditingTransaction(tx);
  };

  return (
    <div className="px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex max-w-[390px] flex-col gap-5"
      >
        <HomeHeader
          onSelectTransaction={openEditTransaction}
          onSelectCredit={setEditingCredit}
        />
        {isLoading ? (
          <div className="space-y-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-card bg-slate-200/80 shadow-soft dark:bg-white/10" />
            ))}
          </div>
        ) : (
          <>
            <BalanceCard userId={userId} />
            <QuickActions />
            <WorkHomeCard userId={userId} />
            <PurchasesHomeCard userId={userId} />
            <TodayOverview summary={summary} />
            <RecentTransactions transactions={rows} onEditTransaction={openEditTransaction} />
            <ManageWorksHomeCard userId={userId} />
          </>
        )}
      </motion.div>

      <AddTransactionSheet
        open={editingTransaction !== null}
        onClose={closeEditSheet}
        userId={userId}
        variant={editingTransaction?.type ?? "expense"}
        editTransaction={editingTransaction}
      />
      <AddCreditSheet
        open={editingCredit !== null}
        onClose={() => setEditingCredit(null)}
        userId={userId}
        editCredit={editingCredit}
      />
    </div>
  );
}
