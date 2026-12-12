import { getAvatar, type AvatarOption } from "../data/avatars";

interface AvatarProps {
  avatarId: string | null;
  name: string;
  size?: number;
  decorative?: boolean;
}

function Hair({ avatar }: { avatar: AvatarOption }) {
  if (avatar.hairStyle === "hijab") {
    return (
      <path d="M22 48c0-23 12-36 28-36s28 13 28 36v28H22V48Zm8-7c5-12 11-17 20-17s15 5 20 17v27H30V41Z"
        fill={avatar.hair} />
    );
  }
  if (avatar.hairStyle === "wrap") {
    return (
      <>
        <path d="M24 43c0-20 11-31 26-31s26 11 26 31v10H24V43Z" fill={avatar.hair} />
        <path d="M22 35c7-8 17-12 28-12s21 4 28 12v10H22V35Z" fill={avatar.clothing} />
      </>
    );
  }
  if (avatar.hairStyle === "afro") {
    return <path d="M24 46c-8-4-10-12-5-18-3-9 4-15 11-15 3-10 14-13 20-7 8-7 19-2 19 7 9-1 15 7 10 15 7 8 3 16-3 19v-8c-7-7-16-10-26-10S31 36 24 43v3Z" fill={avatar.hair} />;
  }
  if (avatar.hairStyle === "locs") {
    return (
      <>
        <path d="M24 43c0-19 10-29 26-29s26 10 26 29v8H24v-8Z" fill={avatar.hair} />
        {[28, 38, 48, 58, 68].map((x) => (
          <path key={x} d={`M${x} 34v27`} stroke={avatar.hair} strokeWidth="5" strokeLinecap="round" />
        ))}
      </>
    );
  }
  if (avatar.hairStyle === "long") {
    return <path d="M23 45c0-20 11-31 27-31s27 11 27 31v34H65V47H35v32H23V45Z" fill={avatar.hair} />;
  }
  return <path d="M23 45c0-20 11-31 27-31s27 11 27 31v7H23v-7Z" fill={avatar.hair} />;
}

export default function Avatar({ avatarId, name, size = 44, decorative = false }: AvatarProps) {
  const avatar = getAvatar(avatarId);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : `${name}'s avatar`}
      aria-hidden={decorative ? true : undefined}
      className="shrink-0 rounded-full"
    >
      <circle cx="50" cy="50" r="50" fill={avatar.background} />
      <path d="M13 100c2-20 15-31 37-31s35 11 37 31H13Z" fill={avatar.clothing} />
      <path d="M42 62h16v16H42z" fill={avatar.skin} />
      <Hair avatar={avatar} />
      <ellipse cx="50" cy="45" rx="20" ry="25" fill={avatar.skin} />
      <ellipse cx="29" cy="47" rx="4" ry="7" fill={avatar.skin} />
      <ellipse cx="71" cy="47" rx="4" ry="7" fill={avatar.skin} />
      <path d="M39 44h5m12 0h5" stroke="#382a26" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M50 46v9" stroke="#754b3a" strokeWidth="2" strokeLinecap="round" />
      <path d="M44 60c4 3 8 3 12 0" fill="none" stroke="#713f37" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
