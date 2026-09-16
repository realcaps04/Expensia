import { ChevronDown, Mail } from "lucide-react";
import { useState } from "react";
import {
  ProfileCard,
  ProfileSubScreen,
} from "../../components/profile/ProfileSubScreen";
import { SUPPORT_EMAIL } from "../../components/sheets/ContactSupportSheet";
import { HELP_FAQS } from "../../lib/help-faqs";

export function ProfileHelpCenterScreen() {
  const [openId, setOpenId] = useState<string | null>(HELP_FAQS[0]?.id ?? null);

  return (
    <ProfileSubScreen title="Help Center">
      <p className="text-[0.8125rem] leading-relaxed text-ink-secondary">
        Quick answers about tracking expenses, income, credits, purchases, and your account in
        Expensia.
      </p>

      <ProfileCard className="overflow-hidden p-0">
        <ul>
          {HELP_FAQS.map((faq, index) => {
            const open = openId === faq.id;
            return (
              <li
                key={faq.id}
                className={index < HELP_FAQS.length - 1 ? "border-b border-surface-border/80" : ""}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : faq.id)}
                  className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors active:bg-slate-50 dark:active:bg-white/5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.875rem] font-semibold text-ink">
                      {faq.question}
                    </span>
                    {open ? (
                      <span className="mt-2 block text-[0.8125rem] leading-relaxed text-ink-secondary">
                        {faq.answer}
                      </span>
                    ) : null}
                  </span>
                  <ChevronDown
                    className={`mt-0.5 h-4 w-4 shrink-0 text-ink-muted transition-transform ${
                      open ? "rotate-180" : ""
                    }`}
                    strokeWidth={2.5}
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </ProfileCard>

      <ProfileCard className="p-4">
        <p className="font-display text-[0.9375rem] font-bold text-ink">Still need help?</p>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-secondary">
          Email us and we will get back to you as soon as we can.
        </p>
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Expensia help")}`}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-[16px] bg-teal-brand py-3.5 text-[0.9375rem] font-semibold text-white shadow-[0_10px_24px_rgba(232,120,32,0.28)] transition-transform active:scale-[0.98]"
        >
          <Mail className="h-4 w-4" strokeWidth={2.25} />
          Email support
        </a>
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="mt-2 block break-all text-center text-[0.75rem] font-medium text-teal-deep"
        >
          {SUPPORT_EMAIL}
        </a>
      </ProfileCard>
    </ProfileSubScreen>
  );
}
