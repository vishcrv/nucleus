import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyItems } from "../items/components/EmptyItems";
import "./NotFoundPage.css";

export function NotFoundPage() {
  return (
    <div className="not-found-page">
      <EmptyItems
        icon={<Compass size={28} />}
        heading="Page not found"
        text="There's nothing here. The link might be broken or the page may have moved."
        action={
          <Link to="/" className="btn-primary">
            Back home
          </Link>
        }
      />
    </div>
  );
}
