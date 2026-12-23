import Link from "next/link";
import { MessagePage } from "./message-page";

export default function NotFound() {
  return (
    <MessagePage
      title="Page not found"
      text="The page you're looking for doesn't exist or has been moved."
    >
      <Link className="action action-primary" href="/">
        Go home
      </Link>
    </MessagePage>
  );
}
