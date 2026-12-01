"use client";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { CheckIcon, TrashIcon, XIcon } from "@/components/icons";

type Action = (fd: FormData) => void | Promise<void>;

const SEL = 'input[type=checkbox][name=ids][form="bulk"]';

/** Bulk bar for a table of rows whose checkboxes carry form="bulk". */
export function BulkBar({ back, approve, reject, remove, label = "products" }: { back: string; approve?: Action; reject?: Action; remove?: Action; label?: string }) {
  const [n, setN] = useState(0);
  const [total, setTotal] = useState(0);
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const count = () => {
      const boxes = document.querySelectorAll<HTMLInputElement>(SEL);
      const on = [...boxes].filter((b) => b.checked).length;
      setN(on);
      setTotal(boxes.length);
      if (all.current) {
        all.current.checked = boxes.length > 0 && on === boxes.length;
        all.current.indeterminate = on > 0 && on < boxes.length;
      }
    };
    count();
    document.addEventListener("change", count);
    return () => document.removeEventListener("change", count);
  }, []);
  const toggleAll = (v: boolean) => {
    document.querySelectorAll<HTMLInputElement>(SEL).forEach((b) => (b.checked = v));
    document.dispatchEvent(new Event("change"));
  };
  return (
    <form id="bulk" className="ad-bulk" action={approve ?? remove}>
      <input type="hidden" name="back" value={back} />
      <label className="ad-chk">
        <input ref={all} type="checkbox" disabled={!total} onChange={(e) => toggleAll(e.target.checked)} aria-label="Select all on this page" />
        <span>Select all on page</span>
      </label>
      <span className="ad-bulk-n">{n ? `${n} of ${total} ${label} selected` : `${total} ${label} on this page`}</span>
      <div className="ad-bulk-b">
        {approve && <BulkBtn action={approve} disabled={!n} cls="ad-bk-ok"><CheckIcon size={16} />Approve</BulkBtn>}
        {reject && <BulkBtn action={reject} disabled={!n} cls="ad-bk-no"><XIcon size={16} />Reject</BulkBtn>}
        {remove && (
          <BulkBtn action={remove} disabled={!n} cls="ad-bk-del" confirmMsg={`Delete ${n} ${label} permanently? Their offers and price history are deleted too.`}>
            <TrashIcon size={16} />Delete
          </BulkBtn>
        )}
      </div>
    </form>
  );
}

function BulkBtn({ action, disabled, cls, confirmMsg, children }: { action: Action; disabled: boolean; cls: string; confirmMsg?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      formAction={action}
      className={`ad-bk ${cls}`}
      disabled={disabled || pending}
      onClick={(e) => { if (confirmMsg && !window.confirm(confirmMsg)) e.preventDefault(); }}
    >
      {children}
    </button>
  );
}

/** Submit button that asks for confirmation first (deletes). */
export function ConfirmButton({ message, className, children, label, formAction }: { message: string; className?: string; children: React.ReactNode; label?: string; formAction?: Action }) {
  return (
    <button type="submit" formAction={formAction} className={className} aria-label={label} title={label} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

/** Submit button that shows a busy label while its form is pending. */
export function SubmitButton({ children, busy = "Saving…", className = "ad-cta" }: { children: React.ReactNode; busy?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending}>{pending ? busy : children}</button>;
}
