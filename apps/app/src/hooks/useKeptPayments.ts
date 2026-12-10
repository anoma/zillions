import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  discardKept,
  keptPayments,
  sendKept,
  type KeptPayment,
} from "../lib/keptPayments";
import { useWallet } from "./useWallet";

/**
 * The account's payments the Keychain proved for a page that closed before
 * broadcasting them, and Send and Discard for each.
 */
export function useKeptPayments() {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const query = queryOptions({
    queryKey: ["keptPayments", wallet.id],
    queryFn: () => keptPayments(wallet),
    // Throws until the wallet has synced once; a page reloaded mid-proof
    // also gets its payment after the Keychain is done.
    refetchInterval: 30_000,
    retry: false,
  });
  const { data = [] } = useQuery(query);
  const settled = () => queryClient.invalidateQueries(query);
  const send = useMutation({
    mutationFn: (payment: KeptPayment) => sendKept(wallet, payment),
    onSettled: settled,
  });
  const discard = useMutation({
    mutationFn: discardKept,
    onSettled: settled,
  });
  return { payments: data, send, discard };
}
