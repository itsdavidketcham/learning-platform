export type AvatarHairStyle = "afro" | "locs" | "short" | "long" | "wrap" | "hijab";

export interface AvatarOption {
  id: string;
  label: string;
  skin: string;
  hair: string;
  clothing: string;
  background: string;
  hairStyle: AvatarHairStyle;
}

export const AVATARS: AvatarOption[] = [
  { id: "ama", label: "Ama", skin: "#8b503b", hair: "#241a18", clothing: "#2f6b55", background: "#dcebe3", hairStyle: "afro" },
  { id: "neo", label: "Neo", skin: "#542f2a", hair: "#171717", clothing: "#b16b43", background: "#f1e4d7", hairStyle: "locs" },
  { id: "lindi", label: "Lindi", skin: "#a9674d", hair: "#211a19", clothing: "#725b83", background: "#e9e1ee", hairStyle: "short" },
  { id: "zola", label: "Zola", skin: "#704333", hair: "#d5a74f", clothing: "#356878", background: "#d9e8ea", hairStyle: "wrap" },
  { id: "jay", label: "Jay", skin: "#d2a17e", hair: "#45332b", clothing: "#3d7067", background: "#deebe6", hairStyle: "short" },
  { id: "sam", label: "Sam", skin: "#bd8466", hair: "#302321", clothing: "#a9544c", background: "#f1e1dc", hairStyle: "long" },
  { id: "tumi", label: "Tumi", skin: "#926049", hair: "#4b3631", clothing: "#596d91", background: "#e0e5ef", hairStyle: "hijab" },
  { id: "kai", label: "Kai", skin: "#e0b48d", hair: "#5b402c", clothing: "#bd8a37", background: "#f1ead7", hairStyle: "afro" },
];

export const DEFAULT_AVATAR = AVATARS[0];

export function getAvatar(avatarId: string | null | undefined) {
  return AVATARS.find((avatar) => avatar.id === avatarId) ?? DEFAULT_AVATAR;
}

export function isAvatarId(value: unknown): value is string {
  return typeof value === "string" && AVATARS.some((avatar) => avatar.id === value);
}
