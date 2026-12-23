// Menu photos are stored as Cloudinary public ids and requested at the size each screen needs.
// Sample rows may store a full https URL instead (demo photos); those are used as they are.

const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

export function photoUrl(photo: string | null | undefined, width: number): string | null {
  if (!photo) return null;
  if (photo.startsWith("https://")) return photo;
  if (!cloudName) return null;
  return `https://res.cloudinary.com/${cloudName}/image/upload/f_auto,q_auto,c_fill,w_${Math.round(width)}/${photo}`;
}
