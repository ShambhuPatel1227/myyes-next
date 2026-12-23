import { toast } from "sonner";
import { NOW } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { jobNo } from "@/domain/job-orders";
import { dateLabel } from "@/domain/myyes";
import { orderDestination } from "@/domain/order-intake";
import { backfillOrder } from "@/domain/release";
import { useDemo } from "./context";

/** Raises the automatic replacement request for people who left, and tells both sides. */
export function useBackfill() {
  const demo = useDemo();
  return (req: Requisition, names: string[]) => {
    const destination = orderDestination({
      client: demo.db.clients.find((c) => c.name === req.client),
      locations: demo.db.locations,
      selected: req.location,
    });
    if (destination.problem !== null) {
      toast.error(destination.problem);
      return null;
    }
    const source = demo.tickets.find((t) => t.orderNumber === req.id && t.kind === "New order");
    const r = backfillOrder(req, source, names, {
      tickets: demo.tickets,
      company: req.client,
      email: source?.request?.requesterEmail ?? "",
      destination: destination.value,
      now: NOW,
      date: dateLabel(NOW),
    });
    if (r.problem !== null) {
      toast.error(r.problem);
      return null;
    }
    const t = r.value;
    demo.setTickets((all) => [t, ...all]);
    demo.notify(
      "staff",
      req.client,
      `New order ${t.id}: replacement for ${names.join(", ")} on ${jobNo(req.id)}`,
      t.id,
    );
    demo.notify(
      "client",
      req.client,
      `${names.join(", ")} left ${jobNo(req.id)}. Replacement ${t.id} was requested automatically.`,
      `/portal/orders/${jobNo(req.id)}`,
    );
    demo.log("client", "order.auto_replacement", t.id, { order: jobNo(req.id) }, "myYES");
    return t;
  };
}
