import { queryOptions } from "@tanstack/react-query";
import { invoiceDetail, invoiceQuery, invoicesPage } from "@/domain/client-invoices";
import { read } from "./orders";
import { api, apiFile, retryOutages as retry } from "./platform";

export const invoicesKey = (email: string) => ["platform", email, "invoices"] as const;

export const invoicesOptions = (email: string, status?: string) =>
  queryOptions({
    queryKey: [...invoicesKey(email), status ?? "all"],
    queryFn: () => read(invoicesPage, api("clientadmin", `/invoices${invoiceQuery(status)}`)),
    retry,
  });

export const invoiceOptions = (email: string, invoiceNumber: string) =>
  queryOptions({
    queryKey: [...invoicesKey(email), "one", invoiceNumber],
    queryFn: () =>
      read(invoiceDetail, api("clientadmin", `/invoices/${encodeURIComponent(invoiceNumber)}`)),
    retry,
  });

export const exportInvoices = (status?: string) =>
  apiFile("clientadmin", `/invoices/export${invoiceQuery(status)}`);

export const exportInvoice = (invoiceNumber: string) =>
  apiFile("clientadmin", `/invoices/${encodeURIComponent(invoiceNumber)}/export`);
