import { ICON_PATHS } from "../lib/utils.js";

/** Ícone de traço 24x24 (os desenhos estão em ICON_PATHS, src/lib/utils.js — texto fixo do próprio código) */
export default function Icon({ name, size = 20 }) {
  return (
    <svg
      className="ico"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] || "" }}
    />
  );
}
