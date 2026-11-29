"use client";

import { startTransition, useActionState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { cancelPaymentAction, syncPaymentAction, type PaymentActionState } from "./editor-actions";

/** Tombol "cek status" (diverifikasi ke Midtrans di Edge Function) dan "batalkan" untuk pembayaran yang menunggu. */
export function PaymentActions({ order, payUrl }: { order: string; payUrl: string | null }) {
  const t = useTranslations("payment");
  const router = useRouter();
  const [sync, syncDo, syncing] = useActionState<PaymentActionState, FormData>(syncPaymentAction, undefined);
  const [cancel, cancelDo, cancelling] = useActionState<PaymentActionState, FormData>(cancelPaymentAction, undefined);
  useEffect(() => { if (sync?.status || cancel?.status) router.refresh(); }, [sync, cancel, router]);
  const submit = (fn: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => fn(fd)); };
  const err = sync?.error || cancel?.error;
  return (
    <div className="grid gap-3" data-testid="payment-actions">
      {err ? <Alert tone="error">{t("actionError")}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        {payUrl ? <a href={payUrl} className="inline-flex rounded-full bg-deep px-5 py-2.5 text-sm font-semibold text-white hover:bg-royal" data-testid="pay-continue">{t("continue")}</a> : null}
        <form onSubmit={submit(syncDo)} action={syncDo}><input type="hidden" name="order" value={order} /><Button type="submit" variant="outline" loading={syncing}>{t("check")}</Button></form>
        <form onSubmit={submit(cancelDo)} action={cancelDo}><input type="hidden" name="order" value={order} /><Button type="submit" variant="ghost" loading={cancelling}>{t("cancel")}</Button></form>
      </div>
    </div>
  );
}
