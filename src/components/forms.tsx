"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Camera, CircleAlert, CircleCheck } from "lucide-react";

type State = { error?: string; ok?: boolean; message?: string } | undefined;
type Act = (prev: State, fd: FormData) => Promise<State>;

export function SubmitButton({ children, className = "btn-primary w-full" }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? "Saving…" : children}
    </button>
  );
}

/** A form wired to a server action. Shows errors; resets on success. */
export function ActionForm({
  action,
  children,
  submit,
  submitClass,
  className = "space-y-3",
  resetOnSuccess = true,
  successMessage = "Saved",
  onDone,
  confirm: confirmText,
}: {
  action: Act;
  children?: ReactNode;
  submit?: ReactNode;
  submitClass?: string;
  className?: string;
  resetOnSuccess?: boolean;
  successMessage?: string;
  onDone?: () => void;
  confirm?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      setFlash(state.message ?? successMessage);
      router.refresh();
      onDone?.();
      const t = setTimeout(() => setFlash(null), 2500);
      return () => clearTimeout(t);
    }
  }, [state, resetOnSuccess, successMessage, router, onDone]);

  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {children}
      {state?.error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
          <CircleAlert className="mt-px size-4 shrink-0" />
          {state.error}
        </p>
      )}
      {flash && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-sm font-medium text-brand-700">
          <CircleCheck className="mt-px size-4 shrink-0" />
          {flash}
        </p>
      )}
      {submit !== undefined && <SubmitButton className={submitClass}>{submit}</SubmitButton>}
    </form>
  );
}

/** Small one-click action button (mark done, delete, approve...). */
export function ActionButton({
  action,
  fields,
  children,
  className = "btn-light btn-sm",
  confirm: confirmText,
}: {
  action: Act;
  fields: Record<string, string>;
  children: ReactNode;
  className?: string;
  confirm?: string;
}) {
  return (
    <ActionForm action={action} confirm={confirmText} className="inline" submit={children} submitClass={className} successMessage="Done">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
    </ActionForm>
  );
}

/** Photo picker that shrinks photos on the phone before upload (saves mobile data). */
export function PhotoInput({ name, multiple = false, label = "Add photo", capture = true }: { name: string; multiple?: boolean; label?: string; capture?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function onChange() {
    const input = ref.current;
    if (!input?.files?.length) return setPreviews([]);
    setBusy(true);
    try {
      const dt = new DataTransfer();
      const urls: string[] = [];
      for (const f of Array.from(input.files)) {
        const out = f.type.startsWith("image/") ? await compressImage(f) : f;
        dt.items.add(out);
        if (out.type.startsWith("image/")) urls.push(URL.createObjectURL(out));
      }
      input.files = dt.files;
      setPreviews(urls);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <label className="flex min-h-24 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#c9d6d1] bg-brand-50/50 px-4 py-4 text-[15px] font-semibold text-brand-700 transition active:bg-brand-50">
        <Camera className="size-7" strokeWidth={1.8} />
        {busy ? "Preparing…" : label}
        <input
          ref={ref}
          type="file"
          name={name}
          accept="image/*,application/pdf"
          multiple={multiple}
          {...(capture && !multiple ? { capture: "environment" as const } : {})}
          className="sr-only"
          onChange={onChange}
        />
      </label>
      {previews.length > 0 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {previews.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="" className="size-20 shrink-0 rounded-xl object-cover ring-1 ring-black/5" />
          ))}
        </div>
      )}
    </div>
  );
}

export async function compressImage(file: File, maxSide = 1600, quality = 0.75): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
