import "../styles/brand.css";

const AVATAR_COLOURS = [
  { bg: "#dff1e5", fg: "#144a30" },
  { bg: "#fbe9e1", fg: "#8f3d1d" },
  { bg: "#fbf0d4", fg: "#7a560d" },
  { bg: "#dcf0ef", fg: "#0a4a4d" },
  { bg: "#efe6f6", fg: "#5a3a78" },
  { bg: "#e4ecf8", fg: "#2c4a7a" },
];

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type AvatarProps = {
  name: string;
  size?: "sm" | "md" | "lg";
  shape?: "circle" | "rounded";
};

/**
 * Deterministic initials avatar. The colour is derived from the name so the
 * same person or group always gets the same colour across pages.
 */
export function Avatar({ name, size = "md", shape = "circle" }: AvatarProps) {
  const palette = AVATAR_COLOURS[hashString(name) % AVATAR_COLOURS.length];

  return (
    <span
      className={`avatar avatar--${size} avatar--${shape}`}
      style={{ background: palette.bg, color: palette.fg }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}

export function GroupAvatar({ name, size = "md" }: Omit<AvatarProps, "shape">) {
  return <Avatar name={name} size={size} shape="rounded" />;
}
