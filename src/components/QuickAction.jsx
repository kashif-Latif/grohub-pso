import { Link } from "react-router-dom";
import Icon from "./Icon";

/** One tile on the home screen. Not-ready tiles are shown but cannot be opened. */
export default function QuickAction({ action }) {
  const body = (
    <>
      <span className={`facet flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-card ${action.chip}`}>
        <Icon name={action.icon} />
      </span>
      <span className="mt-4 block text-md font-bold text-ink">{action.title}</span>
      <span className="mt-0.5 block text-sm text-mist">{action.hint}</span>
      {!action.ready && <span className="pill absolute right-3 top-3 bg-white/80 text-mist">Soon</span>}
    </>
  );

  const box = `relative block rounded-card p-4 text-left ${action.tint}`;

  if (!action.ready) {
    return (
      <div className={`${box} cursor-not-allowed opacity-80`} aria-disabled="true">
        {body}
      </div>
    );
  }
  return (
    <Link to={action.to} className={`${box} focus-ring transition-transform hover:-translate-y-0.5 hover:shadow-lift`}>
      {body}
    </Link>
  );
}
