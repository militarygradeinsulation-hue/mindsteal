import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { submitAccessRequest } from "@/lib/request-access.functions";

type Status = "idle" | "sending" | "sent" | "error";

export function AccessForm() {
  const submit = useServerFn(submitAccessRequest);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setStatus("sending");
    setError("");
    try {
      const result = await submit({
        data: {
          name: String(fd.get("name") || ""),
          email: String(fd.get("email") || ""),
          company: String(fd.get("company") || ""),
          role: String(fd.get("role") || ""),
          message: String(fd.get("message") || ""),
          website: String(fd.get("website") || ""),
        },
      });
      if (result.ok) {
        setStatus("sent");
        form.reset();
      } else {
        setStatus("error");
        setError(result.error || "Something went wrong.");
      }
    } catch {
      setStatus("error");
      setError("Please check your details and try again.");
    }
  }

  if (status === "sent") {
    return (
      <div className="access-form access-form-sent">
        <p className="access-form-success-eyebrow">Request Received</p>
        <h3 className="serif-heading access-form-success-title">
          Your request is on its way.
        </h3>
        <p className="access-form-note">
          We review every request personally. Expect a reply at the email you provided.
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => setStatus("idle")}>
          Submit Another Request
        </button>
      </div>
    );
  }

  return (
    <form className="access-form" onSubmit={onSubmit}>
      <div className="access-form-grid">
        <label className="access-field">
          <span className="access-field-label">Full Name *</span>
          <input name="name" type="text" required minLength={2} maxLength={120} autoComplete="name" />
        </label>
        <label className="access-field">
          <span className="access-field-label">Email *</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" />
        </label>
        <label className="access-field">
          <span className="access-field-label">Company / Organization</span>
          <input name="company" type="text" maxLength={160} autoComplete="organization" />
        </label>
        <label className="access-field">
          <span className="access-field-label">Role</span>
          <input name="role" type="text" maxLength={160} autoComplete="organization-title" />
        </label>
      </div>
      <label className="access-field">
        <span className="access-field-label">What would you scale first?</span>
        <textarea name="message" rows={5} maxLength={4000} />
      </label>
      {/* Honeypot — hidden from humans */}
      <input
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        className="access-honeypot"
        aria-hidden="true"
      />
      {status === "error" && <p className="access-form-error">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={status === "sending"}>
        {status === "sending" ? "Sending…" : "Submit Access Request"}
      </button>
    </form>
  );
}
