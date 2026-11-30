"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Avatar } from "@/components/Avatar";
import { Alert, Modal, Spinner } from "@/components/ui";

const BUCKET = "avatars";
const SIZE = 320;

/** Rasmni kvadrat qilib qirqib, kichraytiradi (EXIF/GPS ma'lumotlari ham olib tashlanadi) */
async function toSquare(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close?.();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.86));
  if (blob && blob.type === "image/webp") return blob;
  const jpg = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
  if (!jpg) throw new Error("encode");
  return jpg;
}

function storagePath(url: string | null | undefined, uid: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const path = decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
  return path.startsWith(`${uid}/`) ? path : null;
}

export function ProfileEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, profile, refresh } = useSession();
  const [supabase] = useState(() => createClient());
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(profile?.full_name ?? "");
    setPreview(null);
    setBlob(null);
    setRemovePhoto(false);
    setError("");
  }, [open, profile?.full_name]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type)) return setError("JPG, PNG yoki WEBP rasm tanlang.");
    if (file.size > 10 * 1024 * 1024) return setError("Rasm 10 MB dan oshmasin.");
    try {
      const b = await toSquare(file);
      setBlob(b);
      setRemovePhoto(false);
      setPreview(URL.createObjectURL(b));
    } catch {
      setError("Bu rasmni ochib bo‘lmadi. Boshqa rasm tanlang.");
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    const clean = name.replace(/\s+/g, " ").trim();
    if (clean.length < 3 || clean.length > 60) return setError("Ism 3–60 ta belgidan iborat bo‘lsin.");
    if (/[0-9<>{}@#$%^&*=+_/\\|~"!?;:()[\]]/.test(clean)) return setError("Ismda raqam va maxsus belgilar bo‘lmasin.");
    setSaving(true);
    setError("");
    const old = storagePath(profile?.avatar_url, user.id);
    let url: string | null = removePhoto ? null : profile?.avatar_url ?? null;
    if (blob) {
      const ext = blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${user.id}/${Date.now()}.${ext}`;
      const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
      if (up.error) {
        setSaving(false);
        return setError("Rasmni yuklab bo‘lmadi. Administrator yangi SQL faylni ishga tushirganini tekshiring.");
      }
      url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
    const { error: err } = await supabase.rpc("update_my_profile", { p_full_name: clean, p_avatar_url: url });
    setSaving(false);
    if (err) {
      return setError(err.message?.includes("Ism") ? err.message : "Saqlab bo‘lmadi. Qayta urinib ko‘ring.");
    }
    // Eski rasmni o'chirish (yangisi saqlangandan keyin)
    if (old && (blob || removePhoto)) supabase.storage.from(BUCKET).remove([old]);
    await refresh();
    onClose();
  }

  const shown = removePhoto ? null : preview ?? profile?.avatar_url ?? null;

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title="Profilni tahrirlash">
      <form onSubmit={save} className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={name || profile?.full_name} url={shown} className="h-20 w-20 text-2xl" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost btn-sm">
              📷 {shown ? "Rasmni almashtirish" : "Rasm qo‘yish"}
            </button>
            {shown && (
              <button
                type="button"
                onClick={() => {
                  setRemovePhoto(true);
                  setBlob(null);
                  setPreview(null);
                }}
                className="btn btn-ghost btn-sm text-coral-500"
              >
                Olib tashlash
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pe-name">Ism-familiya</label>
          <input id="pe-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="input" autoComplete="name" required />
          <p className="hint">Masalan: Dilnoza Rahimova. Reytinglarda va sertifikatda shu ism chiqadi.</p>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-ghost">Bekor qilish</button>
          <button type="submit" disabled={saving} className="btn btn-primary">{saving && <Spinner />}Saqlash</button>
        </div>
      </form>
    </Modal>
  );
}
