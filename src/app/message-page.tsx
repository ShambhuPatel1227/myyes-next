import type { ReactNode } from "react";
import { LogoMark } from "@/components/myyes/logo";

/** The full-page message behind "not found" and errors, in the YES brand. */
export function MessagePage({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <main className="myyes message-page">
      <LogoMark size={40} />
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="message-actions">{children}</div>
    </main>
  );
}
