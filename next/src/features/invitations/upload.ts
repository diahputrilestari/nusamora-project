"use client";

import { createClient } from "@/lib/supabase/client";
import { uploadPath } from "@/lib/invitations/content";

export type UploadError = "type" | "size" | "read" | "tooBig" | "upload";
export class PhotoError extends Error { constructor(public code: UploadError) { super(code); } }

/** Perkecil ke sisi terpanjang 1600 px dan ubah ke WebP di browser (metadata EXIF ikut terbuang). */
function resizeToWebp(file: File, max = 1600): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob((b) => (b ? resolve(b) : reject(new PhotoError("read"))), "image/webp", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(u); reject(new PhotoError("read")); };
    img.src = u;
  });
}

/**
 * Unggah foto ke bucket invitation-media/<uid>/<undangan>/… dengan sesi pengguna (kebijakan Storage + batas bucket
 * 3 MB di server). Mengembalikan URL publik yang kemudian divalidasi save_invitation.
 */
export async function uploadPhoto(file: File, o: { userId: string; invitationId: string; maxMb: number }): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new PhotoError("type");
  if (file.size > 15 * 1024 * 1024) throw new PhotoError("size");
  const blob = await resizeToWebp(file);
  if (blob.size > Math.min(3, o.maxMb) * 1048576) throw new PhotoError("tooBig");
  const sb = createClient();
  const path = uploadPath(o.userId, o.invitationId, Date.now(), Math.random().toString(36).slice(2, 9));
  const { error } = await sb.storage.from("invitation-media").upload(path, blob, { contentType: "image/webp", upsert: false });
  if (error) throw new PhotoError("upload");
  return sb.storage.from("invitation-media").getPublicUrl(path).data.publicUrl;
}

export async function removePhoto(path: string): Promise<void> {
  try { await createClient().storage.from("invitation-media").remove([path]); } catch { /* foto yatim dibersihkan admin */ }
}
