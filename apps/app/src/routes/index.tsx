import { createFileRoute } from "@tanstack/react-router";
import { KeptPayments } from "../components/KeptPayments";
import { MigrationSection } from "../components/MigrationSection";
import { TotalBalance } from "../components/TotalBalance";
import { TransactionHistory } from "../components/TransactionHistory";

export const Route = createFileRoute("/")({
  component: HomeRoute,
});

function HomeRoute() {
  return (
    <>
      <TotalBalance />
      <KeptPayments />
      <MigrationSection />
      <hr className="border-line-strong" />
      <TransactionHistory title="Recent transactions" limit={5} />
    </>
  );
}
