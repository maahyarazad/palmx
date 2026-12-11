import './Spinner.css';

// Indeterminate loading spinner (see Spinner.css for the technique and the
// custom properties that style it). A <progress> without a `value` is
// indeterminate, which assistive technology announces as in-progress; the
// accessible name is the `label`.
export default function Spinner({ label = 'Loading', className = '', style }) {
  return (
    <progress
      className={`loading-spinner ${className}`.trim()}
      aria-label={label}
      style={style}
    />
  );
}

// Centred full-viewport spinner for the initial page load.
export function FullPageSpinner() {
  return (
    <div className="loading-screen">
      <Spinner />
    </div>
  );
}
